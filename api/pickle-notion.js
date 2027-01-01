// Vercel Serverless Function: /api/pickle-notion
// 세션 쿠키 인증 통과 후 Notion DB를 중간 우체통으로 사용해 피클(비동기 에이전트) 요청 등록·결과 조회·반영 체크를 처리
const {
  isPasswordConfigured,
  verifyRequestSession,
  setSessionCookie,
  checkSameOrigin,
  readJsonBody,
  sendJson
} = require('./_lib/auth');

const NOTION_BASE = 'https://api.notion.com/v1';
const NOTION_VERSION_LEGACY = '2022-06-28';
const NOTION_VERSION_DS = '2025-09-03';
const UPSTREAM_TIMEOUT_MS = 25000;
const ALLOWED_TARGETS = new Set(['피클', '뮤즈', '버드']);

// Notion DB 속성 이름 (띄어쓰기 포함 정확 일치)
const PROP = {
  TITLE: '제목',
  STATUS: '상태',
  TARGET: '대상',
  REQUEST: '요청',
  RESULT: '결과',
  SOURCE_URL: '출처링크',
  REQUESTED_AT: '요청시각',
  COMPLETED_AT: '완료시각',
  APPLIED: '오피스반영'
};

const cachedDataSourceIds = new Map();

function normalizeNotionId(raw) {
  const s = String(raw || '').trim();
  if (!s) return '';
  const hex = s.replace(/-/g, '');
  if (/^[0-9a-f]{32}$/i.test(hex)) {
    return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`.toLowerCase();
  }
  return s;
}

function getConfig() {
  const apiKey = String(process.env.NOTION_API_KEY || '').trim();
  const dbId = normalizeNotionId(process.env.NOTION_PICKLE_DB_ID || '');
  const dataSourceId = normalizeNotionId(process.env.NOTION_PICKLE_DATA_SOURCE_ID || '');
  return {
    apiKey,
    dbId,
    dataSourceId,
    configured: apiKey.length > 0 && (dbId.length > 0 || dataSourceId.length > 0)
  };
}

function chunkRichText(text, chunkSize = 1900, maxChunks = 50) {
  const str = String(text || '');
  if (!str) return [];
  const out = [];
  for (let i = 0; i < str.length && out.length < maxChunks; i += chunkSize) {
    out.push({ type: 'text', text: { content: str.slice(i, i + chunkSize) } });
  }
  return out;
}

function readRichText(prop) {
  const list = prop?.rich_text || prop?.title;
  if (!Array.isArray(list)) return '';
  return list.map(x => x?.plain_text ?? x?.text?.content ?? '').join('');
}

function sanitizeUrl(raw) {
  const s = String(raw || '').trim();
  if (!s || s.length > 1500) return null;
  if (!/^https?:\/\/[^\s]+$/i.test(s)) return null;
  return s;
}

function parseNotionRow(page) {
  const p = page?.properties || {};
  return {
    pageId: page?.id || '',
    url: page?.url || '',
    title: readRichText(p[PROP.TITLE]).trim(),
    status: p[PROP.STATUS]?.select?.name || '',
    target: p[PROP.TARGET]?.select?.name || '',
    request: readRichText(p[PROP.REQUEST]).trim(),
    result: readRichText(p[PROP.RESULT]).trim(),
    sourceUrl: p[PROP.SOURCE_URL]?.url || '',
    requestedAt: p[PROP.REQUESTED_AT]?.date?.start || page?.created_time || '',
    completedAt: p[PROP.COMPLETED_AT]?.date?.start || '',
    applied: Boolean(p[PROP.APPLIED]?.checkbox)
  };
}

async function notionFetch(path, { method = 'GET', apiKey, version = NOTION_VERSION_LEGACY, body } = {}) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), UPSTREAM_TIMEOUT_MS);
  try {
    const res = await fetch(`${NOTION_BASE}${path}`, {
      method,
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Notion-Version': version,
        ...(body !== undefined ? { 'Content-Type': 'application/json' } : {})
      },
      ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
      signal: ctrl.signal
    });
    const raw = await res.text();
    let data = null;
    try { data = JSON.parse(raw); } catch { /* non-JSON */ }
    return { ok: res.ok, status: res.status, data, raw };
  } finally {
    clearTimeout(timer);
  }
}

const MAX_MAILBOX_TITLE_LEN = 26;

function formatKstIso(ts = Date.now()) {
  const d = new Date(ts);
  const valid = Number.isNaN(d.getTime()) ? new Date() : d;
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Seoul',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false
  }).formatToParts(valid);
  const get = t => parts.find(p => p.type === t)?.value || '00';
  const hh = get('hour') === '24' ? '00' : get('hour');
  return `${get('year')}-${get('month')}-${get('day')}T${hh}:${get('minute')}:${get('second')}+09:00`;
}

function trimTitleToWordBoundary(text, maxLen = MAX_MAILBOX_TITLE_LEN) {
  const s = String(text || '').replace(/\s+/g, ' ').trim();
  if (!s) return '';
  if (s.length <= maxLen) return s;
  const cut = s.slice(0, maxLen);
  const sp = cut.lastIndexOf(' ');
  let picked = sp >= 10 ? cut.slice(0, sp).trim() : cut.trim();
  picked = picked
    .replace(/\s+(?:및|또는|그리고|하지만|그러나|어떻게|무엇을|대해|대해서|대한|위한|관한|관련)$/u, '')
    .replace(/[,:;·\-/|(\[{]+$/u, '')
    .trim();
  return picked || cut.trim();
}

function sanitizeMailboxTitle(raw, fallbackText = '', maxLen = MAX_MAILBOX_TITLE_LEN) {
  const pick = text => {
    let s = String(text || '').replace(/\r\n?/g, '\n').trim();
    if (!s) return '';
    s = s.split('\n').map(l => l.trim()).find(Boolean) || '';
    for (let i = 0; i < 3; i++) {
      const prev = s;
      s = s
        .replace(/^[#>*\-\s•∙]+/u, '')
        .replace(/\*\*/g, '')
        .replace(/^["'“”‘’`「」『』]+|["'“”‘’`「」『』]+$/gu, '')
        .replace(/^(?:핵심\s*요약\s*제목|요약\s*제목|핵심\s*제목|제목|요약)\s*[:：]\s*/u, '')
        .trim();
      if (s === prev) break;
    }
    s = s.replace(/\s+/g, ' ').replace(/[.?!~…]+$/u, '').trim();
    return trimTitleToWordBoundary(s, maxLen);
  };
  return pick(raw) || pick(fallbackText) || '찌닝 오피스 요청';
}

function mapNotionError(status, data, raw = '') {
  const code = String(data?.code || '');
  const msg = String(data?.message || raw.slice(0, 200));
  if (status === 401 || code === 'unauthorized') {
    return { status: 502, httpStatus: status, code: 'invalid_key', error: '노션 API 키가 올바르지 않아요. Vercel 환경변수(NOTION_API_KEY)를 확인해 주세요.' };
  }
  if (status === 403 || code === 'restricted_resource') {
    return { status: 502, httpStatus: status, code: 'restricted', error: '노션 DB에 통합(Integration) 연결 권한이 없어요. 노션 DB 우측 상단 메뉴에서 연결을 추가해 주세요.' };
  }
  if (status === 404 || code === 'object_not_found') {
    return { status: 502, httpStatus: status, code: 'not_found', error: '노션 요청함 DB를 찾지 못했어요. DB ID 불일치 또는 통합 연결 상태를 확인해 주세요.' };
  }
  if (status === 429 || code === 'rate_limited') {
    return { status: 429, httpStatus: status, code: 'rate_limited', error: '노션 요청이 잠시 많아요. 잠시 뒤에 다시 시도해 주세요.' };
  }
  if (status === 400 || code === 'validation_error') {
    return { status: 400, httpStatus: status, code: 'validation_error', error: `노션 DB 속성 형식이 맞지 않아요. (${msg.slice(0, 100)})` };
  }
  return { status: 502, httpStatus: status, code: 'upstream_error', error: `노션 요청함 연결 중 오류가 발생했어요. (HTTP ${status})` };
}

async function resolveDataSourceId(cfg) {
  if (cfg.dataSourceId) return cfg.dataSourceId;
  if (cachedDataSourceIds.has(cfg.dbId)) return cachedDataSourceIds.get(cfg.dbId);
  const res = await notionFetch(`/databases/${encodeURIComponent(cfg.dbId)}`, {
    method: 'GET',
    apiKey: cfg.apiKey,
    version: NOTION_VERSION_DS
  });
  const dsId = normalizeNotionId(res.data?.data_sources?.[0]?.id || '');
  if (res.ok && dsId) {
    cachedDataSourceIds.set(cfg.dbId, dsId);
    return dsId;
  }
  // If NOTION_PICKLE_DB_ID was already a data_source_id, return it directly
  return cfg.dbId;
}

async function createMailboxRow(cfg, properties) {
  // 1) 명시적으로 NOTION_PICKLE_DATA_SOURCE_ID가 설정된 경우 2025-09-03 data_source_id 사용
  if (cfg.dataSourceId) {
    return notionFetch('/pages', {
      method: 'POST',
      apiKey: cfg.apiKey,
      version: NOTION_VERSION_DS,
      body: { parent: { type: 'data_source_id', data_source_id: cfg.dataSourceId }, properties }
    });
  }
  // 2) 기본 database_id (2022-06-28) 시도 후, data_source가 필요한 경우 2025-09-03로 자동 폴백
  const first = await notionFetch('/pages', {
    method: 'POST',
    apiKey: cfg.apiKey,
    version: NOTION_VERSION_LEGACY,
    body: { parent: { database_id: cfg.dbId }, properties }
  });
  if (first.ok) return first;
  const needDs = first.status === 404 || (first.status === 400 && /data_source|multiple|database_id/i.test(String(first.data?.message || '')));
  if (!needDs) return first;

  const dsId = await resolveDataSourceId(cfg);
  return notionFetch('/pages', {
    method: 'POST',
    apiKey: cfg.apiKey,
    version: NOTION_VERSION_DS,
    body: { parent: { type: 'data_source_id', data_source_id: dsId }, properties }
  });
}

async function queryMailboxRows(cfg, queryBody) {
  if (cfg.dataSourceId) {
    return notionFetch(`/data_sources/${encodeURIComponent(cfg.dataSourceId)}/query`, {
      method: 'POST',
      apiKey: cfg.apiKey,
      version: NOTION_VERSION_DS,
      body: queryBody
    });
  }
  const first = await notionFetch(`/databases/${encodeURIComponent(cfg.dbId)}/query`, {
    method: 'POST',
    apiKey: cfg.apiKey,
    version: NOTION_VERSION_LEGACY,
    body: queryBody
  });
  if (first.ok) return first;
  const needDs = first.status === 404 || (first.status === 400 && /data_source|multiple|database/i.test(String(first.data?.message || '')));
  if (!needDs) return first;

  const dsId = await resolveDataSourceId(cfg);
  return notionFetch(`/data_sources/${encodeURIComponent(dsId)}/query`, {
    method: 'POST',
    apiKey: cfg.apiKey,
    version: NOTION_VERSION_DS,
    body: queryBody
  });
}

module.exports = async (req, res) => {
  const method = (req.method || 'GET').toUpperCase();
  if (method !== 'GET' && method !== 'POST' && method !== 'PATCH') {
    res.setHeader('Allow', 'GET, POST, PATCH');
    return sendJson(res, 405, { ok: false, error: '허용되지 않은 요청 방식이에요.' });
  }

  // 기존 1인 비밀번호 세션 쿠키 인증 통과 필수
  if (!isPasswordConfigured()) {
    return sendJson(res, 401, { ok: false, code: 'unauthorized', error: '로그인이 필요해요.' });
  }
  const session = verifyRequestSession(req);
  if (!session.valid) {
    return sendJson(res, 401, { ok: false, code: 'unauthorized', error: '로그인이 필요해요. 비밀번호를 입력해 로그인해 주세요.' });
  }
  if (session.shouldRefresh) setSessionCookie(req, res);

  const cfg = getConfig();

  if (method === 'GET') {
    const u = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
    const action = (u.searchParams.get('action') || 'status').toLowerCase();

    if (action !== 'poll') {
      return sendJson(res, 200, {
        ok: true,
        configured: cfg.configured
      });
    }

    if (!cfg.configured) {
      return sendJson(res, 503, {
        ok: false,
        code: 'not_configured',
        error: '피클 노션 우체통 환경변수(NOTION_API_KEY, NOTION_PICKLE_DB_ID)가 설정되지 않았어요.'
      });
    }

    const targetParam = u.searchParams.get('target') || '피클';
    const target = ALLOWED_TARGETS.has(targetParam) ? targetParam : '피클';
    const includePending = u.searchParams.get('includePending') === '1';

    const statusFilters = [
      { property: PROP.STATUS, select: { equals: '완료' } },
      { property: PROP.STATUS, select: { equals: '실패' } }
    ];
    if (includePending) {
      statusFilters.push(
        { property: PROP.STATUS, select: { equals: '대기' } },
        { property: PROP.STATUS, select: { equals: '처리중' } }
      );
    }

    const queryBody = {
      filter: {
        and: [
          { property: PROP.APPLIED, checkbox: { equals: false } },
          { property: PROP.TARGET, select: { equals: target } },
          { or: statusFilters }
        ]
      },
      sorts: [{ property: PROP.REQUESTED_AT, direction: 'descending' }],
      page_size: 30
    };

    try {
      const qRes = await queryMailboxRows(cfg, queryBody);
      if (!qRes.ok) {
        const mapped = mapNotionError(qRes.status, qRes.data, qRes.raw);
        return sendJson(res, mapped.status, { ok: false, code: mapped.code, error: mapped.error });
      }
      const rows = Array.isArray(qRes.data?.results) ? qRes.data.results.map(parseNotionRow) : [];
      return sendJson(res, 200, {
        ok: true,
        items: rows
      });
    } catch (e) {
      if (e?.name === 'AbortError') {
        return sendJson(res, 504, { ok: false, code: 'timeout', error: '노션 우체통 응답 시간이 초과되었어요. 잠시 뒤에 다시 시도해 주세요.' });
      }
      return sendJson(res, 502, { ok: false, code: 'network_error', error: '노션 우체통에 연결하지 못했어요.' });
    }
  }

  if (!checkSameOrigin(req)) {
    return sendJson(res, 403, { ok: false, code: 'forbidden_origin', error: '허용되지 않은 출처의 요청이에요.' });
  }

  if (!cfg.configured) {
    return sendJson(res, 503, {
      ok: false,
      code: 'not_configured',
      error: '피클 노션 우체통 환경변수(NOTION_API_KEY, NOTION_PICKLE_DB_ID)가 설정되지 않았어요.'
    });
  }

  let body;
  try {
    body = await readJsonBody(req, 512 * 1024);
  } catch (e) {
    return sendJson(res, e?.statusCode || 400, { ok: false, code: 'invalid_json', error: '요청 형식이 올바르지 않아요.' });
  }

  if (method === 'POST') {
    const requestText = String(body?.request || '').trim();
    const title = sanitizeMailboxTitle(body?.title || '', requestText, MAX_MAILBOX_TITLE_LEN);
    const targetRaw = String(body?.target || '피클').trim();
    const target = ALLOWED_TARGETS.has(targetRaw) ? targetRaw : '피클';
    const sourceUrl = sanitizeUrl(body?.sourceUrl);

    if (!requestText) {
      return sendJson(res, 400, { ok: false, code: 'empty_request', error: '피클에게 보낼 요청 내용을 적어 주세요.' });
    }

    const requestedAt = formatKstIso();
    const properties = {
      [PROP.TITLE]: { title: chunkRichText(title, 200, 1) },
      [PROP.STATUS]: { select: { name: '대기' } },
      [PROP.TARGET]: { select: { name: target } },
      [PROP.REQUEST]: { rich_text: chunkRichText(requestText) },
      [PROP.REQUESTED_AT]: { date: { start: requestedAt } },
      [PROP.APPLIED]: { checkbox: false }
    };
    if (sourceUrl) {
      properties[PROP.SOURCE_URL] = { url: sourceUrl };
    }

    try {
      const cRes = await createMailboxRow(cfg, properties);
      if (!cRes.ok) {
        const mapped = mapNotionError(cRes.status, cRes.data, cRes.raw);
        return sendJson(res, mapped.status, { ok: false, code: mapped.code, httpStatus: mapped.httpStatus, error: mapped.error });
      }
      return sendJson(res, 200, {
        ok: true,
        pageId: cRes.data?.id || '',
        url: cRes.data?.url || '',
        title,
        status: '대기',
        target,
        requestedAt
      });
    } catch (e) {
      if (e?.name === 'AbortError') {
        return sendJson(res, 504, { ok: false, code: 'timeout', httpStatus: 504, error: '노션 요청함 등록 시간이 초과되었어요. 잠시 뒤에 다시 시도해 주세요.' });
      }
      return sendJson(res, 502, { ok: false, code: 'network_error', httpStatus: 502, error: '노션 요청함에 요청을 보내지 못했어요.' });
    }
  }

  // PATCH: 오피스반영 = true 업데이트
  const pageId = normalizeNotionId(body?.pageId || '');
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(pageId)) {
    return sendJson(res, 400, { ok: false, code: 'invalid_page_id', error: '올바른 노션 항목 ID가 아니에요.' });
  }
  const applied = body?.applied !== false;

  try {
    const uRes = await notionFetch(`/pages/${encodeURIComponent(pageId)}`, {
      method: 'PATCH',
      apiKey: cfg.apiKey,
      version: NOTION_VERSION_LEGACY,
      body: {
        properties: {
          [PROP.APPLIED]: { checkbox: applied }
        }
      }
    });
    if (!uRes.ok) {
      const mapped = mapNotionError(uRes.status, uRes.data, uRes.raw);
      return sendJson(res, mapped.status, { ok: false, code: mapped.code, error: mapped.error });
    }
    return sendJson(res, 200, {
      ok: true,
      pageId: uRes.data?.id || pageId,
      applied
    });
  } catch (e) {
    if (e?.name === 'AbortError') {
      return sendJson(res, 504, { ok: false, code: 'timeout', error: '노션 반영 상태를 저장하지 못했어요.' });
    }
    return sendJson(res, 502, { ok: false, code: 'network_error', error: '노션 우체통과 통신하지 못했어요.' });
  }
};
