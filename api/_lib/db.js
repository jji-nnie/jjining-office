// Vercel Storage / Neon Postgres 연결 및 office_docs 테이블 자동 초기화
const { Pool } = require('pg');

const CAPPED_COLS = ['meetings', 'jobs', 'team'];
const LISTS = [
  'todo', 'goal', 'books', 'study', 'meetings', 'jobs', 'skills', 'team',
  'plan', 'memos', 'games', 'lang', 'phrases', 'runs', 'projects', 'leaves'
];
const ALL_COLS = ['home', ...LISTS];
const PAGE_SIZE = 50;
const VALID_DOC_ID = /^(?!\.{1,2}$|__proto__$)[\w\-.~:@+]{1,200}$/;

function getDbUrl() {
  return String(
    process.env.DATABASE_URL ||
    process.env.POSTGRES_URL ||
    process.env.POSTGRES_PRISMA_URL ||
    ''
  ).trim();
}

function isDbConfigured() {
  const url = getDbUrl();
  return Boolean(url && !/YOUR_|example\.com/i.test(url));
}

function buildPoolConfig(rawUrl) {
  let connectionString = rawUrl;
  let useSsl = false;

  try {
    const u = new URL(rawUrl);
    const host = (u.hostname || '').toLowerCase();
    const isLocalHost = host === 'localhost' || host === '127.0.0.1' || host === '::1';
    const sslMode = (u.searchParams.get('sslmode') || '').toLowerCase();

    if (sslMode === 'disable') {
      useSsl = false;
    } else if (sslMode || !isLocalHost) {
      useSsl = true;
    }

    // pg v8.20+ sslmode 경고 및 channel_binding 호환 이슈 방지를 위해 SSL 옵션은 명시적으로 전달
    u.searchParams.delete('sslmode');
    u.searchParams.delete('channel_binding');
    connectionString = u.toString();
  } catch {
    useSsl = !/localhost|127\.0\.0\.1|sslmode=disable/i.test(rawUrl);
  }

  return {
    connectionString,
    max: 4,
    idleTimeoutMillis: 15000,
    connectionTimeoutMillis: 10000,
    ssl: useSsl ? { rejectUnauthorized: false } : false
  };
}

function getPool() {
  const rawUrl = getDbUrl();
  if (!rawUrl) {
    throw new Error('DATABASE_URL is not configured');
  }
  if (!globalThis.__jjiningPgPool || globalThis.__jjiningPgUrl !== rawUrl) {
    if (globalThis.__jjiningPgPool) {
      globalThis.__jjiningPgPool.end().catch(() => {});
    }
    globalThis.__jjiningPgPool = new Pool(buildPoolConfig(rawUrl));
    globalThis.__jjiningPgUrl = rawUrl;
    globalThis.__jjiningSchemaReady = null;
  }
  return globalThis.__jjiningPgPool;
}

async function ensureSchema() {
  const pool = getPool();
  if (!globalThis.__jjiningSchemaReady) {
    globalThis.__jjiningSchemaReady = (async () => {
      await pool.query(`
        CREATE TABLE IF NOT EXISTS office_docs (
          col TEXT NOT NULL,
          doc_id TEXT NOT NULL,
          at BIGINT NOT NULL DEFAULT 0,
          data JSONB NOT NULL DEFAULT '{}'::jsonb,
          search_text TEXT NOT NULL DEFAULT '',
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          PRIMARY KEY (col, doc_id)
        );
        CREATE INDEX IF NOT EXISTS idx_office_docs_col_at
          ON office_docs (col, at DESC, doc_id DESC);
        CREATE INDEX IF NOT EXISTS idx_office_docs_col_updated
          ON office_docs (col, updated_at DESC);
      `);
    })().catch(err => {
      globalThis.__jjiningSchemaReady = null;
      throw err;
    });
  }
  await globalThis.__jjiningSchemaReady;
  return pool;
}

function isPlainObject(v) {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function extractTextParts(val, out, budget) {
  if (budget.left <= 0 || val == null) return;
  if (typeof val === 'string') {
    const trimmed = val.trim();
    if (trimmed) {
      const piece = trimmed.slice(0, budget.left);
      out.push(piece);
      budget.left -= piece.length + 1;
    }
    return;
  }
  if (typeof val === 'number' && Number.isFinite(val)) {
    const s = String(val);
    out.push(s);
    budget.left -= s.length + 1;
    return;
  }
  if (Array.isArray(val)) {
    for (const item of val) {
      if (budget.left <= 0) break;
      extractTextParts(item, out, budget);
    }
    return;
  }
  if (typeof val === 'object') {
    for (const key of Object.keys(val)) {
      if (budget.left <= 0) break;
      extractTextParts(val[key], out, budget);
    }
  }
}

function makeSearchText(data) {
  const out = [];
  extractTextParts(data, out, { left: 32000 });
  return out.join('\n').slice(0, 32000);
}

function toSafeAt(data) {
  const n = Number(data?.at);
  return Number.isFinite(n) ? Math.round(n) : Date.now();
}

async function getSyncState(client) {
  const { rows } = await client.query(`
    SELECT
      COALESCE(to_char(MAX(updated_at) AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"'), '') AS max_updated,
      COUNT(*)::int AS total
    FROM office_docs
  `);
  const row = rows[0] || { max_updated: '', total: 0 };
  return {
    maxUpdated: String(row.max_updated || ''),
    total: Number(row.total) || 0
  };
}

module.exports = {
  ALL_COLS,
  LISTS,
  CAPPED_COLS,
  PAGE_SIZE,
  VALID_DOC_ID,
  getDbUrl,
  isDbConfigured,
  getPool,
  ensureSchema,
  isPlainObject,
  makeSearchText,
  toSafeAt,
  getSyncState
};
