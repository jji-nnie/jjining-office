// 초간단 1인용 비밀번호 인증 + HttpOnly/Secure/SameSite=Lax 서명 쿠키 헬퍼
const crypto = require('crypto');
const { getDbUrl } = require('./db');

const COOKIE_NAME = 'jjining_session';
const SESSION_TTL_SEC = 60 * 60 * 24 * 180; // 180일 유지 (방문 시 자동 연장)
const MAX_LOGIN_FAILS = 15;
const FAIL_WINDOW_MS = 5 * 60 * 1000;

const failedAttempts = globalThis.__jjiningAuthFails || (globalThis.__jjiningAuthFails = new Map());

function getAppPassword() {
  return String(process.env.APP_PASSWORD || '');
}

function isPasswordConfigured() {
  return getAppPassword().length > 0;
}

function getSessionSecret() {
  const explicit = String(process.env.APP_SESSION_SECRET || '').trim();
  if (explicit) return explicit;
  return crypto
    .createHash('sha256')
    .update('jjining-office-session-v1:' + getAppPassword() + ':' + getDbUrl())
    .digest('hex');
}

function passwordTag() {
  return crypto
    .createHash('sha256')
    .update('jjining-pwd-v1:' + getAppPassword())
    .digest('hex')
    .slice(0, 12);
}

function sha256Buf(str) {
  return crypto.createHash('sha256').update(String(str)).digest();
}

function verifyPassword(input) {
  if (!isPasswordConfigured() || typeof input !== 'string' || !input) return false;
  const a = sha256Buf(input);
  const b = sha256Buf(getAppPassword());
  return crypto.timingSafeEqual(a, b);
}

function signPayload(payloadB64) {
  return crypto
    .createHmac('sha256', getSessionSecret())
    .update(payloadB64)
    .digest('base64url');
}

function createSessionToken() {
  const now = Math.floor(Date.now() / 1000);
  const payload = {
    v: 1,
    iat: now,
    exp: now + SESSION_TTL_SEC,
    p: passwordTag()
  };
  const payloadB64 = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sigB64 = signPayload(payloadB64);
  return `${payloadB64}.${sigB64}`;
}

function verifySessionToken(token) {
  if (!isPasswordConfigured() || typeof token !== 'string' || !token.includes('.')) {
    return { valid: false };
  }
  const parts = token.split('.');
  if (parts.length !== 2) return { valid: false };
  const [payloadB64, sigB64] = parts;
  if (!payloadB64 || !sigB64) return { valid: false };

  const expectedSig = signPayload(payloadB64);
  const sigBuf = Buffer.from(sigB64);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return { valid: false };
  }

  try {
    const payload = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8'));
    const now = Math.floor(Date.now() / 1000);
    if (
      !payload ||
      payload.v !== 1 ||
      typeof payload.exp !== 'number' ||
      payload.exp <= now ||
      payload.p !== passwordTag()
    ) {
      return { valid: false };
    }
    return {
      valid: true,
      payload,
      shouldRefresh: (payload.exp - now) < Math.floor(SESSION_TTL_SEC / 2)
    };
  } catch {
    return { valid: false };
  }
}

function parseCookies(req) {
  const raw = String(req?.headers?.cookie || '');
  const out = {};
  if (!raw) return out;
  for (const part of raw.split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    try {
      out[key] = decodeURIComponent(val);
    } catch {
      out[key] = val;
    }
  }
  return out;
}

function verifyRequestSession(req) {
  const cookies = parseCookies(req);
  return verifySessionToken(cookies[COOKIE_NAME]);
}

function isSecureRequest(req) {
  const proto = String(req?.headers?.['x-forwarded-proto'] || '').split(',')[0].trim().toLowerCase();
  if (proto === 'https') return true;
  if (process.env.VERCEL === '1' || process.env.VERCEL_ENV === 'production' || process.env.VERCEL_ENV === 'preview') {
    return true;
  }
  return false;
}

function appendSetCookie(res, cookieStr) {
  const prev = res.getHeader('Set-Cookie');
  if (!prev) {
    res.setHeader('Set-Cookie', cookieStr);
  } else if (Array.isArray(prev)) {
    res.setHeader('Set-Cookie', [...prev, cookieStr]);
  } else {
    res.setHeader('Set-Cookie', [prev, cookieStr]);
  }
}

function setSessionCookie(req, res) {
  const token = createSessionToken();
  const attrs = [
    `${COOKIE_NAME}=${token}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    `Max-Age=${SESSION_TTL_SEC}`
  ];
  if (isSecureRequest(req)) attrs.push('Secure');
  appendSetCookie(res, attrs.join('; '));
}

function clearSessionCookie(req, res) {
  const attrs = [
    `${COOKIE_NAME}=`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    'Max-Age=0',
    'Expires=Thu, 01 Jan 1970 00:00:00 GMT'
  ];
  if (isSecureRequest(req)) attrs.push('Secure');
  appendSetCookie(res, attrs.join('; '));
}

function getClientIp(req) {
  const xff = String(req?.headers?.['x-forwarded-for'] || '').split(',')[0].trim();
  return xff || req?.socket?.remoteAddress || 'unknown';
}

function isRateLimited(req) {
  const ip = getClientIp(req);
  const now = Date.now();
  const entry = failedAttempts.get(ip);
  if (!entry) return false;
  if (now - entry.firstAt > FAIL_WINDOW_MS) {
    failedAttempts.delete(ip);
    return false;
  }
  return entry.count >= MAX_LOGIN_FAILS;
}

function recordLoginFailure(req) {
  const ip = getClientIp(req);
  const now = Date.now();
  const entry = failedAttempts.get(ip);
  if (!entry || now - entry.firstAt > FAIL_WINDOW_MS) {
    failedAttempts.set(ip, { count: 1, firstAt: now });
  } else {
    entry.count += 1;
  }
}

function clearLoginFailure(req) {
  failedAttempts.delete(getClientIp(req));
}

function checkSameOrigin(req) {
  const origin = req?.headers?.origin;
  if (!origin) return true;
  const host = String(req?.headers?.['x-forwarded-host'] || req?.headers?.host || '').trim().toLowerCase();
  if (!host) return true;
  try {
    return new URL(origin).host.toLowerCase() === host;
  } catch {
    return false;
  }
}

async function readJsonBody(req, maxBytes = 4 * 1024 * 1024) {
  if (req.body !== undefined && req.body !== null) {
    if (typeof req.body === 'object' && !Buffer.isBuffer(req.body)) return req.body;
    const raw = Buffer.isBuffer(req.body) ? req.body.toString('utf8') : String(req.body);
    if (!raw.trim()) return {};
    return JSON.parse(raw);
  }
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    size += buf.length;
    if (size > maxBytes) {
      const err = new Error('payload_too_large');
      err.statusCode = 413;
      throw err;
    }
    chunks.push(buf);
  }
  const text = Buffer.concat(chunks).toString('utf8').trim();
  if (!text) return {};
  return JSON.parse(text);
}

function sendJson(res, statusCode, payload) {
  res.statusCode = statusCode;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(payload));
}

module.exports = {
  COOKIE_NAME,
  SESSION_TTL_SEC,
  isPasswordConfigured,
  verifyPassword,
  verifyRequestSession,
  setSessionCookie,
  clearSessionCookie,
  isRateLimited,
  recordLoginFailure,
  clearLoginFailure,
  checkSameOrigin,
  readJsonBody,
  sendJson
};
