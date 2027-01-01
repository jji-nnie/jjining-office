// Vercel Serverless Function: /api/ai
// 세션 쿠키 인증 통과 후 서버 환경변수(ANTHROPIC_API_KEY, GEMINI_API_KEY, OPENAI_API_KEY)로만 AI API를 호출하는 보안 프록시
const {
  isPasswordConfigured,
  verifyRequestSession,
  setSessionCookie,
  checkSameOrigin,
  readJsonBody,
  sendJson
} = require('./_lib/auth');

const DEFAULT_GEMINI_MODEL = 'gemini-3.5-flash-lite';
const GEMINI_FALLBACK_MODELS = ['gemini-3.5-flash-lite', 'gemini-3.6-flash', 'gemini-3.8-flash', 'gemini-2.5-flash-lite'];
const DEFAULT_OPENAI_MODEL = 'gpt-4o-mini';
const DEFAULT_ANTHROPIC_MODEL = 'claude-sonnet-5-6';
const ANTHROPIC_API_VERSION = '2023-06-01';
const ALLOWED_MIME = new Set(['image/png', 'image/jpeg', 'image/jpg', 'image/webp']);
const MAX_BODY_BYTES = 8 * 1024 * 1024; // 8MB (마스킹된 근무표 PNG 포함)
const UPSTREAM_TIMEOUT_MS = 55000;

function normalizeModelId(raw, fallback) {
  const cleaned = String(raw || '').trim().replace(/^models\//i, '');
  return cleaned || fallback;
}

function getProviderConfigs() {
  const geminiKey = String(process.env.GEMINI_API_KEY || '').trim();
  const geminiModel = normalizeModelId(process.env.GEMINI_MODEL, DEFAULT_GEMINI_MODEL);
  const openaiKey = String(process.env.OPENAI_API_KEY || '').trim();
  const openaiModel = String(process.env.OPENAI_MODEL || '').trim() || DEFAULT_OPENAI_MODEL;
  const anthropicKey = String(process.env.ANTHROPIC_API_KEY || '').trim();
  const anthropicModel = String(process.env.ANTHROPIC_MODEL || '').trim() || DEFAULT_ANTHROPIC_MODEL;
  return {
    gemini: { apiKey: geminiKey, model: geminiModel, configured: geminiKey.length > 0 },
    openai: { apiKey: openaiKey, model: openaiModel, configured: openaiKey.length > 0 },
    claude: { apiKey: anthropicKey, model: anthropicModel, configured: anthropicKey.length > 0 }
  };
}

function normalizeImage(img) {
  if (!img) return null;
  if (typeof img === 'string') {
    const m = /^data:(image\/[a-zA-Z0-9.+-]+);base64,([A-Za-z0-9+/=\s]+)$/.exec(img.trim());
    if (!m) return null;
    const mimeType = m[1].toLowerCase() === 'image/jpg' ? 'image/jpeg' : m[1].toLowerCase();
    if (!ALLOWED_MIME.has(mimeType)) return null;
    return { mimeType, data: m[2].replace(/\s+/g, '') };
  }
  if (typeof img === 'object' && typeof img.data === 'string' && img.data.trim()) {
    const rawMime = String(img.mimeType || img.type || 'image/png').toLowerCase();
    const mimeType = rawMime === 'image/jpg' ? 'image/jpeg' : rawMime;
    if (!ALLOWED_MIME.has(mimeType)) return null;
    const data = img.data.replace(/^data:image\/[a-zA-Z0-9.+-]+;base64,/, '').replace(/\s+/g, '');
    if (!data) return null;
    return { mimeType, data };
  }
  return null;
}

function collectExtraImages(body) {
  const out = [];
  if (body?.image) {
    const img = normalizeImage(body.image);
    if (img) out.push(img);
  }
  if (Array.isArray(body?.images)) {
    for (const raw of body.images.slice(0, 4)) {
      const img = normalizeImage(raw);
      if (img) out.push(img);
    }
  }
  return out;
}

// ---- Gemini (Google Generative Language REST API)
function buildGeminiPayload(body) {
  const contents = [];
  if (Array.isArray(body.messages) && body.messages.length) {
    for (const msg of body.messages.slice(-20)) {
      const role = msg?.role === 'model' || msg?.role === 'assistant' ? 'model' : 'user';
      const text = String(msg?.text ?? msg?.content ?? '').trim();
      const parts = [];
      if (text) parts.push({ text });
      const img = normalizeImage(msg?.image);
      if (img) parts.push({ inlineData: img });
      if (parts.length) contents.push({ role, parts });
    }
  }

  const promptText = typeof body.prompt === 'string' ? body.prompt.trim() : '';
  const extraImages = collectExtraImages(body);
  if (promptText || extraImages.length) {
    const parts = [];
    if (promptText) parts.push({ text: promptText });
    for (const img of extraImages) parts.push({ inlineData: img });
    if (contents.length && contents[contents.length - 1].role === 'user') {
      contents[contents.length - 1].parts.push(...parts);
    } else {
      contents.push({ role: 'user', parts });
    }
  }

  if (!contents.length) return null;

  const payload = { contents };
  const system = typeof body.system === 'string' ? body.system.trim() : '';
  if (system) payload.systemInstruction = { parts: [{ text: system }] };

  const genCfg = {};
  if (typeof body.temperature === 'number' && Number.isFinite(body.temperature)) {
    genCfg.temperature = Math.max(0, Math.min(2, body.temperature));
  }
  if (typeof body.maxOutputTokens === 'number' && Number.isInteger(body.maxOutputTokens) && body.maxOutputTokens > 0) {
    genCfg.maxOutputTokens = Math.min(8192, body.maxOutputTokens);
  }
  if (Object.keys(genCfg).length) payload.generationConfig = genCfg;
  return payload;
}

function extractGeminiText(data) {
  const cands = Array.isArray(data?.candidates) ? data.candidates : [];
  const um = data?.usageMetadata;
  const usage = um && (Number.isFinite(um.promptTokenCount) || Number.isFinite(um.candidatesTokenCount) || Number.isFinite(um.totalTokenCount))
    ? {
        inputTokens: Number(um.promptTokenCount) || 0,
        outputTokens: (Number(um.candidatesTokenCount) || 0) + (Number(um.thoughtsTokenCount) || 0),
        totalTokens: Number(um.totalTokenCount) || ((Number(um.promptTokenCount) || 0) + (Number(um.candidatesTokenCount) || 0) + (Number(um.thoughtsTokenCount) || 0))
      }
    : null;
  for (const cand of cands) {
    const parts = cand?.content?.parts;
    if (!Array.isArray(parts)) continue;
    const text = parts
      .filter(p => typeof p?.text === 'string' && !p.thought)
      .map(p => p.text)
      .join('')
      .trim();
    if (text) return { text, finishReason: cand?.finishReason || '', usage };
  }
  const first = cands[0];
  return {
    text: '',
    finishReason: first?.finishReason || data?.promptFeedback?.blockReason || '',
    usage
  };
}

function mapGeminiError(status, errObj = null, rawText = '', model = '') {
  const detailParts = [
    errObj?.message,
    errObj?.status,
    Array.isArray(errObj?.details) ? JSON.stringify(errObj.details) : '',
    rawText ? String(rawText).slice(0, 300) : ''
  ].filter(Boolean);
  const msg = detailParts.join(' ');
  if (status === 429 || /RESOURCE_EXHAUSTED|quota|rate limit/i.test(msg)) {
    return { status: 429, code: 'rate_limited', error: '제미나이 무료 사용 한도가 잠시 찼어요. 잠시 뒤에 다시 시도해 주세요. (429)' };
  }
  if (/API_KEY_INVALID|API key not valid|API key expired|PERMISSION_DENIED/i.test(msg) || status === 401 || status === 403) {
    return { status: 502, code: 'invalid_key', error: `제미나이 API 키가 올바르지 않거나 권한이 없어요. Vercel 환경변수(GEMINI_API_KEY)를 확인해 주세요. (${status})` };
  }
  if (status === 404 || /NOT_FOUND|is not found for API version|not supported for generateContent|deprecated|retired|no longer available/i.test(msg)) {
    return { status: 502, code: 'model_not_found', error: `제미나이 모델(${model})을 찾을 수 없어요. Vercel 환경변수 GEMINI_MODEL 설정을 확인해 주세요. (${status})` };
  }
  if (status === 400) {
    return { status: 400, code: 'bad_request', error: '요청 내용을 제미나이가 처리하지 못했어요. 글이나 사진을 다시 확인해 주세요. (400)' };
  }
  return { status: 502, code: 'upstream_error', error: `제미나이 서버에서 일시적인 오류가 발생했어요. 잠시 뒤에 다시 시도해 주세요. (${status})` };
}

// ---- OpenAI (ChatGPT Chat Completions API)
function buildOpenAIPayload(body, model) {
  const messages = [];
  const system = typeof body.system === 'string' ? body.system.trim() : '';
  if (system) messages.push({ role: 'system', content: system });

  if (Array.isArray(body.messages) && body.messages.length) {
    for (const msg of body.messages.slice(-20)) {
      const role = msg?.role === 'assistant' || msg?.role === 'model' ? 'assistant' : 'user';
      const text = String(msg?.text ?? msg?.content ?? '').trim();
      const img = normalizeImage(msg?.image);
      if (img) {
        const parts = [];
        if (text) parts.push({ type: 'text', text });
        parts.push({ type: 'image_url', image_url: { url: `data:${img.mimeType};base64,${img.data}` } });
        messages.push({ role, content: parts });
      } else if (text) {
        messages.push({ role, content: text });
      }
    }
  }

  const promptText = typeof body.prompt === 'string' ? body.prompt.trim() : '';
  const extraImages = collectExtraImages(body);
  if (promptText || extraImages.length) {
    if (extraImages.length) {
      const parts = [];
      if (promptText) parts.push({ type: 'text', text: promptText });
      for (const img of extraImages) {
        parts.push({ type: 'image_url', image_url: { url: `data:${img.mimeType};base64,${img.data}` } });
      }
      messages.push({ role: 'user', content: parts });
    } else {
      messages.push({ role: 'user', content: promptText });
    }
  }

  if (!messages.some(m => m.role !== 'system')) return null;

  const payload = { model, messages };
  if (typeof body.temperature === 'number' && Number.isFinite(body.temperature)) {
    payload.temperature = Math.max(0, Math.min(2, body.temperature));
  }
  if (typeof body.maxOutputTokens === 'number' && Number.isInteger(body.maxOutputTokens) && body.maxOutputTokens > 0) {
    payload.max_tokens = Math.min(8192, body.maxOutputTokens);
  }
  return payload;
}

function extractOpenAIText(data) {
  const choice = data?.choices?.[0];
  const content = choice?.message?.content;
  let text = '';
  if (typeof content === 'string') text = content.trim();
  else if (Array.isArray(content)) {
    text = content.filter(p => typeof p?.text === 'string').map(p => p.text).join('').trim();
  }
  const u = data?.usage;
  const usage = u && (Number.isFinite(u.prompt_tokens) || Number.isFinite(u.completion_tokens) || Number.isFinite(u.total_tokens))
    ? {
        inputTokens: Number(u.prompt_tokens) || 0,
        outputTokens: Number(u.completion_tokens) || 0,
        totalTokens: Number(u.total_tokens) || ((Number(u.prompt_tokens) || 0) + (Number(u.completion_tokens) || 0))
      }
    : null;
  return { text, finishReason: choice?.finish_reason || '', usage };
}

function mapOpenAIError(status, errObj = {}, model = '') {
  const errCode = String(errObj?.code || errObj?.type || '');
  const msg = String(errObj?.message || '');
  if (errCode === 'insufficient_quota' || /insufficient_quota|exceeded your current quota|billing|credit balance/i.test(msg)) {
    return {
      status: 429,
      code: 'insufficient_quota',
      error: '챗GPT 선불 충전금이 부족하거나 모두 소진되었어요. OpenAI 결제 페이지에서 잔액을 확인·충전해 주세요.'
    };
  }
  if (status === 429 || errCode === 'rate_limit_exceeded' || /rate limit/i.test(msg)) {
    return {
      status: 429,
      code: 'rate_limited',
      error: '챗GPT 요청 한도가 잠시 찼어요. 잠시 뒤에 다시 시도해 주세요.'
    };
  }
  if (status === 401 || status === 403 || /invalid_api_key|incorrect api key/i.test(errCode + ' ' + msg)) {
    return {
      status: 502,
      code: 'invalid_key',
      error: '챗GPT API 키가 올바르지 않거나 권한이 없어요. Vercel 환경변수(OPENAI_API_KEY)를 확인해 주세요.'
    };
  }
  if (status === 404 || errCode === 'model_not_found' || /does not exist|model.*not found/i.test(msg)) {
    return {
      status: 502,
      code: 'model_not_found',
      error: `챗GPT 모델(${model})을 찾을 수 없어요. Vercel 환경변수 OPENAI_MODEL 설정을 확인해 주세요.`
    };
  }
  if (status === 400) {
    return {
      status: 400,
      code: 'bad_request',
      error: '요청 내용을 챗GPT가 처리하지 못했어요. 글 내용을 다시 확인해 주세요.'
    };
  }
  return {
    status: 502,
    code: 'upstream_error',
    error: '챗GPT 서버에서 일시적인 오류가 발생했어요. 잠시 뒤에 다시 시도해 주세요.'
  };
}

// ---- Anthropic (Claude Messages API)
function buildAnthropicPayload(body, model) {
  const raw = [];
  if (Array.isArray(body.messages) && body.messages.length) {
    for (const msg of body.messages.slice(-20)) {
      const role = msg?.role === 'assistant' || msg?.role === 'model' ? 'assistant' : 'user';
      const text = String(msg?.text ?? msg?.content ?? '').trim();
      const img = normalizeImage(msg?.image);
      const blocks = [];
      if (text) blocks.push({ type: 'text', text });
      if (img) blocks.push({ type: 'image', source: { type: 'base64', media_type: img.mimeType, data: img.data } });
      if (blocks.length) raw.push({ role, blocks });
    }
  }

  const promptText = typeof body.prompt === 'string' ? body.prompt.trim() : '';
  const extraImages = collectExtraImages(body);
  if (promptText || extraImages.length) {
    const blocks = [];
    if (promptText) blocks.push({ type: 'text', text: promptText });
    for (const img of extraImages) {
      blocks.push({ type: 'image', source: { type: 'base64', media_type: img.mimeType, data: img.data } });
    }
    raw.push({ role: 'user', blocks });
  }

  if (!raw.length) return null;

  // Anthropic Messages API requires alternating roles starting with 'user'
  const merged = [];
  for (const item of raw) {
    if (!merged.length && item.role !== 'user') continue;
    const prev = merged[merged.length - 1];
    if (prev && prev.role === item.role) {
      prev.blocks.push(...item.blocks);
    } else {
      merged.push({ role: item.role, blocks: [...item.blocks] });
    }
  }
  if (!merged.length) return null;

  const messages = merged.map(m => ({
    role: m.role,
    content: m.blocks.length === 1 && m.blocks[0].type === 'text' ? m.blocks[0].text : m.blocks
  }));

  const maxTokens = (typeof body.maxOutputTokens === 'number' && Number.isInteger(body.maxOutputTokens) && body.maxOutputTokens > 0)
    ? Math.min(8192, body.maxOutputTokens)
    : 4096;

  const payload = { model, max_tokens: maxTokens, messages };
  const system = typeof body.system === 'string' ? body.system.trim() : '';
  if (system) payload.system = system;
  if (typeof body.temperature === 'number' && Number.isFinite(body.temperature)) {
    payload.temperature = Math.max(0, Math.min(1, body.temperature));
  }
  return payload;
}

function extractAnthropicText(data) {
  const blocks = Array.isArray(data?.content) ? data.content : [];
  const text = blocks
    .filter(b => b?.type === 'text' && typeof b?.text === 'string')
    .map(b => b.text)
    .join('')
    .trim();
  const u = data?.usage;
  const usage = u && (Number.isFinite(u.input_tokens) || Number.isFinite(u.output_tokens))
    ? {
        inputTokens: Number(u.input_tokens) || 0,
        outputTokens: Number(u.output_tokens) || 0,
        totalTokens: (Number(u.input_tokens) || 0) + (Number(u.output_tokens) || 0)
      }
    : null;
  return { text, stopReason: data?.stop_reason || '', usage };
}

function mapAnthropicError(status, errObj = {}, model = '') {
  const errType = String(errObj?.type || '');
  const msg = String(errObj?.message || '');
  if (/credit balance is too low|insufficient.*credit|billing|purchase credits/i.test(msg)) {
    return {
      status: 402,
      code: 'insufficient_credit',
      error: '클로드 API 잔액이 부족해요. Anthropic Console 결제 화면에서 크레딧을 확인·충전해 주세요.'
    };
  }
  if (status === 429 || errType === 'rate_limit_error' || /rate limit/i.test(msg)) {
    return {
      status: 429,
      code: 'rate_limited',
      error: '클로드 요청 한도가 잠시 찼어요. 잠시 뒤에 다시 시도해 주세요.'
    };
  }
  if (status === 529 || errType === 'overloaded_error' || /overloaded/i.test(msg)) {
    return {
      status: 503,
      code: 'overloaded',
      error: '클로드 서버가 잠시 혼잡해요. 잠시 뒤에 다시 시도해 주세요.'
    };
  }
  if (status === 401 || status === 403 || errType === 'authentication_error' || errType === 'permission_error' || /invalid x-api-key|api key/i.test(msg)) {
    return {
      status: 502,
      code: 'invalid_key',
      error: '클로드 API 키가 올바르지 않거나 권한이 없어요. Vercel 환경변수(ANTHROPIC_API_KEY)를 확인해 주세요.'
    };
  }
  if (status === 404 || errType === 'not_found_error' || /model.*not found/i.test(msg)) {
    return {
      status: 502,
      code: 'model_not_found',
      error: `클로드 모델(${model})을 찾을 수 없어요. Vercel 환경변수 ANTHROPIC_MODEL 설정을 확인해 주세요.`
    };
  }
  if (status === 400 || errType === 'invalid_request_error') {
    return {
      status: 400,
      code: 'bad_request',
      error: '요청 내용을 클로드가 처리하지 못했어요. 글 내용을 다시 확인해 주세요.'
    };
  }
  return {
    status: 502,
    code: 'upstream_error',
    error: '클로드 서버에서 일시적인 오류가 발생했어요. 잠시 뒤에 다시 시도해 주세요.'
  };
}

module.exports = async (req, res) => {
  const method = (req.method || 'GET').toUpperCase();

  if (method !== 'GET' && method !== 'POST') {
    res.setHeader('Allow', 'GET, POST');
    return sendJson(res, 405, { ok: false, error: '허용되지 않은 요청 방식이에요.' });
  }

  // 모든 AI 상태 조회·호출은 반드시 기존 1인 비밀번호 세션 쿠키 인증을 통과해야 함
  if (!isPasswordConfigured()) {
    return sendJson(res, 401, { ok: false, code: 'unauthorized', error: '로그인이 필요해요.' });
  }
  const session = verifyRequestSession(req);
  if (!session.valid) {
    return sendJson(res, 401, { ok: false, code: 'unauthorized', error: '로그인이 필요해요. 비밀번호를 입력해 로그인해 주세요.' });
  }
  if (session.shouldRefresh) setSessionCookie(req, res);

  const cfg = getProviderConfigs();

  if (method === 'GET') {
    return sendJson(res, 200, {
      ok: true,
      providers: {
        claude: { configured: cfg.claude.configured, model: cfg.claude.model },
        gemini: { configured: cfg.gemini.configured, model: cfg.gemini.model },
        openai: { configured: cfg.openai.configured, model: cfg.openai.model },
        gpt: { configured: cfg.openai.configured, model: cfg.openai.model }
      }
    });
  }

  if (!checkSameOrigin(req)) {
    return sendJson(res, 403, { ok: false, code: 'forbidden_origin', error: '허용되지 않은 출처의 요청이에요.' });
  }

  let body;
  try {
    body = await readJsonBody(req, MAX_BODY_BYTES);
  } catch (e) {
    if (e?.statusCode === 413) {
      return sendJson(res, 413, { ok: false, code: 'payload_too_large', error: '보낸 사진이나 글의 크기가 너무 커요. 사진 크기를 줄여서 다시 시도해 주세요.' });
    }
    return sendJson(res, 400, { ok: false, code: 'invalid_json', error: '요청 형식이 올바르지 않아요.' });
  }

  const rawProvider = String(body?.provider || 'gemini').toLowerCase();
  const provider = (rawProvider === 'gpt' || rawProvider === 'chatgpt')
    ? 'openai'
    : (rawProvider === 'anthropic' ? 'claude' : rawProvider);

  if (provider !== 'gemini' && provider !== 'openai' && provider !== 'claude') {
    return sendJson(res, 400, {
      ok: false,
      code: 'provider_not_connected',
      error: `${rawProvider}는 아직 연결 전이에요. 연결된 비서(클로드·제미나이·챗GPT)를 선택해 주세요.`
    });
  }

  if (provider === 'gemini') {
    if (!cfg.gemini.configured) {
      return sendJson(res, 503, {
        ok: false,
        code: 'missing_api_key',
        error: '제미나이 API 키가 아직 설정되지 않았어요. Vercel 환경변수에 GEMINI_API_KEY를 등록해 주세요.'
      });
    }
    const payload = buildGeminiPayload(body);
    if (!payload) {
      return sendJson(res, 400, { ok: false, code: 'empty_prompt', error: '질문 내용이나 사진을 함께 보내 주세요.' });
    }
    const rawEnvModel = String(process.env.GEMINI_MODEL || '').trim();
    const isRetiredLegacy = /^(?:models\/)?gemini-(?:1\.5|2\.0|2\.5)-(?:flash|pro)$/i.test(rawEnvModel);
    const candidates = (!rawEnvModel || isRetiredLegacy)
      ? [cfg.gemini.model, ...GEMINI_FALLBACK_MODELS.filter(m => m !== cfg.gemini.model)]
      : [cfg.gemini.model];
    let lastMapped = null;
    for (let i = 0; i < candidates.length; i++) {
      const model = candidates[i];
      const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), UPSTREAM_TIMEOUT_MS);
      try {
        const upstream = await fetch(endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-goog-api-key': cfg.gemini.apiKey },
          body: JSON.stringify(payload),
          signal: ctrl.signal
        });
        const rawText = await upstream.text();
        let data = null;
        try { data = JSON.parse(rawText); } catch { /* non-JSON */ }
        if (!upstream.ok) {
          const mapped = mapGeminiError(upstream.status, data?.error || null, rawText, model);
          lastMapped = mapped;
          if (mapped.code === 'model_not_found' && i + 1 < candidates.length) {
            continue;
          }
          return sendJson(res, mapped.status, { ok: false, code: mapped.code, error: mapped.error });
        }
        const { text, finishReason, usage } = extractGeminiText(data);
        if (!text) {
          const blocked = finishReason === 'SAFETY' || finishReason === 'PROHIBITED_CONTENT';
          return sendJson(res, 422, {
            ok: false,
            code: blocked ? 'safety_blocked' : 'empty_response',
            error: blocked
              ? '안전 정책으로 답변이 제한되었어요. 표현을 조금 바꿔서 다시 물어봐 주세요.'
              : `제미나이가 답변을 만들지 못했어요.${finishReason ? ` (${finishReason})` : ''} 다시 시도해 주세요.`
          });
        }
        return sendJson(res, 200, {
          ok: true,
          provider: 'gemini',
          model,
          text,
          truncated: finishReason === 'MAX_TOKENS',
          ...(usage ? { usage } : {})
        });
      } catch (e) {
        if (ctrl.signal.aborted || e?.name === 'AbortError') {
          return sendJson(res, 504, { ok: false, code: 'timeout', error: '제미나이 응답 시간이 초과되었어요. 내용을 조금 줄여서 다시 시도해 주세요.' });
        }
        return sendJson(res, 502, { ok: false, code: 'network_error', error: '제미나이 서버에 연결하지 못했어요. 잠시 뒤에 다시 시도해 주세요.' });
      } finally {
        clearTimeout(timer);
      }
    }
    if (lastMapped) {
      return sendJson(res, lastMapped.status, { ok: false, code: lastMapped.code, error: lastMapped.error });
    }
    return sendJson(res, 502, { ok: false, code: 'upstream_error', error: '제미나이 서버에서 일시적인 오류가 발생했어요. 잠시 뒤에 다시 시도해 주세요.' });
  }

  if (provider === 'claude') {
    if (!cfg.claude.configured) {
      return sendJson(res, 503, {
        ok: false,
        code: 'missing_api_key',
        error: '클로드 API 키가 아직 설정되지 않았어요. Vercel 환경변수에 ANTHROPIC_API_KEY를 등록해 주세요.'
      });
    }
    const payload = buildAnthropicPayload(body, cfg.claude.model);
    if (!payload) {
      return sendJson(res, 400, { ok: false, code: 'empty_prompt', error: '질문 내용을 함께 보내 주세요.' });
    }
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), UPSTREAM_TIMEOUT_MS);
    try {
      const upstream = await fetch('https://api.anthropic.com/v1/messages', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-api-key': cfg.claude.apiKey,
          'anthropic-version': ANTHROPIC_API_VERSION
        },
        body: JSON.stringify(payload),
        signal: ctrl.signal
      });
      const rawText = await upstream.text();
      let data = null;
      try { data = JSON.parse(rawText); } catch { /* non-JSON */ }
      if (!upstream.ok) {
        const mapped = mapAnthropicError(upstream.status, data?.error || { message: rawText.slice(0, 200) }, cfg.claude.model);
        return sendJson(res, mapped.status, { ok: false, code: mapped.code, error: mapped.error });
      }
      const { text, stopReason, usage } = extractAnthropicText(data);
      if (!text) {
        return sendJson(res, 422, {
          ok: false,
          code: 'empty_response',
          error: '클로드가 답변을 만들지 못했어요. 표현을 조금 바꿔서 다시 시도해 주세요.'
        });
      }
      return sendJson(res, 200, {
        ok: true,
        provider: 'claude',
        model: cfg.claude.model,
        text,
        truncated: stopReason === 'max_tokens',
        ...(usage ? { usage } : {})
      });
    } catch (e) {
      if (ctrl.signal.aborted || e?.name === 'AbortError') {
        return sendJson(res, 504, { ok: false, code: 'timeout', error: '클로드 응답 시간이 초과되었어요. 내용을 조금 줄여서 다시 시도해 주세요.' });
      }
      return sendJson(res, 502, { ok: false, code: 'network_error', error: '클로드 서버에 연결하지 못했어요. 잠시 뒤에 다시 시도해 주세요.' });
    } finally {
      clearTimeout(timer);
    }
  }

  // OpenAI (챗GPT)
  if (!cfg.openai.configured) {
    return sendJson(res, 503, {
      ok: false,
      code: 'missing_api_key',
      error: '챗GPT API 키가 아직 설정되지 않았어요. Vercel 환경변수에 OPENAI_API_KEY를 등록해 주세요.'
    });
  }
  const payload = buildOpenAIPayload(body, cfg.openai.model);
  if (!payload) {
    return sendJson(res, 400, { ok: false, code: 'empty_prompt', error: '질문 내용을 함께 보내 주세요.' });
  }

  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), UPSTREAM_TIMEOUT_MS);
  try {
    const upstream = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${cfg.openai.apiKey}`
      },
      body: JSON.stringify(payload),
      signal: ctrl.signal
    });
    const rawText = await upstream.text();
    let data = null;
    try { data = JSON.parse(rawText); } catch { /* non-JSON */ }
    if (!upstream.ok) {
      const mapped = mapOpenAIError(upstream.status, data?.error || { message: rawText.slice(0, 200) }, cfg.openai.model);
      return sendJson(res, mapped.status, { ok: false, code: mapped.code, error: mapped.error });
    }
    const { text, finishReason, usage } = extractOpenAIText(data);
    if (!text) {
      return sendJson(res, 422, {
        ok: false,
        code: 'empty_response',
        error: '챗GPT가 답변을 만들지 못했어요. 표현을 조금 바꿔서 다시 시도해 주세요.'
      });
    }
    return sendJson(res, 200, {
      ok: true,
      provider: 'openai',
      model: cfg.openai.model,
      text,
      truncated: finishReason === 'length',
      ...(usage ? { usage } : {})
    });
  } catch (e) {
    if (ctrl.signal.aborted || e?.name === 'AbortError') {
      return sendJson(res, 504, { ok: false, code: 'timeout', error: '챗GPT 응답 시간이 초과되었어요. 내용을 조금 줄여서 다시 시도해 주세요.' });
    }
    return sendJson(res, 502, { ok: false, code: 'network_error', error: '챗GPT 서버에 연결하지 못했어요. 잠시 뒤에 다시 시도해 주세요.' });
  } finally {
    clearTimeout(timer);
  }
};
