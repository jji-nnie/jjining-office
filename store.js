// Local browser storage fallback for GitHub Pages / standalone hosting.
// Keeps the original window.store interface (S, on, can, get, all, add, set, edit, del, retry)
// plus exportJSON() and importJSON() for manual backup.
window.store = (() => {
  const LISTS = ['todo', 'goal', 'books', 'study', 'meetings', 'jobs', 'skills', 'team', 'plan'];
  const NAMES = ['home', ...LISTS];
  const PREFIX = 'jjining_office_store_v1:';
  const ears = [];
  const rows = Object.fromEntries(NAMES.map(n => [n, new Map()]));
  const sure = new Set();
  const jobs = new Map();
  const memory = new Map();
  const S = { status: 'loading', saving: 'idle' };

  const tell = name => ears.forEach(f => f(name));
  const setStatus = s => {
    if (S.status !== s) {
      S.status = s;
      tell('status');
    }
  };

  function canUseLocalStorage() {
    try {
      const k = PREFIX + '__test__';
      window.localStorage.setItem(k, '1');
      window.localStorage.removeItem(k);
      return true;
    } catch {
      return false;
    }
  }

  const hasLS = canUseLocalStorage();

  function readRaw(key) {
    const full = PREFIX + key;
    if (hasLS) return window.localStorage.getItem(full);
    return memory.has(full) ? memory.get(full) : null;
  }

  function writeRaw(key, val) {
    const full = PREFIX + key;
    if (hasLS) window.localStorage.setItem(full, val);
    else memory.set(full, val);
  }

  function removeRaw(key) {
    const full = PREFIX + key;
    if (hasLS) window.localStorage.removeItem(full);
    else memory.delete(full);
  }

  function loadCollection(name) {
    const map = new Map();
    try {
      const raw = readRaw('col:' + name);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') {
          for (const [id, val] of Object.entries(parsed)) {
            if (val && typeof val === 'object') map.set(id, val);
          }
        }
      }
    } catch {
      // Ignore corrupt entry and start fresh for this collection
    }
    rows[name] = map;
    sure.add(name);
  }

  function saveCollection(name) {
    const obj = Object.fromEntries(rows[name].entries());
    writeRaw('col:' + name, JSON.stringify(obj));
  }

  function flushJob(job) {
    if (job.busy) return;
    job.busy = true;
    S.saving = 'busy';
    tell('saving');

    try {
      while (job.next) {
        const { data } = job.next;
        job.now = job.next;
        job.next = null;

        if (data) rows[job.name].set(job.id, data);
        else rows[job.name].delete(job.id);

        saveCollection(job.name);
        job.now = null;
      }
      jobs.delete(job.key);
      job.failed = false;
      S.saving = [...jobs.values()].some(j => j.failed)
        ? 'failed'
        : (jobs.size ? 'busy' : 'saved');
      tell('saving');
    } catch {
      job.next ??= job.now;
      job.now = null;
      job.busy = false;
      job.failed = true;
      S.saving = 'failed';
      tell('saving');
    }
  }

  const write = (name, id, data) => {
    if (!sure.has(name)) return false;
    if (data) rows[name].set(id, data);
    else rows[name].delete(id);

    const key = name + '/' + id;
    const job = jobs.get(key) ?? { key, name, id, busy: false, failed: false, now: null, next: null };
    jobs.set(key, job);
    job.next = { data };
    job.failed = false;
    tell(name);
    flushJob(job);
    return true;
  };

  for (const name of NAMES) loadCollection(name);
  setStatus('ready');

  window.addEventListener('beforeunload', e => {
    if (jobs.size) e.preventDefault();
  });

  return {
    S,
    on: f => ears.push(f),
    can: name => sure.has(name),
    get: (name, id) => rows[name]?.get(id),
    all: name => [...(rows[name] ?? [])]
      .map(([id, d]) => ({ id, ...d }))
      .sort((a, b) => (a.at ?? 0) - (b.at ?? 0)),
    add(name, data) {
      const id = Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
      return write(name, id, { at: Date.now(), ...data }) && id;
    },
    set: write,
    edit: (name, id, part) => {
      const old = rows[name]?.get(id);
      return !!old && write(name, id, { ...old, ...part });
    },
    del: (name, id) => write(name, id, null),
    retry() {
      for (const j of jobs.values()) {
        if (j.failed) {
          j.failed = false;
          j.busy = false;
          flushJob(j);
        }
      }
    },
    exportJSON() {
      const dump = {};
      for (const name of NAMES) dump[name] = Object.fromEntries(rows[name].entries());
      return JSON.stringify(dump, null, 2);
    },
    importJSON(text) {
      const parsed = typeof text === 'string' ? JSON.parse(text) : text;
      if (!parsed || typeof parsed !== 'object') return false;
      for (const name of NAMES) {
        if (!parsed[name] || typeof parsed[name] !== 'object') continue;
        const map = new Map();
        for (const [id, val] of Object.entries(parsed[name])) {
          if (val && typeof val === 'object') map.set(id, val);
        }
        rows[name] = map;
        saveCollection(name);
        tell(name);
      }
      S.saving = 'saved';
      tell('saving');
      return true;
    },
    clearAll() {
      for (const name of NAMES) {
        rows[name] = new Map();
        removeRaw('col:' + name);
        tell(name);
      }
    }
  };
})();
