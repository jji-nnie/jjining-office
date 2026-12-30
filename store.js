// 찌닝 오피스 저장소 어댑터 : claude.ai DB / 같은 도메인 Vercel API(/api/auth, /api/docs) / 로컬 브라우저(localStorage) 자동 전환
// One document per item. Nothing is written before the database has answered, so an unread document is never replaced.
window.store = (() => {
  const CAPPED = ['meetings', 'jobs', 'team'];
  const PAGE_SIZE = 50; // 기본 최신순 50건 표시, 200건 고정 제한 해제([이전 기록 더보기]로 과거 기록 계속 로드)
  const LISTS = ['todo', 'goal', 'books', 'study', 'meetings', 'jobs', 'skills', 'team', 'plan', 'memos', 'games', 'lang', 'phrases', 'runs', 'projects', 'leaves'];
  const ALL_COLS = ['home', ...LISTS];
  const LOCAL_KEY = 'jjining-office-local-v1';
  const POLL_INTERVAL_MS = 15000;
  const FOCUS_DEBOUNCE_MS = 2000;

  const ears = [];
  const rows = Object.fromEntries(ALL_COLS.map(n => [n, new Map()]));
  const older = Object.fromEntries(CAPPED.map(n => [n, new Map()])); // claude 모드에서 loadMore로 불러온 과거 기록
  const moreState = Object.fromEntries(CAPPED.map(n => [n, { has: false, busy: false, cursor: Infinity, cursorId: '', limit: PAGE_SIZE }]));
  const sure = new Set();
  const jobs = new Map();
  const S = { status: 'loading', saving: 'idle', mode: 'loading', user: null, authError: '', authConfigured: true };

  let adapter = null; // 'claude' | 'api' | 'local'
  let where = {}; // claude.ai collection refs
  let localCache = null; // local mode full store { home: {}, ... }
  let filling = false;
  let syncState = { maxUpdated: '', total: -1 };
  let pollTimer = null;
  let pollInFlight = false;
  let lastPollAt = 0;
  let syncListenersBound = false;

  const tell = name => ears.forEach(f => { try { f(name); } catch {} });
  const status = s => { if (S.status != s) { S.status = s; tell('status'); } };
  const deepClone = v => v == null ? v : JSON.parse(JSON.stringify(v));

  function clearMemory() {
    for (const n of ALL_COLS) rows[n] = new Map();
    for (const n of CAPPED) {
      older[n] = new Map();
      moreState[n] = { has: false, busy: false, cursor: Infinity, cursorId: '', limit: PAGE_SIZE };
    }
    sure.clear();
    syncState = { maxUpdated: '', total: -1 };
  }

  // ---- LocalStorage 어댑터 (환경변수 미설정 로컬 환경 및 오프라인 안전 폴백)
  function readLocalStore() {
    if (localCache) return localCache;
    const base = Object.fromEntries(ALL_COLS.map(n => [n, {}]));
    try {
      const raw = JSON.parse(localStorage.getItem(LOCAL_KEY) ?? 'null');
      if (raw && typeof raw == 'object') {
        for (const n of ALL_COLS) if (raw[n] && typeof raw[n] == 'object') base[n] = raw[n];
      }
    } catch {}
    localCache = base;
    return base;
  }
  function persistLocalStore() {
    try { localStorage.setItem(LOCAL_KEY, JSON.stringify(readLocalStore())); } catch {}
  }
  function hydrateLocal(col) {
    const bag = readLocalStore()[col] ?? {};
    const entries = Object.entries(bag);
    if (!CAPPED.includes(col)) {
      rows[col] = new Map(entries.map(([id, d]) => [id, deepClone(d)]));
      sure.add(col);
      return;
    }
    const sorted = entries.sort((a, b) => (b[1]?.at ?? 0) - (a[1]?.at ?? 0));
    const lim = moreState[col].limit;
    const slice = sorted.slice(0, lim);
    rows[col] = new Map(slice.map(([id, d]) => [id, deepClone(d)]));
    moreState[col].has = sorted.length > slice.length;
    moreState[col].cursor = slice.length ? Math.min(...slice.map(([, d]) => d?.at ?? Infinity)) : Infinity;
    moreState[col].cursorId = slice.length ? slice[slice.length - 1][0] : '';
    sure.add(col);
  }
  function startLocal() {
    stopPolling();
    adapter = 'local';
    S.mode = 'local';
    S.user = null;
    S.authError = '';
    clearMemory();
    for (const n of ALL_COLS) hydrateLocal(n);
    status('ready');
    for (const n of ALL_COLS) tell(n);
  }

  // ---- 같은 도메인 API 호출 헬퍼
  async function apiRequest(path, opts = {}) {
    const headers = { ...(opts.headers || {}) };
    if (opts.body !== undefined && !headers['Content-Type']) {
      headers['Content-Type'] = 'application/json';
    }
    const res = await fetch(path, {
      method: opts.method || 'GET',
      credentials: 'same-origin',
      cache: 'no-store',
      headers,
      body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined
    });
    const ct = (res.headers.get('content-type') || '').toLowerCase();
    const json = ct.includes('json') ? await res.json().catch(() => null) : null;
    return { ok: res.ok, status: res.status, json };
  }

  function handleUnauthorized(msg) {
    stopPolling();
    jobs.clear();
    S.saving = 'idle';
    S.user = null;
    S.authError = msg || '다시 로그인해 주세요.';
    clearMemory();
    status('auth');
    tell('saving');
  }

  function limitsQuery() {
    return CAPPED.map(c => `${c}:${Math.max(PAGE_SIZE, moreState[c]?.limit || PAGE_SIZE)}`).join(',');
  }

  function applyPendingOverlay(col) {
    for (const job of jobs.values()) if (job.name == col) {
      const w = job.next ?? job.now;
      if (!w) continue;
      if (w.data) rows[col].set(job.id, w.data); else rows[col].delete(job.id);
    }
  }

  function applyServerSnapshot(payload, notifyOnlyChanged = false) {
    const docs = payload?.docs || {};
    const more = payload?.more || {};
    const changedCols = [];

    for (const col of ALL_COLS) {
      const incoming = docs[col] || {};
      const nextMap = new Map(Object.entries(incoming));
      const prevMap = rows[col];
      let changed = !sure.has(col) || prevMap.size !== nextMap.size;
      if (!changed) {
        for (const [id, val] of nextMap) {
          if (!prevMap.has(id) || JSON.stringify(prevMap.get(id)) !== JSON.stringify(val)) {
            changed = true;
            break;
          }
        }
      }
      rows[col] = nextMap;
      applyPendingOverlay(col);
      sure.add(col);
      if (CAPPED.includes(col) && more[col]) {
        const m = more[col];
        moreState[col] = {
          has: !!m.has,
          busy: false,
          cursor: Number.isFinite(Number(m.cursorAt)) ? Number(m.cursorAt) : Infinity,
          cursorId: String(m.cursorId || ''),
          limit: Math.max(PAGE_SIZE, Number(m.limit) || PAGE_SIZE)
        };
      }
      if (!notifyOnlyChanged || changed) changedCols.push(col);
    }

    if (payload?.sync && typeof payload.sync === 'object') {
      syncState = {
        maxUpdated: String(payload.sync.maxUpdated || ''),
        total: Number.isFinite(Number(payload.sync.total)) ? Number(payload.sync.total) : -1
      };
    }

    for (const col of changedCols) tell(col);
  }

  function stopPolling() {
    if (pollTimer) {
      clearInterval(pollTimer);
      pollTimer = null;
    }
  }

  function bindSyncListeners() {
    if (syncListenersBound) return;
    syncListenersBound = true;
    const trigger = () => {
      if (document.hidden || adapter != 'api' || !S.user || jobs.size || filling) return;
      if (Date.now() - lastPollAt < FOCUS_DEBOUNCE_MS) return;
      pollSync(false);
    };
    document.addEventListener('visibilitychange', () => { if (!document.hidden) trigger(); });
    window.addEventListener('focus', trigger);
    window.addEventListener('online', () => {
      if (adapter == 'api' && S.user && !jobs.size && !filling) pollSync(true);
    });
  }

  function startPolling() {
    stopPolling();
    bindSyncListeners();
    pollTimer = setInterval(() => {
      if (document.hidden || adapter != 'api' || !S.user || jobs.size || filling || pollInFlight) return;
      pollSync(false);
    }, POLL_INTERVAL_MS);
  }

  async function loadApiInit(silent = false) {
    const late = !silent ? setTimeout(() => { if (S.status == 'loading') status('slow'); }, 10000) : null;
    pollInFlight = true;
    lastPollAt = Date.now();
    try {
      const r = await apiRequest(`./api/docs?action=init&limits=${encodeURIComponent(limitsQuery())}`);
      if (late) clearTimeout(late);
      if (r.status === 401) {
        handleUnauthorized('비밀번호를 입력해 로그인해 주세요.');
        return false;
      }
      if (!r.ok || !r.json) {
        if (!silent) {
          S.authError = '데이터를 불러오지 못했어요. 잠시 뒤에 다시 시도해 주세요.';
          status('slow');
        }
        return false;
      }
      applyServerSnapshot(r.json, silent);
      if (!silent) status('ready');
      startPolling();
      return true;
    } catch {
      if (late) clearTimeout(late);
      if (!silent) {
        S.authError = '서버에 연결하지 못했어요. 인터넷 연결을 확인해 주세요.';
        status('slow');
      }
      return false;
    } finally {
      pollInFlight = false;
    }
  }

  async function pollSync(force = false) {
    if (adapter != 'api' || !S.user || pollInFlight || jobs.size || filling) return false;
    if (force || syncState.total < 0) return loadApiInit(true);
    pollInFlight = true;
    lastPollAt = Date.now();
    try {
      const qs = new URLSearchParams({
        action: 'sync',
        since: syncState.maxUpdated,
        total: String(syncState.total),
        limits: limitsQuery()
      });
      const r = await apiRequest(`./api/docs?${qs.toString()}`);
      if (r.status === 401) {
        handleUnauthorized('세션이 만료되었어요. 비밀번호를 다시 입력해 주세요.');
        return false;
      }
      if (!r.ok || !r.json) return false;
      if (r.json.changed) {
        applyServerSnapshot(r.json, true);
        return true;
      }
      return false;
    } catch {
      return false;
    } finally {
      pollInFlight = false;
    }
  }

  // ---- 공통 쓰기 큐 (어댑터별 실제 저장 함수 호출)
  async function persistDoc(col, id, data) {
    if (adapter == 'claude') {
      const ref = where[col].doc(id);
      return data ? ref.set(data) : ref.delete();
    }
    if (adapter == 'api') {
      if (!S.user) throw { code: 'unauthenticated' };
      const r = data
        ? await apiRequest('./api/docs', { method: 'PUT', body: { col, id, data } })
        : await apiRequest(`./api/docs?col=${encodeURIComponent(col)}&id=${encodeURIComponent(id)}`, { method: 'DELETE' });
      if (r.status === 401) {
        handleUnauthorized('세션이 만료되었어요. 비밀번호를 다시 입력해 주세요.');
        throw { code: 'unauthenticated' };
      }
      if (!r.ok) {
        throw { code: r.status === 429 ? 'rate_limited' : r.status >= 500 ? 'unavailable' : 'aborted' };
      }
      if (r.json?.sync && jobs.size <= 1) {
        syncState = {
          maxUpdated: String(r.json.sync.maxUpdated || ''),
          total: Number.isFinite(Number(r.json.sync.total)) ? Number(r.json.sync.total) : syncState.total
        };
      }
      return;
    }
    if (adapter == 'local') {
      const bag = readLocalStore()[col];
      if (data) bag[id] = deepClone(data); else delete bag[id];
      persistLocalStore();
      return;
    }
    throw { code: 'unavailable' };
  }

  async function push(job) { // one write at a time for each document; a newer value waits its turn
    if (job.busy) return;
    job.busy = true; S.saving = 'busy'; tell('saving');
    while (job.next) {
      const { data } = job.next; job.now = job.next; job.next = null;
      try { await persistDoc(job.name, job.id, data); job.now = null; }
      catch (e) {
        if (e?.code === 'unauthenticated') { job.busy = false; return; }
        job.next ??= job.now; job.now = null; job.busy = false; job.failed = true; S.saving = 'failed'; tell('saving'); return;
      }
    }
    jobs.delete(job.key);
    if (![...jobs.values()].some(j => j.failed)) S.saving = jobs.size ? 'busy' : 'saved';
    tell('saving');
  }

  const write = (name, id, data) => {
    if (!sure.has(name)) return false;
    if (data) {
      rows[name].set(id, data);
      if (CAPPED.includes(name)) older[name].delete(id);
    } else {
      rows[name].delete(id);
      if (CAPPED.includes(name)) older[name].delete(id);
    }
    const key = name + '/' + id, job = jobs.get(key) ?? { key, name, id };
    jobs.set(key, job); job.next = { data }; job.failed = false;
    tell(name);
    push(job);
    return true;
  };

  // ---- Adapter 1: claude.ai DB
  function listenClaude(name, query) {
    const late = setTimeout(() => status('slow'), 10000);
    query.onSnapshot(snap => {
      const seen = new Map();
      if (CAPPED.includes(name)) {
        for (const [id, d] of older[name]) seen.set(id, d);
      }
      for (const d of snap.docs) seen.set(d.id, d.data());
      for (const job of jobs.values()) if (job.name == name) {
        const w = job.next ?? job.now;
        if (!w) continue;
        if (w.data) seen.set(job.id, w.data); else seen.delete(job.id);
      }
      rows[name] = seen;
      if (CAPPED.includes(name)) {
        if (older[name].size === 0) moreState[name].has = snap.docs.length >= PAGE_SIZE;
        const minAt = [...seen.values()].reduce((a, d) => Math.min(a, d?.at ?? a), Infinity);
        moreState[name].cursor = minAt;
      }
      if (!snap.metadata.fromCache) {
        clearTimeout(late); sure.add(name);
        if (sure.size == ALL_COLS.length) status('ready');
      }
      tell(name);
    }, () => { clearTimeout(late); sure.delete(name); status('off'); });
  }

  // ---- 비밀번호 로그인 / 로그아웃 / 수동 동기화
  async function signIn(password) {
    if (adapter != 'api') return { ok: false, error: '서버 동기화 모드가 아니에요.' };
    S.authError = '';
    try {
      const r = await apiRequest('./api/auth', { method: 'POST', body: { password: String(password || '') } });
      if (!r.ok || !r.json?.authenticated) {
        const msg = r.json?.error || '비밀번호가 맞지 않아요.';
        S.authError = msg;
        tell('status');
        return { ok: false, error: msg };
      }
      S.user = { authenticated: true };
      S.authError = '';
      clearMemory();
      status('loading');
      await loadApiInit(false);
      return { ok: true };
    } catch {
      const msg = '로그인 요청을 보내지 못했어요. 인터넷 연결을 확인해 주세요.';
      S.authError = msg;
      tell('status');
      return { ok: false, error: msg };
    }
  }

  async function signOut() {
    if (adapter != 'api') return false;
    stopPolling();
    try { await apiRequest('./api/auth', { method: 'POST', body: { action: 'logout' } }); } catch {}
    jobs.clear();
    S.saving = 'idle';
    S.user = null;
    S.authError = '';
    clearMemory();
    status('auth');
    return true;
  }

  async function refresh() {
    if (adapter == 'api' && S.user) return loadApiInit(true);
    if (adapter == 'local') { for (const n of ALL_COLS) { hydrateLocal(n); tell(n); } }
  }

  // ---- 200건 제한 해제 : 과거 기록 페이지 단위 계속 불러오기 (meetings, jobs, team)
  async function loadMore(name) {
    if (!CAPPED.includes(name) || !sure.has(name)) return 0;
    const st = moreState[name];
    if (!st.has || st.busy) return 0;
    st.busy = true; tell(name);
    let added = 0;
    try {
      if (adapter == 'local') {
        const before = rows[name].size;
        st.limit += PAGE_SIZE;
        hydrateLocal(name);
        added = Math.max(0, rows[name].size - before);
      } else if (adapter == 'claude') {
        const curMin = [...rows[name].values()].reduce((a, d) => Math.min(a, d?.at ?? a), Infinity);
        const snap = await where[name].where('at', '<=', curMin).orderBy('at', 'desc').limit(PAGE_SIZE + 1).get();
        let fresh = 0;
        for (const d of snap.docs) {
          if (!rows[name].has(d.id)) {
            rows[name].set(d.id, d.data());
            older[name].set(d.id, d.data());
            fresh++;
          }
        }
        added = fresh;
        const nextMin = [...rows[name].values()].reduce((a, d) => Math.min(a, d?.at ?? a), Infinity);
        st.has = snap.docs.length > PAGE_SIZE && (fresh > 0 || nextMin < curMin);
        st.cursor = nextMin;
      } else if (adapter == 'api' && S.user) {
        const qs = new URLSearchParams({ action: 'more', col: name, limit: String(PAGE_SIZE) });
        if (Number.isFinite(st.cursor)) qs.set('beforeAt', String(st.cursor));
        if (st.cursorId) qs.set('beforeId', st.cursorId);
        const r = await apiRequest(`./api/docs?${qs.toString()}`);
        if (r.status === 401) {
          handleUnauthorized('세션이 만료되었어요. 비밀번호를 다시 입력해 주세요.');
          return 0;
        }
        if (r.ok && Array.isArray(r.json?.items)) {
          for (const item of r.json.items) {
            if (!rows[name].has(item.id)) {
              rows[name].set(item.id, item.data);
              added++;
            }
          }
          st.has = !!r.json.hasMore;
          if (Number.isFinite(Number(r.json.cursorAt))) st.cursor = Number(r.json.cursorAt);
          if (r.json.cursorId) st.cursorId = String(r.json.cursorId);
          st.limit = Math.max(st.limit + PAGE_SIZE, rows[name].size);
        }
      }
    } finally {
      st.busy = false;
      tell(name);
    }
    return added;
  }

  // 통합 검색 시 아직 화면 페이징에 안 올라온 과거 기록(200건 초과분 포함)도 찾아 메모리에 적재
  async function searchExtra(query, cols = ['meetings', 'jobs', 'team']) {
    const q = String(query ?? '').trim().toLowerCase();
    if (!q) return [];
    const found = [];
    if (adapter == 'local') {
      const storeObj = readLocalStore();
      for (const col of cols) {
        const bag = storeObj[col] ?? {};
        for (const [id, d] of Object.entries(bag)) {
          if (rows[col].has(id)) continue;
          if (JSON.stringify(d).toLowerCase().includes(q)) {
            rows[col].set(id, deepClone(d));
            found.push({ col, id, data: rows[col].get(id) });
          }
        }
      }
      if (found.length) for (const col of new Set(found.map(x => x.col))) tell(col);
      return found;
    }
    if (adapter == 'api' && S.user) {
      const targetCols = cols.filter(c => CAPPED.includes(c) && moreState[c]?.has);
      if (!targetCols.length) return [];
      try {
        const qs = new URLSearchParams({ action: 'search', q, cols: targetCols.join(',') });
        const r = await apiRequest(`./api/docs?${qs.toString()}`);
        if (r.status === 401) {
          handleUnauthorized('세션이 만료되었어요. 비밀번호를 다시 입력해 주세요.');
          return [];
        }
        if (r.ok && Array.isArray(r.json?.items)) {
          for (const item of r.json.items) {
            if (rows[item.col] && !rows[item.col].has(item.id)) {
              rows[item.col].set(item.id, item.data);
              found.push({ col: item.col, id: item.id, data: item.data });
            }
          }
          if (found.length) for (const col of new Set(found.map(x => x.col))) tell(col);
        }
      } catch {}
    }
    return found;
  }

  // ---- 시작 시 어댑터 자동 초기화
  (async () => {
    try {
      if (window.claude?.use) {
        const [db, user] = await Promise.all([window.claude.use('db'), window.claude.use('user')]);
        const id = await user?.id();
        if (db && id) {
          adapter = 'claude'; S.mode = 'claude';
          const base = 'data/users/' + id;
          where.home = db.collection(base);
          for (const n of LISTS) where[n] = db.collection(`${base}/lists/${n}`);
          listenClaude('home', where.home);
          for (const n of LISTS) listenClaude(n, CAPPED.includes(n) ? where[n].orderBy('at', 'desc').limit(PAGE_SIZE) : where[n]);
          return;
        }
      }
      if (location.protocol === 'file:') {
        startLocal();
        return;
      }
      const r = await apiRequest('./api/auth');
      if (r.ok && r.json && r.json.mode === 'api' && r.json.configured) {
        adapter = 'api';
        S.mode = 'api';
        S.authConfigured = r.json.authConfigured !== false;
        if (r.json.authenticated) {
          S.user = { authenticated: true };
          S.authError = '';
          await loadApiInit(false);
        } else {
          S.user = null;
          S.authError = r.json.error || '';
          clearMemory();
          status('auth');
        }
        return;
      }
      startLocal();
    } catch {
      startLocal();
    }
  })();

  addEventListener('beforeunload', e => { if (jobs.size || filling) e.preventDefault(); });

  // ---- backup.js 전체 내보내기 / 복원 (3개 어댑터 모두 200건 제한 없이 전체 호환)
  async function everything() {
    if (jobs.size) throw 'saving';
    if (sure.size != ALL_COLS.length) throw 'loading';
    if (adapter == 'local') return deepClone(readLocalStore());
    if (adapter == 'api' && S.user) {
      const r = await apiRequest('./api/docs?action=all');
      if (r.status === 401) {
        handleUnauthorized('세션이 만료되었어요. 비밀번호를 다시 입력해 주세요.');
        throw { code: 'unauthenticated' };
      }
      if (!r.ok || !r.json?.docs) throw { code: 'unavailable' };
      const out = Object.fromEntries(ALL_COLS.map(n => [n, {}]));
      for (const n of ALL_COLS) {
        if (r.json.docs[n] && typeof r.json.docs[n] == 'object') out[n] = r.json.docs[n];
      }
      return out;
    }
    const out = {};
    for (const [name, map] of Object.entries(rows)) {
      const all = new Map(map);
      if (CAPPED.includes(name) && (moreState[name]?.has || map.size >= PAGE_SIZE)) {
        for (let last = Infinity; ;) {
          const old = [...all.values()].reduce((a, d) => Math.min(a, d.at ?? a), Infinity);
          const snap = await where[name].where('at', '<=', old).orderBy('at', 'desc').limit(200).get();
          const before = all.size;
          for (const d of snap.docs) if (!all.has(d.id)) all.set(d.id, d.data());
          if (all.size == before || old == last) break;
          last = old;
        }
      }
      out[name] = Object.fromEntries(all);
    }
    return out;
  }

  function chunkBatch(list, maxItems = 50, maxBytes = 1200000) {
    const chunks = [];
    let cur = [];
    let curBytes = 0;
    for (const x of list) {
      const est = JSON.stringify({ col: x.name, id: x.id, data: x.data }).length + 4;
      if (cur.length && (cur.length >= maxItems || curBytes + est > maxBytes)) {
        chunks.push(cur);
        cur = [];
        curBytes = 0;
      }
      cur.push(x);
      curBytes += est;
    }
    if (cur.length) chunks.push(cur);
    return chunks;
  }

  async function sendBatch(items) {
    const r = await apiRequest('./api/docs', {
      method: 'POST',
      body: { action: 'batch', items }
    });
    if (r.status === 401) {
      handleUnauthorized('세션이 만료되었어요. 비밀번호를 다시 입력해 주세요.');
      throw { code: 'unauthenticated' };
    }
    if (!r.ok) {
      throw { code: r.status === 429 ? 'rate_limited' : r.status >= 500 ? 'unavailable' : 'aborted' };
    }
    if (r.json?.sync) {
      syncState = {
        maxUpdated: String(r.json.sync.maxUpdated || ''),
        total: Number.isFinite(Number(r.json.sync.total)) ? Number(r.json.sync.total) : syncState.total
      };
    }
  }

  async function putAll(list, step) { // all of it, or back to how it was
    if (filling || jobs.size) throw { back: true };
    filling = true;
    const done = [];
    const slow = async f => {
      for (let i = 0; ; i++) {
        try { return await f(); }
        catch (e) {
          if (i > 2 || !['unavailable', 'rate_limited', 'aborted'].includes(e?.code)) throw e;
          await new Promise(r => setTimeout(r, 500 * 3 ** i));
        }
      }
    };
    try {
      if (adapter == 'api') {
        const chunks = chunkBatch(list);
        for (const chunk of chunks) {
          await slow(() => sendBatch(chunk.map(x => ({ col: x.name, id: x.id, data: x.data }))));
          for (const x of chunk) {
            done.push(x);
            rows[x.name].set(x.id, deepClone(x.data));
          }
          step?.(done.length, list.length);
        }
        await loadApiInit(true);
      } else {
        for (const x of list) {
          done.push(x);
          await slow(() => persistDoc(x.name, x.id, x.data));
          rows[x.name].set(x.id, deepClone(x.data));
          step?.(done.length, list.length);
        }
        if (adapter == 'local') for (const n of ALL_COLS) hydrateLocal(n);
        for (const n of new Set(list.map(x => x.name))) tell(n);
      }
    } catch (e) {
      let back = true;
      if (adapter == 'api') {
        const revChunks = chunkBatch(done.slice().reverse().map(x => ({ name: x.name, id: x.id, data: x.old ?? null })));
        for (const chunk of revChunks) {
          try {
            await slow(() => sendBatch(chunk.map(x => ({ col: x.name, id: x.id, data: x.data }))));
            for (const x of chunk) {
              if (x.data) rows[x.name].set(x.id, deepClone(x.data)); else rows[x.name].delete(x.id);
            }
          } catch { back = false; }
        }
        await loadApiInit(true);
      } else {
        for (const x of done.reverse()) {
          try {
            await slow(() => persistDoc(x.name, x.id, x.old ?? null));
            if (x.old) rows[x.name].set(x.id, deepClone(x.old)); else rows[x.name].delete(x.id);
          } catch { back = false; }
        }
        if (adapter == 'local') for (const n of ALL_COLS) hydrateLocal(n);
        for (const n of new Set(done.map(x => x.name))) tell(n);
      }
      throw { back, code: e?.code };
    } finally {
      filling = false;
    }
  }

  return {
    S, PAGE_SIZE, CAPPED,
    on: f => ears.push(f),
    can: name => sure.has(name),
    get: (name, id) => rows[name].get(id),
    all: name => [...rows[name]].map(([id, d]) => ({ id, ...d })).sort((a, b) => (a.at ?? 0) - (b.at ?? 0)),
    add(name, data) { const id = Date.now().toString(36) + Math.random().toString(36).slice(2, 7); return write(name, id, { at: Date.now(), ...data }) && id; },
    everything, putAll,
    set: write,
    edit: (name, id, part) => { const old = rows[name].get(id); return !!old && write(name, id, { ...old, ...part }); },
    del: (name, id) => write(name, id, null),
    hasMore: name => !!moreState[name]?.has,
    loadingMore: name => !!moreState[name]?.busy,
    loadMore, searchExtra,
    signIn, signOut, refresh,
    retry() { for (const j of jobs.values()) if (j.failed) { j.failed = false; push(j); } }
  };
})();
