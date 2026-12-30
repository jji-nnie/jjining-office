// Vercel Serverless Function: /api/auth
// 1인용 비밀번호 로그인, 세션 상태 조회, 로그아웃 (HttpOnly/Secure/SameSite=Lax 서명 쿠키)
const { isDbConfigured } = require('./_lib/db');
const {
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
} = require('./_lib/auth');

module.exports = async (req, res) => {
  const method = (req.method || 'GET').toUpperCase();

  if (method === 'GET') {
    if (!isDbConfigured()) {
      return sendJson(res, 200, {
        mode: 'local',
        configured: false,
        authConfigured: false,
        authenticated: false
      });
    }
    if (!isPasswordConfigured()) {
      return sendJson(res, 200, {
        mode: 'api',
        configured: true,
        authConfigured: false,
        authenticated: false,
        error: 'Vercel 환경변수에 APP_PASSWORD를 등록해 주세요.'
      });
    }
    const session = verifyRequestSession(req);
    if (session.valid) {
      if (session.shouldRefresh) setSessionCookie(req, res);
      return sendJson(res, 200, {
        mode: 'api',
        configured: true,
        authConfigured: true,
        authenticated: true
      });
    }
    return sendJson(res, 200, {
      mode: 'api',
      configured: true,
      authConfigured: true,
      authenticated: false
    });
  }

  if (method === 'DELETE') {
    if (!checkSameOrigin(req)) {
      return sendJson(res, 403, { error: 'forbidden_origin' });
    }
    clearSessionCookie(req, res);
    return sendJson(res, 200, { ok: true, authenticated: false });
  }

  if (method === 'POST') {
    if (!checkSameOrigin(req)) {
      return sendJson(res, 403, { error: 'forbidden_origin' });
    }

    let body;
    try {
      body = await readJsonBody(req, 16 * 1024);
    } catch (e) {
      return sendJson(res, e.statusCode || 400, { error: '요청 형식이 올바르지 않아요.' });
    }

    if (body?.action === 'logout') {
      clearSessionCookie(req, res);
      return sendJson(res, 200, { ok: true, authenticated: false });
    }

    if (!isDbConfigured()) {
      return sendJson(res, 400, { error: '데이터베이스가 연결되지 않았어요.' });
    }
    if (!isPasswordConfigured()) {
      return sendJson(res, 503, { error: 'Vercel 환경변수에 APP_PASSWORD를 등록해 주세요.' });
    }
    if (isRateLimited(req)) {
      return sendJson(res, 429, { error: '시도가 너무 많아요. 잠시 뒤에 다시 입력해 주세요.' });
    }

    const password = typeof body?.password === 'string' ? body.password : '';
    if (!verifyPassword(password)) {
      recordLoginFailure(req);
      return sendJson(res, 401, { error: '비밀번호가 맞지 않아요.' });
    }

    clearLoginFailure(req);
    setSessionCookie(req, res);
    return sendJson(res, 200, { ok: true, authenticated: true });
  }

  res.setHeader('Allow', 'GET, POST, DELETE');
  return sendJson(res, 405, { error: 'method_not_allowed' });
};
