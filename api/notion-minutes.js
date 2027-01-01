// Vercel Serverless Function: /api/notion-minutes
// 세션 쿠키 인증 통과 후 '찌닝 오피스 AI 회의록' 페이지 아래에 새 하위 페이지를 생성해 AI 회의록을 저장
const {
  isPasswordConfigured,
  verifyRequestSession,
  setSessionCookie,
  checkSameOrigin,
  readJsonBody,
  sendJson
} = require('./_lib/auth');

const NOTION_BASE = 'https://api.notion.com/v1';
const NOTION_VERSION = '2022-06-28';
const UPSTREAM_TIMEOUT_MS = 25000;
const PARENT_TITLE = '찌닝 오피스 AI 회의록';
const DEFAULT_PARENT_PAGE_ID = '444fc373-35bb-8100-a694-dabdd570c216';

const SPEAKER_NAME = {
  me: '찌닝',
  claude: '클로드',
  gemini: '제미나이',
  gpt: '챗GPT',
  pickle: '피클',
  bird: '버드'
};

const cachedParentIds = new Map();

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
  const envPageId = normalizeNotionId(process.env.NOTION_MINUTES_PAGE_ID || '');
  return {
    apiKey,
    envPageId,
    configured: apiKey.length > 0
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

function readPageTitle(page) {
  const props = page?.properties || {};
  for (const val of Object.values(props)) {
    if (val?.type === 'title' && Array.isArray(val.title)) {
      return val.title.map(x => x?.plain_text ?? x?.text?.content ?? '').join('').trim();
    }
  }
  return '';
}

function formatKstDate(ts) {
  const d = ts ? new Date(ts) : new Date();
  const valid = Number.isNaN(d.getTime()) ? new Date() : d;
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Seoul',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false
  }).formatToParts(valid);
  const get = t => parts.find(p => p.type === t)?.value || '00';
  const hh = get('hour') === '24' ? '00' : get('hour');
  return {
    ymd: `${get('year')}.${get('month')}.${get('day')}`,
    hm: `${hh}:${get('minute')}`
  };
}

const MAX_SHORT_TITLE_LEN = 26;

function trimToWordBoundary(text, maxLen = MAX_SHORT_TITLE_LEN) {
  const s = String(text || '').replace(/\s+/g, ' ').trim();
  if (!s) return '';
  if (s.length <= maxLen) return s;

  const cut = s.slice(0, maxLen);
  const lastSpace = cut.lastIndexOf(' ');
  let picked = lastSpace >= 10 ? cut.slice(0, lastSpace).trim() : cut.trim();

  // 문장 끝에 덩그러니 남은 접속·수식어만 가볍게 정리 (명사 어근은 훼손하지 않음)
  picked = picked
    .replace(/\s+(?:및|또는|그리고|하지만|그러나|어떻게|무엇을|대해|대해서|대한|위한|관한|관련|관련해|관련해서|통해|통해서|위해|위해서)$/u, '')
    .replace(/[,:;·\-/|(\[{]+$/u, '')
    .trim();

  return picked || cut.trim();
}

function sanitizeShortTitle(raw, maxLen = MAX_SHORT_TITLE_LEN) {
  let s = String(raw || '').replace(/\r\n?/g, '\n').trim();
  if (!s) return '';
  // 첫 비어있지 않은 줄만 취하고 마크다운·따옴표·번호·날짜·라벨 접두를 순서 무관하게 반복 제거
  s = s.split('\n').map(l => l.trim()).find(Boolean) || '';
  for (let i = 0; i < 4; i++) {
    const prev = s;
    s = s
      .replace(/^[#>*\-\s•∙]+/u, '')
      .replace(/\*\*/g, '')
      .replace(/^["'“”‘’`「」『』\[\]()]+|["'“”‘’`「」『』\[\]()]+$/gu, '')
      .replace(/^(?:핵심\s*요약\s*제목|요약\s*제목|핵심\s*제목|회의\s*제목|제목|요약)\s*[:：]\s*/u, '')
      .replace(/^\d+\s*\]\s*/u, '')
      .replace(/^\d{4}[.\-/]\d{1,2}[.\-/]\d{1,2}\s+/u, '')
      .trim();
    if (s === prev) break;
  }
  s = s.replace(/\s+/g, ' ').replace(/[.?!~…]+$/u, '').trim();
  return trimToWordBoundary(s, maxLen);
}

function extractFallbackShortTitle(topic, maxLen = MAX_SHORT_TITLE_LEN) {
  const clean = String(topic || '').replace(/\r\n?/g, '\n').trim();
  if (!clean) return 'AI 회의';

  // 첫 줄·첫 문장 추출
  const firstLine = clean.split('\n').map(l => l.trim()).find(Boolean) || '';
  const firstSentence = firstLine.split(/(?<=[.?!？！])\s+/u)[0] || firstLine;
  let s = firstSentence
    .replace(/^[#>*\-\s•∙]+/u, '')
    .replace(/\s+/g, ' ')
    .replace(/[.?!？！~…]+$/u, '')
    .trim();

  // 구어체 요청·질문 어미 정리 (남는 핵심 문구가 충분할 때만)
  const strippedTail = s.replace(
    /\s*(?:어떻게\s*(?:하면|진행하면|준비하면|해야)\s*(?:좋을까요|좋을까|될까요|할까요)|어떻게\s*할까요|알려\s*주세요|알려주세요|알려\s*줘|알려줘|정리해\s*주세요|정리해주세요|정리해\s*줘|정리해줘|추천해\s*주세요|추천해주세요|추천해\s*줘|추천해줘|비교해\s*주세요|비교해주세요|비교해\s*줘|비교해줘|해\s*주세요|해주세요|해\s*줘|해줘|부탁드립니다|부탁해요|부탁해|궁금합니다|궁금해요|궁금해|고민이에요|고민입니다|할까요|어떨까요)\s*$/u,
    ''
  ).trim();
  if (strippedTail.length >= 4) s = strippedTail;

  const strippedHead = s.replace(/^(?:안녕하세요|혹시|저기|그런데)\s+/u, '').trim();
  if (strippedHead.length >= 6) s = strippedHead;

  const out = trimToWordBoundary(s, maxLen);
  return out || 'AI 회의';
}

function formatSubpageTitle(nextNum, at, topic, shortTitle = '') {
  const numStr = String(Math.max(1, Number(nextNum) || 1)).padStart(2, '0');
  const { ymd } = formatKstDate(at);
  const picked = sanitizeShortTitle(shortTitle, MAX_SHORT_TITLE_LEN)
    || extractFallbackShortTitle(topic, MAX_SHORT_TITLE_LEN)
    || 'AI 회의';
  return `${numStr}] ${ymd} ${picked}`;
}

function heading2(text) {
  return {
    object: 'block',
    type: 'heading_2',
    heading_2: { rich_text: chunkRichText(text, 1900, 1) }
  };
}

function heading3(text) {
  return {
    object: 'block',
    type: 'heading_3',
    heading_3: { rich_text: chunkRichText(text, 1900, 1) }
  };
}

function paragraph(text) {
  return {
    object: 'block',
    type: 'paragraph',
    paragraph: { rich_text: chunkRichText(text, 1900, 20) }
  };
}

function bulletItem(text) {
  return {
    object: 'block',
    type: 'bulleted_list_item',
    bulleted_list_item: { rich_text: chunkRichText(text, 1900, 20) }
  };
}

function numberedItem(text) {
  return {
    object: 'block',
    type: 'numbered_list_item',
    numbered_list_item: { rich_text: chunkRichText(text, 1900, 20) }
  };
}

function calloutBlock(text, emoji = '🤖') {
  return {
    object: 'block',
    type: 'callout',
    callout: {
      icon: { type: 'emoji', emoji },
      rich_text: chunkRichText(text, 1900, 10)
    }
  };
}

function textToBlocks(text) {
  const rawLines = String(text || '').replace(/\r\n?/g, '\n').split('\n');
  const blocks = [];
  for (const rawLine of rawLines) {
    const line = rawLine.trim();
    if (!line) continue;
    const hMatch = /^#{1,3}\s+(.+)$/.exec(line);
    if (hMatch) {
      blocks.push(heading3(hMatch[1].trim()));
      continue;
    }
    const bMatch = /^(?:[-•*∙○□])\s+(.+)$/.exec(line);
    if (bMatch) {
      blocks.push(bulletItem(bMatch[1].trim()));
      continue;
    }
    const nMatch = /^\d+[.)]\s+(.+)$/.exec(line);
    if (nMatch) {
      blocks.push(numberedItem(nMatch[1].trim()));
      continue;
    }
    blocks.push(paragraph(line));
  }
  return blocks;
}

function buildMinutesBlocks({ topic, at, attendees, turns, summary }) {
  const blocks = [];
  const { ymd, hm } = formatKstDate(at);
  const validTurns = (Array.isArray(turns) ? turns : []).filter(t => t && !t.error && String(t.text || '').trim());

  // 1. 참석 AI
  const attendeeList = Array.isArray(attendees) && attendees.length
    ? attendees.map(x => String(x || '').trim()).filter(Boolean)
    : [...new Set(validTurns.filter(t => t.who && t.who !== 'me').map(t => SPEAKER_NAME[t.who] || t.name || t.who))];
  const attendeeText = attendeeList.length ? attendeeList.join(', ') : '기록된 참석 AI 없음';
  blocks.push(heading2('참석 AI'));
  blocks.push(calloutBlock(`참석 AI : ${attendeeText}\n회의 시각 : ${ymd} ${hm} (KST)`, '🤖'));

  // 2. 질문 / 주제
  blocks.push(heading2('질문 / 주제'));
  const topicBlocks = textToBlocks(topic || '주제 없음');
  blocks.push(...(topicBlocks.length ? topicBlocks : [paragraph('주제 없음')]));

  // 3. 각 AI 발언
  blocks.push(heading2('각 AI 발언'));
  if (!validTurns.length) {
    blocks.push(paragraph('아직 기록된 발언이 없습니다.'));
  } else {
    const maxRound = Math.max(1, ...validTurns.map(t => Number(t.round) || 1));
    for (const t of validTurns) {
      const baseName = SPEAKER_NAME[t.who] || String(t.name || t.who || '비서').trim();
      const speakerLabel = t.who === 'me' ? `${baseName} (추가 의견)` : baseName;
      const r = Number(t.round) || 1;
      const head = maxRound > 1 ? `${speakerLabel} (${r}라운드)` : speakerLabel;
      blocks.push(heading3(head));
      blocks.push(...textToBlocks(t.text));
    }
  }

  // 4. 결론 · 다음 할 일
  blocks.push(heading2('결론 · 다음 할 일'));
  const sumText = String(summary || '').trim();
  if (sumText) {
    blocks.push(...textToBlocks(sumText));
  } else {
    blocks.push(paragraph('아직 회의 정리가 작성되지 않았습니다. 오피스에서 [정리하기]를 누른 뒤 다시 저장할 수 있어요.'));
  }

  return blocks;
}

async function notionFetch(path, { method = 'GET', apiKey, body } = {}) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), UPSTREAM_TIMEOUT_MS);
  try {
    const res = await fetch(`${NOTION_BASE}${path}`, {
      method,
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Notion-Version': NOTION_VERSION,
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

function mapNotionError(status, data, raw = '') {
  const code = String(data?.code || '');
  const msg = String(data?.message || raw.slice(0, 200));
  if (status === 401 || code === 'unauthorized') {
    return { status: 502, code: 'invalid_key', error: '노션 API 키가 올바르지 않아요. Vercel 환경변수(NOTION_API_KEY)를 확인해 주세요.' };
  }
  if (status === 403 || code === 'restricted_resource') {
    return { status: 502, code: 'restricted', error: `'${PARENT_TITLE}' 페이지에 노션 통합(Integration) 연결 권한이 없어요. 페이지 우측 상단 메뉴에서 연결을 추가해 주세요.` };
  }
  if (status === 404 || code === 'object_not_found') {
    return { status: 502, code: 'not_found', error: `'${PARENT_TITLE}' 페이지를 찾지 못했어요. 페이지 공유 연결 또는 NOTION_MINUTES_PAGE_ID를 확인해 주세요.` };
  }
  if (status === 429 || code === 'rate_limited') {
    return { status: 429, code: 'rate_limited', error: '노션 요청이 잠시 많아요. 잠시 뒤에 다시 시도해 주세요.' };
  }
  if (status === 400 || code === 'validation_error') {
    return { status: 400, code: 'validation_error', error: `노션 페이지 생성 형식이 맞지 않아요. (${msg.slice(0, 100)})` };
  }
  return { status: 502, code: 'upstream_error', error: `노션 회의록 저장 중 오류가 발생했어요. (${status})` };
}

async function resolveParentPageId(cfg) {
  if (cfg.envPageId) return { ok: true, pageId: cfg.envPageId };

  const cacheKey = cfg.apiKey.slice(-12);
  if (cachedParentIds.has(cacheKey)) {
    return { ok: true, pageId: cachedParentIds.get(cacheKey) };
  }

  // 1) '찌닝 오피스 AI 회의록' 페이지 제목 검색
  const searchRes = await notionFetch('/search', {
    method: 'POST',
    apiKey: cfg.apiKey,
    body: {
      query: PARENT_TITLE,
      filter: { property: 'object', value: 'page' },
      page_size: 20
    }
  });
  if (searchRes.ok && Array.isArray(searchRes.data?.results)) {
    const pages = searchRes.data.results.filter(p => p && p.object === 'page' && !p.archived && !p.in_trash);
    const exact = pages.find(p => readPageTitle(p) === PARENT_TITLE);
    const partial = exact || pages.find(p => readPageTitle(p).includes(PARENT_TITLE));
    if (partial?.id) {
      const id = normalizeNotionId(partial.id);
      cachedParentIds.set(cacheKey, id);
      return { ok: true, pageId: id };
    }
  } else if (!searchRes.ok && (searchRes.status === 401 || searchRes.status === 429)) {
    return { ok: false, mapped: mapNotionError(searchRes.status, searchRes.data, searchRes.raw) };
  }

  // 2) 기존 알려진 '찌닝 오피스 AI 회의록' 페이지 ID 확인
  const fallbackRes = await notionFetch(`/pages/${encodeURIComponent(DEFAULT_PARENT_PAGE_ID)}`, {
    method: 'GET',
    apiKey: cfg.apiKey
  });
  if (fallbackRes.ok && fallbackRes.data?.id && !fallbackRes.data.archived && !fallbackRes.data.in_trash) {
    const id = normalizeNotionId(fallbackRes.data.id);
    cachedParentIds.set(cacheKey, id);
    return { ok: true, pageId: id };
  }

  return {
    ok: false,
    mapped: {
      status: 502,
      code: 'parent_not_found',
      error: `'${PARENT_TITLE}' 부모 페이지를 찾지 못했어요. 노션 페이지에서 통합(Integration)을 연결하거나 NOTION_MINUTES_PAGE_ID를 설정해 주세요.`
    }
  };
}

async function getNextMinutesNumber(cfg, parentPageId) {
  let maxNum = 0;
  let cursor = '';
  for (let pageIdx = 0; pageIdx < 20; pageIdx++) {
    const qs = cursor ? `?page_size=100&start_cursor=${encodeURIComponent(cursor)}` : '?page_size=100';
    const res = await notionFetch(`/blocks/${encodeURIComponent(parentPageId)}/children${qs}`, {
      method: 'GET',
      apiKey: cfg.apiKey
    });
    if (!res.ok) {
      return { ok: false, mapped: mapNotionError(res.status, res.data, res.raw) };
    }
    const results = Array.isArray(res.data?.results) ? res.data.results : [];
    for (const blk of results) {
      if (blk?.type !== 'child_page') continue;
      const t = String(blk.child_page?.title || '').trim();
      const m = /^\s*(\d+)\s*\]/.exec(t);
      if (m) {
        const n = parseInt(m[1], 10);
        if (Number.isFinite(n) && n > maxNum) maxNum = n;
      }
    }
    if (!res.data?.has_more || !res.data?.next_cursor) break;
    cursor = String(res.data.next_cursor);
  }
  return { ok: true, nextNum: maxNum + 1 };
}

async function createSubpage(cfg, parentPageId, title, blocks) {
  const firstBatch = blocks.slice(0, 100);
  const createRes = await notionFetch('/pages', {
    method: 'POST',
    apiKey: cfg.apiKey,
    body: {
      parent: { type: 'page_id', page_id: parentPageId },
      properties: {
        title: { title: chunkRichText(title, 200, 1) }
      },
      children: firstBatch
    }
  });
  if (!createRes.ok) {
    return { ok: false, mapped: mapNotionError(createRes.status, createRes.data, createRes.raw) };
  }
  const pageId = createRes.data?.id || '';
  const url = createRes.data?.url || '';

  // 100블록 초과분은 방금 만든 하위 페이지에만 이어서 추가 (부모 페이지는 절대 건드리지 않음)
  if (pageId && blocks.length > 100) {
    for (let i = 100; i < blocks.length; i += 100) {
      const appRes = await notionFetch(`/blocks/${encodeURIComponent(pageId)}/children`, {
        method: 'PATCH',
        apiKey: cfg.apiKey,
        body: { children: blocks.slice(i, i + 100) }
      });
      if (!appRes.ok) {
        return { ok: false, mapped: mapNotionError(appRes.status, appRes.data, appRes.raw) };
      }
    }
  }
  return { ok: true, pageId, url };
}

const handler = async (req, res) => {
  const method = (req.method || 'GET').toUpperCase();
  if (method !== 'GET' && method !== 'POST') {
    res.setHeader('Allow', 'GET, POST');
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
    return sendJson(res, 200, {
      ok: true,
      configured: cfg.configured,
      hasPageId: Boolean(cfg.envPageId)
    });
  }

  if (!checkSameOrigin(req)) {
    return sendJson(res, 403, { ok: false, code: 'forbidden_origin', error: '허용되지 않은 출처의 요청이에요.' });
  }

  if (!cfg.configured) {
    return sendJson(res, 503, {
      ok: false,
      code: 'not_configured',
      error: '노션 API 키(NOTION_API_KEY)가 설정되지 않았어요. Vercel 환경변수를 확인해 주세요.'
    });
  }

  let body;
  try {
    body = await readJsonBody(req, 1024 * 1024);
  } catch (e) {
    return sendJson(res, e?.statusCode || 400, { ok: false, code: 'invalid_json', error: '요청 형식이 올바르지 않아요.' });
  }

  const topic = String(body?.topic || '').trim();
  const shortTitle = String(body?.shortTitle || '').trim();
  const turns = Array.isArray(body?.turns) ? body.turns : [];
  const summary = String(body?.summary || '').trim();
  const attendees = Array.isArray(body?.attendees) ? body.attendees : [];
  const at = body?.at || Date.now();

  if (!topic && !turns.length) {
    return sendJson(res, 400, { ok: false, code: 'empty_minutes', error: '저장할 회의 주제나 발언 내용이 없어요.' });
  }

  try {
    const parent = await resolveParentPageId(cfg);
    if (!parent.ok) {
      return sendJson(res, parent.mapped.status, { ok: false, code: parent.mapped.code, error: parent.mapped.error });
    }

    const numRes = await getNextMinutesNumber(cfg, parent.pageId);
    if (!numRes.ok) {
      return sendJson(res, numRes.mapped.status, { ok: false, code: numRes.mapped.code, error: numRes.mapped.error });
    }

    const title = formatSubpageTitle(numRes.nextNum, at, topic, shortTitle);
    const blocks = buildMinutesBlocks({ topic, at, attendees, turns, summary });
    const created = await createSubpage(cfg, parent.pageId, title, blocks);
    if (!created.ok) {
      return sendJson(res, created.mapped.status, { ok: false, code: created.mapped.code, error: created.mapped.error });
    }

    return sendJson(res, 200, {
      ok: true,
      pageId: created.pageId,
      url: created.url,
      title,
      number: numRes.nextNum,
      parentPageId: parent.pageId
    });
  } catch (e) {
    if (e?.name === 'AbortError') {
      return sendJson(res, 504, { ok: false, code: 'timeout', error: '노션 회의록 저장 시간이 초과되었어요. 잠시 뒤에 다시 시도해 주세요.' });
    }
    return sendJson(res, 502, { ok: false, code: 'network_error', error: '노션 서버에 연결하지 못했어요. 잠시 뒤에 다시 시도해 주세요.' });
  }
};

handler._test = {
  normalizeNotionId,
  formatKstDate,
  sanitizeShortTitle,
  extractFallbackShortTitle,
  formatSubpageTitle,
  buildMinutesBlocks,
  clearCache: () => cachedParentIds.clear()
};

module.exports = handler;
