// Vercel Serverless Function: /api/docs
// 인증된 세션만 접근 가능 (미인증 시 401). 모든 읽기/쓰기/삭제/검색/더보기/백업을 같은 도메인에서 처리.
const {
  ALL_COLS,
  CAPPED_COLS,
  PAGE_SIZE,
  VALID_DOC_ID,
  isDbConfigured,
  ensureSchema,
  isPlainObject,
  makeSearchText,
  toSafeAt,
  getSyncState
} = require('./_lib/db');
const {
  verifyRequestSession,
  checkSameOrigin,
  readJsonBody,
  sendJson
} = require('./_lib/auth');

const COL_SET = new Set(ALL_COLS);
const CAPPED_SET = new Set(CAPPED_COLS);

function parseLimitsParam(raw) {
  const limits = Object.fromEntries(CAPPED_COLS.map(c => [c, PAGE_SIZE]));
  if (!raw) return limits;
  for (const part of String(raw).split(',')) {
    const [col, val] = part.split(':');
    if (CAPPED_SET.has(col)) {
      const n = parseInt(val, 10);
      if (Number.isFinite(n)) {
        limits[col] = Math.max(PAGE_SIZE, Math.min(2000, n));
      }
    }
  }
  return limits;
}

async function fetchInitPayload(pool, limits) {
  const docs = Object.fromEntries(ALL_COLS.map(c => [c, {}]));
  const more = Object.fromEntries(
    CAPPED_COLS.map(c => [c, { has: false, cursorAt: null, cursorId: '', limit: limits[c] }])
  );

  const nonCappedCols = ALL_COLS.filter(c => !CAPPED_SET.has(c));

  const [nonCappedRes, cappedResults, sync] = await Promise.all([
    pool.query(
      'SELECT col, doc_id, data FROM office_docs WHERE col = ANY($1::text[])',
      [nonCappedCols]
    ),
    Promise.all(
      CAPPED_COLS.map(col =>
        pool.query(
          'SELECT doc_id, at, data FROM office_docs WHERE col = $1 ORDER BY at DESC, doc_id DESC LIMIT $2',
          [col, limits[col] + 1]
        ).then(r => ({ col, rows: r.rows }))
      )
    ),
    getSyncState(pool)
  ]);

  for (const row of nonCappedRes.rows) {
    if (docs[row.col]) docs[row.col][row.doc_id] = row.data;
  }

  for (const { col, rows } of cappedResults) {
    const lim = limits[col];
    const hasMore = rows.length > lim;
    const page = hasMore ? rows.slice(0, lim) : rows;
    for (const row of page) {
      docs[col][row.doc_id] = row.data;
    }
    const last = page[page.length - 1];
    more[col] = {
      has: hasMore,
      cursorAt: last ? (Number.isFinite(Number(last.at)) ? Number(last.at) : 0) : null,
      cursorId: last ? String(last.doc_id) : '',
      limit: lim
    };
  }

  return { docs, more, sync };
}

function escapeIlike(str) {
  return String(str).replace(/[\\%_]/g, m => '\\' + m);
}

module.exports = async (req, res) => {
  const method = (req.method || 'GET').toUpperCase();

  if (!isDbConfigured()) {
    return sendJson(res, 503, { error: 'database_not_configured' });
  }

  // 미인증 요청은 무조건 401로 차단
  const session = verifyRequestSession(req);
  if (!session.valid) {
    return sendJson(res, 401, { error: 'unauthorized' });
  }

  if (method !== 'GET' && !checkSameOrigin(req)) {
    return sendJson(res, 403, { error: 'forbidden_origin' });
  }

  let pool;
  try {
    pool = await ensureSchema();
  } catch (err) {
    console.error('[api/docs] DB init error:', err?.message || err);
    return sendJson(res, 503, { error: 'database_unavailable' });
  }

  const url = new URL(req.url || '/api/docs', 'http://localhost');
  const params = url.searchParams;

  try {
    if (method === 'GET') {
      const action = params.get('action') || 'init';

      if (action === 'sync') {
        const since = params.get('since') || '';
        const clientTotal = parseInt(params.get('total') || '-1', 10);
        const state = await getSyncState(pool);
        if (since === state.maxUpdated && clientTotal === state.total) {
          return sendJson(res, 200, { changed: false, sync: state });
        }
        const limits = parseLimitsParam(params.get('limits'));
        const payload = await fetchInitPayload(pool, limits);
        return sendJson(res, 200, { changed: true, ...payload });
      }

      if (action === 'init') {
        const limits = parseLimitsParam(params.get('limits'));
        const payload = await fetchInitPayload(pool, limits);
        return sendJson(res, 200, payload);
      }

      if (action === 'more') {
        const col = params.get('col') || '';
        if (!CAPPED_SET.has(col)) {
          return sendJson(res, 400, { error: 'invalid_collection' });
        }
        const beforeAtRaw = params.get('beforeAt');
        const beforeId = params.get('beforeId') || '';
        const limit = Math.max(1, Math.min(200, parseInt(params.get('limit') || String(PAGE_SIZE), 10) || PAGE_SIZE));

        let rows;
        if (beforeAtRaw !== null && beforeAtRaw !== '' && Number.isFinite(Number(beforeAtRaw))) {
          const beforeAt = Math.round(Number(beforeAtRaw));
          if (beforeId) {
            ({ rows } = await pool.query(
              `SELECT doc_id, at, data
               FROM office_docs
               WHERE col = $1
                 AND (at < $2 OR (at = $2 AND doc_id < $3))
               ORDER BY at DESC, doc_id DESC
               LIMIT $4`,
              [col, beforeAt, beforeId, limit + 1]
            ));
          } else {
            ({ rows } = await pool.query(
              `SELECT doc_id, at, data
               FROM office_docs
               WHERE col = $1 AND at < $2
               ORDER BY at DESC, doc_id DESC
               LIMIT $3`,
              [col, beforeAt, limit + 1]
            ));
          }
        } else {
          ({ rows } = await pool.query(
            `SELECT doc_id, at, data
             FROM office_docs
             WHERE col = $1
             ORDER BY at DESC, doc_id DESC
             LIMIT $2`,
            [col, limit + 1]
          ));
        }

        const hasMore = rows.length > limit;
        const page = hasMore ? rows.slice(0, limit) : rows;
        const last = page[page.length - 1];
        return sendJson(res, 200, {
          col,
          items: page.map(r => ({
            id: r.doc_id,
            at: Number.isFinite(Number(r.at)) ? Number(r.at) : 0,
            data: r.data
          })),
          hasMore,
          cursorAt: last ? (Number.isFinite(Number(last.at)) ? Number(last.at) : 0) : null,
          cursorId: last ? String(last.doc_id) : ''
        });
      }

      if (action === 'search') {
        const q = String(params.get('q') || '').trim().slice(0, 200);
        if (!q) return sendJson(res, 200, { items: [] });

        const rawCols = (params.get('cols') || 'meetings,jobs,team')
          .split(',')
          .map(s => s.trim())
          .filter(c => COL_SET.has(c));
        const cols = rawCols.length ? rawCols : CAPPED_COLS;

        const terms = q.split(/\s+/).filter(Boolean).slice(0, 8);
        if (!terms.length) return sendJson(res, 200, { items: [] });

        const values = [cols];
        const whereTerms = terms.map((term, i) => {
          values.push(`%${escapeIlike(term)}%`);
          return `search_text ILIKE $${i + 2} ESCAPE '\\'`;
        });

        const { rows } = await pool.query(
          `SELECT col, doc_id, at, data
           FROM office_docs
           WHERE col = ANY($1::text[]) AND ${whereTerms.join(' AND ')}
           ORDER BY at DESC, doc_id DESC
           LIMIT 100`,
          values
        );

        return sendJson(res, 200, {
          items: rows.map(r => ({
            col: r.col,
            id: r.doc_id,
            at: Number.isFinite(Number(r.at)) ? Number(r.at) : 0,
            data: r.data
          }))
        });
      }

      if (action === 'all') {
        const docs = Object.fromEntries(ALL_COLS.map(c => [c, {}]));
        const { rows } = await pool.query('SELECT col, doc_id, data FROM office_docs');
        for (const r of rows) {
          if (docs[r.col]) docs[r.col][r.doc_id] = r.data;
        }
        return sendJson(res, 200, { docs });
      }

      return sendJson(res, 400, { error: 'unknown_action' });
    }

    if (method === 'PUT' || method === 'POST') {
      let body;
      try {
        body = await readJsonBody(req);
      } catch (e) {
        return sendJson(res, e.statusCode || 400, { error: 'invalid_json' });
      }

      if (method === 'POST' && body?.action === 'batch') {
        const items = Array.isArray(body.items) ? body.items : null;
        if (!items || items.length === 0) {
          const sync = await getSyncState(pool);
          return sendJson(res, 200, { ok: true, count: 0, sync });
        }
        if (items.length > 250) {
          return sendJson(res, 400, { error: 'batch_too_large' });
        }

        for (const item of items) {
          if (!item || !COL_SET.has(item.col) || !VALID_DOC_ID.test(String(item.id || ''))) {
            return sendJson(res, 400, { error: 'invalid_batch_item' });
          }
          if (item.data !== null && !isPlainObject(item.data)) {
            return sendJson(res, 400, { error: 'invalid_batch_data' });
          }
        }

        const client = await pool.connect();
        try {
          await client.query('BEGIN');
          for (const item of items) {
            const id = String(item.id);
            if (item.data === null) {
              await client.query(
                'DELETE FROM office_docs WHERE col = $1 AND doc_id = $2',
                [item.col, id]
              );
            } else {
              const at = toSafeAt(item.data);
              const searchText = makeSearchText(item.data);
              await client.query(
                `INSERT INTO office_docs (col, doc_id, at, data, search_text, updated_at)
                 VALUES ($1, $2, $3, $4::jsonb, $5, NOW())
                 ON CONFLICT (col, doc_id)
                 DO UPDATE SET
                   at = EXCLUDED.at,
                   data = EXCLUDED.data,
                   search_text = EXCLUDED.search_text,
                   updated_at = NOW()`,
                [item.col, id, at, JSON.stringify(item.data), searchText]
              );
            }
          }
          const sync = await getSyncState(client);
          await client.query('COMMIT');
          return sendJson(res, 200, { ok: true, count: items.length, sync });
        } catch (err) {
          await client.query('ROLLBACK').catch(() => {});
          throw err;
        } finally {
          client.release();
        }
      }

      // 단건 저장/수정 (PUT 또는 POST)
      const col = String(body?.col || '');
      const id = String(body?.id || body?.doc_id || '');
      const data = body?.data;
      if (!COL_SET.has(col) || !VALID_DOC_ID.test(id) || !isPlainObject(data)) {
        return sendJson(res, 400, { error: 'invalid_document' });
      }

      const at = toSafeAt(data);
      const searchText = makeSearchText(data);
      await pool.query(
        `INSERT INTO office_docs (col, doc_id, at, data, search_text, updated_at)
         VALUES ($1, $2, $3, $4::jsonb, $5, NOW())
         ON CONFLICT (col, doc_id)
         DO UPDATE SET
           at = EXCLUDED.at,
           data = EXCLUDED.data,
           search_text = EXCLUDED.search_text,
           updated_at = NOW()`,
        [col, id, at, JSON.stringify(data), searchText]
      );
      const sync = await getSyncState(pool);
      return sendJson(res, 200, { ok: true, sync });
    }

    if (method === 'DELETE') {
      let col = params.get('col') || '';
      let id = params.get('id') || params.get('doc_id') || '';
      if (!col || !id) {
        try {
          const body = await readJsonBody(req, 16 * 1024);
          col = col || String(body?.col || '');
          id = id || String(body?.id || body?.doc_id || '');
        } catch {}
      }
      if (!COL_SET.has(col) || !VALID_DOC_ID.test(id)) {
        return sendJson(res, 400, { error: 'invalid_document' });
      }
      await pool.query('DELETE FROM office_docs WHERE col = $1 AND doc_id = $2', [col, id]);
      const sync = await getSyncState(pool);
      return sendJson(res, 200, { ok: true, sync });
    }

    res.setHeader('Allow', 'GET, POST, PUT, DELETE');
    return sendJson(res, 405, { error: 'method_not_allowed' });
  } catch (err) {
    console.error('[api/docs] error:', err?.message || err);
    return sendJson(res, 500, { error: 'internal_error' });
  }
};
