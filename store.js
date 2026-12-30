// 찌닝 오피스 저장소 어댑터 : claude.ai DB / Supabase (Auth + RLS + Realtime) / 로컬 브라우저(localStorage) 자동 전환
// One document per item. Nothing is written before the database has answered, so an unread document is never replaced.
window.store = (() => {
  const CAPPED = ['meetings', 'jobs', 'team'];
  const PAGE_SIZE = 50; // 기본 최신순 50건 표시, 200건 고정 제한 해제([이전 기록 더보기]로 과거 기록 계속 로드)
  const LISTS = ['todo', 'goal', 'books', 'study', 'meetings', 'jobs', 'skills', 'team', 'plan', 'memos', 'games', 'lang', 'phrases', 'runs', 'projects', 'leaves'];
  const ALL_COLS = ['home', ...LISTS];
  const LOCAL_KEY = 'jjining-office-local-v1';
  const SUPABASE_CDN = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/dist/umd/supabase.min.js';

  const ears = [];
  const rows = Object.fromEntries(ALL_COLS.map(n => [n, new Map()]));
  const older = Object.fromEntries(CAPPED.map(n => [n, new Map()])); // claude 모드에서 loadMore로 불러온 과거 기록
  const moreState = Object.fromEntries(CAPPED.map(n => [n, { has: false, busy: false, cursor: Infinity, limit: PAGE_SIZE }]));
  const sure = new Set();
  const jobs = new Map();
  const S = { status: 'loading', saving: 'idle', mode: 'loading', user: null, authError: '' };

  let adapter = null; // 'claude' | 'supabase' | 'local'
  let where = {}; // claude.ai collection refs
  let sb = null; // supabase client
  let sbChannel = null;
  let localCache = null; // local mode full store { home: {}, ... }
  let filling = false;

  const tell = name => ears.forEach(f => { try { f(name); } catch {} });
  const status = s => { if (S.status != s) { S.status = s; tell('status'); } };
  const deepClone = v => v == null ? v : JSON.parse(JSON.stringify(v));

  function clearMemory() {
    for (const n of ALL_COLS) rows[n] = new Map();
    for (const n of CAPPED) {
      older[n] = new Map();
      moreState[n] = { has: false, busy: false, cursor: Infinity, limit: PAGE_SIZE };
    }
    sure.clear();
  }

  // ---- LocalStorage 어댑터 (Supabase 미연결 시 로컬 테스트 및 오프라인 안전 폴백)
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
    sure.add(col);
  }
  function startLocal() {
    adapter = 'local';
    S.mode = 'local';
    S.user = null;
    clearMemory();
    for (const n of ALL_COLS) hydrateLocal(n);
    status('ready');
    for (const n of ALL_COLS) tell(n);
  }

  // ---- 공통 쓰기 큐 (어댑터별 실제 저장 함수 호출)
  async function persistDoc(col, id, data) {
    if (adapter == 'claude') {
      const ref = where[col].doc(id);
      return data ? ref.set(data) : ref.delete();
    }
    if (adapter == 'supabase') {
      const uid = S.user?.id;
      if (!uid || !sb) throw { code: 'unauthenticated' };
      if (data) {
        const at = Number.isFinite(data.at) ? Math.round(data.at) : Date.now();
        const search_text = JSON.stringify(data).slice(0, 12000);
        const { error } = await sb.from('office_docs').upsert({
          user_id: uid, col, doc_id: id, at, data, search_text, updated_at: new Date().toISOString()
        }, { onConflict: 'user_id,col,doc_id' });
        if (error) throw error;
      } else {
        const { error } = await sb.from('office_docs').delete()
          .eq('user_id', uid).eq('col', col).eq('doc_id', id);
        if (error) throw error;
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
      catch (e) { job.next ??= job.now; job.now = null; job.busy = false; job.failed = true; S.saving = 'failed'; tell('saving'); return; }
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

  // ---- Adapter 2: Supabase (Auth + RLS + Realtime)
  async function loadConfig() {
    const cfg = window.__OFFICE_CONFIG__;
    if (cfg && typeof cfg == 'object') return cfg;
    try {
      const res = await fetch('./api/config', { cache: 'no-store' });
      if (res.ok && (res.headers.get('content-type') || '').includes('json')) {
        const j = await res.json();
        window.__OFFICE_CONFIG__ = j;
        return j;
      }
    } catch {}
    return {};
  }

  function loadSupabaseSdk() {
    if (window.supabase?.createClient) return Promise.resolve(window.supabase);
    return new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = SUPABASE_CDN;
      s.async = true;
      s.onload = () => window.supabase?.createClient ? resolve(window.supabase) : reject(new Error('supabase_sdk_missing'));
      s.onerror = () => reject(new Error('supabase_sdk_load_failed'));
      document.head.appendChild(s);
    });
  }

  async function fetchSupabaseCollection(col, uid) {
    if (!CAPPED.includes(col)) {
      const allDocs = new Map();
      const CHUNK = 1000;
      for (let from = 0; ; from += CHUNK) {
        const { data, error } = await sb.from('office_docs')
          .select('doc_id, data')
          .eq('user_id', uid)
          .eq('col', col)
          .range(from, from + CHUNK - 1);
        if (error) throw error;
        for (const r of (data ?? [])) allDocs.set(r.doc_id, r.data);
        if (!data || data.length < CHUNK) break;
      }
      rows[col] = allDocs;
      sure.add(col);
      return;
    }
    const { data, error } = await sb.from('office_docs')
      .select('doc_id, at, data')
      .eq('user_id', uid)
      .eq('col', col)
      .order('at', { ascending: false })
      .limit(PAGE_SIZE + 1);
    if (error) throw error;
    const list = data ?? [];
    const hasMore = list.length > PAGE_SIZE;
    const page = hasMore ? list.slice(0, PAGE_SIZE) : list;
    const map = new Map();
    for (const r of page) map.set(r.doc_id, r.data);
    rows[col] = map;
    moreState[col] = {
      has: hasMore,
      busy: false,
      cursor: page.length ? Math.min(...page.map(r => Number.isFinite(r.at) ? r.at : (r.data?.at ?? Infinity))) : Infinity,
      limit: PAGE_SIZE
    };
    sure.add(col);
  }

  function applyPendingOverlay(col) {
    for (const job of jobs.values()) if (job.name == col) {
      const w = job.next ?? job.now;
      if (!w) continue;
      if (w.data) rows[col].set(job.id, w.data); else rows[col].delete(job.id);
    }
  }

  function stopSupabaseRealtime() {
    if (sbChannel && sb) {
      try { sb.removeChannel(sbChannel); } catch {}
    }
    sbChannel = null;
  }

  function startSupabaseRealtime(uid) {
    stopSupabaseRealtime();
    if (!sb) return;
    sbChannel = sb.channel('office-sync-' + uid)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'office_docs', filter: `user_id=eq.${uid}` }, payload => {
        const rec = payload.eventType == 'DELETE' ? payload.old : payload.new;
        const col = rec?.col, id = rec?.doc_id;
        if (!col || !id || !rows[col]) return;
        if (jobs.has(col + '/' + id)) return; // 로컬에서 방금 쓴 작업이 진행 중이면 충돌 방지
        if (payload.eventType == 'DELETE') rows[col].delete(id);
        else if (rec.data) rows[col].set(id, rec.data);
        tell(col);
      })
      .subscribe();
  }

  async function syncSupabaseAll(uid) {
    const late = setTimeout(() => { if (S.status == 'loading') status('slow'); }, 10000);
    try {
      await Promise.all(ALL_COLS.map(async col => {
        await fetchSupabaseCollection(col, uid);
        applyPendingOverlay(col);
        tell(col);
      }));
      clearTimeout(late);
      status('ready');
      startSupabaseRealtime(uid);
    } catch (e) {
      clearTimeout(late);
      S.authError = e?.message || '데이터를 불러오지 못했어요.';
      status('slow');
    }
  }

  async function initSupabase(url, anonKey) {
    adapter = 'supabase';
    S.mode = 'supabase';
    const sdk = await loadSupabaseSdk();
    sb = sdk.createClient(url, anonKey, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
    });
    const onSession = async session => {
      const user = session?.user;
      if (!user) {
        stopSupabaseRealtime();
        S.user = null;
        clearMemory();
        status('auth');
        return;
      }
      const sameUser = S.user?.id === user.id && sure.size === ALL_COLS.length;
      S.user = { id: user.id, email: user.email || '', name: user.user_metadata?.full_name || user.email || '' };
      S.authError = '';
      if (!sameUser) {
        clearMemory();
        status('loading');
        await syncSupabaseAll(user.id);
      } else {
        tell('status');
      }
    };
    const { data: { session } } = await sb.auth.getSession();
    await onSession(session);
    sb.auth.onAuthStateChange((_ev, nextSession) => { onSession(nextSession); });
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden && adapter == 'supabase' && S.user?.id && !jobs.size && !filling) syncSupabaseAll(S.user.id);
    });
    window.addEventListener('online', () => {
      if (adapter == 'supabase' && S.user?.id && !jobs.size && !filling) syncSupabaseAll(S.user.id);
    });
  }

  async function signInGoogle() {
    if (adapter != 'supabase' || !sb) return false;
    S.authError = '';
    const { error } = await sb.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: window.location.origin + window.location.pathname }
    });
    if (error) { S.authError = error.message; tell('status'); return false; }
    return true;
  }

  async function signOut() {
    if (adapter != 'supabase' || !sb) return false;
    stopSupabaseRealtime();
    await sb.auth.signOut();
    S.user = null;
    clearMemory();
    status('auth');
    return true;
  }

  async function refresh() {
    if (adapter == 'supabase' && S.user?.id) return syncSupabaseAll(S.user.id);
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
      } else if (adapter == 'supabase' && sb && S.user?.id) {
        const curMin = Number.isFinite(st.cursor) ? st.cursor : [...rows[name].values()].reduce((a, d) => Math.min(a, d?.at ?? a), Infinity);
        const { data, error } = await sb.from('office_docs')
          .select('doc_id, at, data')
          .eq('user_id', S.user.id)
          .eq('col', name)
          .lte('at', curMin)
          .order('at', { ascending: false })
          .limit(PAGE_SIZE + 20);
        if (error) throw error;
        const unseen = (data ?? []).filter(r => !rows[name].has(r.doc_id));
        const take = unseen.slice(0, PAGE_SIZE);
        for (const r of take) rows[name].set(r.doc_id, r.data);
        added = take.length;
        const nextMin = take.length ? Math.min(...take.map(r => Number.isFinite(r.at) ? r.at : (r.data?.at ?? Infinity))) : curMin;
        st.cursor = nextMin;
        st.has = unseen.length > PAGE_SIZE || ((data?.length ?? 0) >= PAGE_SIZE + 20 && nextMin < curMin);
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
    if (adapter == 'supabase' && sb && S.user?.id) {
      const targetCols = cols.filter(c => CAPPED.includes(c) && moreState[c]?.has);
      if (!targetCols.length) return [];
      try {
        const { data, error } = await sb.from('office_docs')
          .select('col, doc_id, data')
          .eq('user_id', S.user.id)
          .in('col', targetCols)
          .ilike('search_text', `%${q.replace(/[%_]/g, '')}%`)
          .limit(50);
        if (!error && Array.isArray(data)) {
          for (const r of data) {
            if (!rows[r.col]?.has(r.doc_id)) {
              rows[r.col].set(r.doc_id, r.data);
              found.push({ col: r.col, id: r.doc_id, data: r.data });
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
      const cfg = await loadConfig();
      const sbUrl = String(cfg?.SUPABASE_URL || cfg?.supabaseUrl || '').trim();
      const sbKey = String(cfg?.SUPABASE_ANON_KEY || cfg?.supabaseAnonKey || '').trim();
      if (sbUrl && sbKey && !/YOUR_PROJECT_ID|YOUR_SUPABASE/i.test(sbUrl + sbKey)) {
        try {
          await initSupabase(sbUrl, sbKey);
          return;
        } catch (e) {
          S.authError = 'Supabase 연결에 실패해 로컬 모드로 열었어요.';
        }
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
    const out = {};
    if (adapter == 'supabase' && sb && S.user?.id) {
      for (const n of ALL_COLS) out[n] = {};
      const CHUNK = 1000;
      for (let from = 0; ; from += CHUNK) {
        const { data, error } = await sb.from('office_docs')
          .select('col, doc_id, data')
          .eq('user_id', S.user.id)
          .range(from, from + CHUNK - 1);
        if (error) throw error;
        for (const r of (data ?? [])) if (out[r.col]) out[r.col][r.doc_id] = r.data;
        if (!data || data.length < CHUNK) break;
      }
      return out;
    }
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
      for (const x of list) {
        done.push(x);
        await slow(() => persistDoc(x.name, x.id, x.data));
        rows[x.name].set(x.id, deepClone(x.data));
        step?.(done.length, list.length);
      }
      if (adapter == 'local') for (const n of ALL_COLS) hydrateLocal(n);
      for (const n of new Set(list.map(x => x.name))) tell(n);
    } catch (e) {
      let back = true;
      for (const x of done.reverse()) {
        try {
          await slow(() => persistDoc(x.name, x.id, x.old ?? null));
          if (x.old) rows[x.name].set(x.id, deepClone(x.old)); else rows[x.name].delete(x.id);
        } catch { back = false; }
      }
      if (adapter == 'local') for (const n of ALL_COLS) hydrateLocal(n);
      for (const n of new Set(done.map(x => x.name))) tell(n);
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
    signInGoogle, signOut, refresh,
    retry() { for (const j of jobs.values()) if (j.failed) { j.failed = false; push(j); } }
  };
})();
