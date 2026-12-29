// Everything 찌닝 writes is kept in the artifact's database, in the part only 찌닝's own account can open.
// One document per item. Nothing is written before the database has answered, so an unread document is never replaced.
window.store = (() => {
  const LISTS = ['todo', 'goal', 'books', 'study', 'meetings', 'jobs', 'skills', 'team', 'plan'], ears = [], where = {};
  const rows = Object.fromEntries(['home', ...LISTS].map(n => [n, new Map()])), sure = new Set(), jobs = new Map();
  const S = { status: 'loading', saving: 'idle' };
  const tell = name => ears.forEach(f => f(name));
  const status = s => { if (S.status != s) { S.status = s; tell('status'); } };

  async function push(job) { // one write at a time for each document; a newer value waits its turn
    if (job.busy) return; job.busy = true; S.saving = 'busy'; tell('saving');
    while (job.next) {
      const { data } = job.next, ref = where[job.name].doc(job.id); job.now = job.next; job.next = null;
      try { await (data ? ref.set(data) : ref.delete()); job.now = null; }
      catch (e) { job.next ??= job.now; job.now = null; job.busy = false; job.failed = true; S.saving = 'failed'; tell('saving'); return; }
    }
    jobs.delete(job.key); if (![...jobs.values()].some(j => j.failed)) S.saving = jobs.size ? 'busy' : 'saved'; tell('saving');
  }
  const write = (name, id, data) => {
    if (!sure.has(name)) return false;
    if (data) rows[name].set(id, data); else rows[name].delete(id);
    const key = name + '/' + id, job = jobs.get(key) ?? { key, name, id }; jobs.set(key, job); job.next = { data }; job.failed = false; tell(name); push(job); return true;
  };

  function listen(name, query) {
    const late = setTimeout(() => status('slow'), 10000);
    query.onSnapshot(snap => {
      const seen = new Map(snap.docs.map(d => [d.id, d.data()]));
      for (const job of jobs.values()) if (job.name == name) { const w = job.next ?? job.now; if (!w) continue; if (w.data) seen.set(job.id, w.data); else seen.delete(job.id); }
      rows[name] = seen;
      if (!snap.metadata.fromCache) { clearTimeout(late); sure.add(name); if (sure.size == LISTS.length + 1) status('ready'); }
      tell(name);
    }, () => { clearTimeout(late); sure.delete(name); status('off'); });
  }
  (async () => {
    try {
      const [db, user] = await Promise.all([window.claude?.use?.('db'), window.claude?.use?.('user')]), id = await user?.id(); if (!db || !id) return status('off');
      const base = 'data/users/' + id; where.home = db.collection(base); for (const n of LISTS) where[n] = db.collection(`${base}/lists/${n}`);
      listen('home', where.home); for (const n of LISTS) listen(n, ['meetings', 'jobs', 'team'].includes(n) ? where[n].orderBy('at', 'desc').limit(200) : where[n]);
    } catch { status('off'); }
  })();
  addEventListener('beforeunload', e => { if (jobs.size) e.preventDefault(); });

  return {
    S, on: f => ears.push(f), can: name => sure.has(name), get: (name, id) => rows[name].get(id),
    all: name => [...rows[name]].map(([id, d]) => ({ id, ...d })).sort((a, b) => (a.at ?? 0) - (b.at ?? 0)),
    add(name, data) { const id = Date.now().toString(36) + Math.random().toString(36).slice(2, 7); return write(name, id, { at: Date.now(), ...data }) && id; },
    set: write, edit: (name, id, part) => { const old = rows[name].get(id); return !!old && write(name, id, { ...old, ...part }); }, del: (name, id) => write(name, id, null),
    retry() { for (const j of jobs.values()) if (j.failed) { j.failed = false; push(j); } }
  };
})();
