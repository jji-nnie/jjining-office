// 전체 백업 : everything 찌닝 has written, and what is kept only on this device (shield.js), in one .json file.
// The file is made and read right here in the browser. It is never given to an AI, to Notion or to the relay server, and what it holds from this device goes back to this device only.
window.backup = (() => {
  const KIND = 'jjining-office-backup', V = 1, NAMES = { todo: '할 일', plan: '일정', memos: '메모', books: '독서', study: '공부 시간', goal: '목표 나무', leaves: '복무·연가 이력', lang: '언어 루틴', phrases: '한 줄 표현장', runs: '러닝 기록', projects: '내 프로젝트 카드', meetings: '회의록', jobs: '맡긴 일', team: '함께 만들기', skills: '내 스킬', games: '고친 경기', home: '인사(제미나이·챗GPT·클로드 충전금·사용량), 업무보고 서식, 연가·학습·초과근무, AI챔피언·바레·러닝 목표 등' };
  const MARK = 'office-restore', is = v => typeof v == 'object' && v !== null && !Array.isArray(v), ID = /^(?!\.{1,2}$|__proto__$)[\w\-.~:@+]{1,200}$/;
  // what each kind of entry must have before the screens can draw it. s : words, n : a number, a : a list, o : an object
  const SHAPE = { todo: { text: 's' }, plan: { text: 's', from: 's' }, memos: { text: 's' }, books: { title: 's', read: 'n', total: 'n' }, study: { min: 'n' }, goal: { text: 's' }, leaves: { date: 's', type: 's', totalHours: 'n' }, lang: {}, phrases: { lang: 's', expr: 's' }, runs: { date: 's', km: 'n' }, projects: { title: 's' }, meetings: { topic: 's', turns: 'a' }, jobs: { text: 's', log: 'a' }, team: { text: 's', log: 'a' }, skills: { name: 's' }, games: {} };
  const HOME = { bill: { charges: 'a', checks: 'a' }, care: {}, report: { rows: 'a' }, 'ai-champ': { steps: 'o' }, barre: { mode: 's', candidates: 'a', reg: 'o' }, 'run-goal': { monthlyKm: 'n' }, overtime: { goalHours: 'n', flex: 'o', logs: 'o' } }, fits = (d, shape) => is(d) && Object.entries(shape ?? {}).every(([k, t]) => t == 's' ? typeof d[k] == 'string' : t == 'n' ? Number.isFinite(d[k]) : t == 'o' ? is(d[k]) : d[k] === undefined && shape == HOME.bill || Array.isArray(d[k]));
  const same = (a, b) => { const flat = v => Array.isArray(v) ? v.map(flat) : is(v) ? Object.keys(v).filter(k => k != 'loaded').sort().map(k => [k, flat(v[k])]) : v; return JSON.stringify(flat(a)) == JSON.stringify(flat(b)); };

  async function make(opts = {}) {
    const { home, ...lists } = await window.store.everything(), d = new Date(), two = n => String(n).padStart(2, '0');
    const excludeMine = !!opts?.excludeMine;
    const file = { kind: KIND, v: V, at: d.getTime(), home, lists, device: excludeMine ? {} : { mine: window.shield.get() } };
    return { filename: `찌닝오피스-백업-${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}-${two(d.getHours())}${two(d.getMinutes())}.json`, data: new Blob([JSON.stringify(file)], { type: 'application/json' }) };
  }
  function read(text) { // the whole file is looked at before anything is touched. Throws a sentence for the screen
    let f; try { f = JSON.parse(text.replace(/^\ufeff/, '')); } catch { throw '파일이 끊겼거나 백업 파일이 아니에요.'; }
    if (!is(f) || f.kind != KIND) throw '찌닝 오피스의 백업 파일이 아니에요.'; if (!(f.v >= 1)) throw '백업 파일의 형식을 알 수 없어요.'; if (f.v > V) throw '더 새로운 오피스에서 만든 파일이에요. 오피스를 새로 열고 다시 해 주세요.';
    if (!is(f.home) || !is(f.lists)) throw '백업 파일에 빠진 부분이 있어요.'; const rows = [];
    for (const [name, docs, shapes] of [['home', f.home, null], ...Object.entries(f.lists).map(([n, d]) => [n, d, SHAPE[n]])]) { // a list that is not in an older file is simply left as it is
      if (name != 'home' && !Object.hasOwn(SHAPE, name) || !is(docs)) throw '백업 파일에 알 수 없는 부분이 있어요.';
      for (const [id, d] of Object.entries(docs)) { if (!ID.test(id) || !fits(d, shapes ?? HOME[id])) throw `백업 파일의 ${name == 'home' ? '설정' : NAMES[name]} 부분이 망가졌어요.`; rows.push([name, id, d]); }
    }
    const m = f.device?.mine; if (m !== undefined && !(is(m) && typeof m.words == 'string' && Array.isArray(m.people) && m.people.every(is))) throw '백업 파일의 이름과 전화번호 부분이 망가졌어요.';
    return { at: Number.isFinite(f.at) ? f.at : 0, rows, mine: m && (m.people.length || m.words) ? { people: m.people, words: m.words } : null };
  }
  async function plan(file) { // what would change. Nothing is ever taken away : what is only in the office stays
    const now = await window.store.everything(), sum = {}, todo = [];
    for (const [name, id, data] of file.rows) { const old = Object.hasOwn(now[name], id) ? now[name][id] : null, s = sum[name] ??= { add: 0, change: 0, same: 0 }, k = !old ? 'add' : same(old, data) ? 'same' : 'change'; s[k]++; if (k != 'same') todo.push({ name, id, old, data: name == 'meetings' ? { ...data, loaded: true } : data }); } // a meeting that came from a file is not written to Notion by itself (catchUp in meeting.js)
    const only = Object.entries(now).reduce((n, [name, docs]) => n + Object.keys(docs).filter(id => !file.rows.some(r => r[0] == name && r[1] == id)).length, 0);
    return { at: file.at, sum, todo, only, mine: file.mine && !same(file.mine, window.shield.get()) ? file.mine : null };
  }
  async function put(p, step) {
    const flag = v => { try { v ? localStorage.setItem(MARK, '1') : localStorage.removeItem(MARK); } catch { /* only the reminder is lost */ } };
    flag(true); try { await window.store.putAll(p.todo, step); } catch (e) { if (e?.back) flag(false); throw e; } flag(false); return !p.mine || window.shield.set(p.mine); // this device's part last, and only here
  }
  return { NAMES, make, read, plan, put, broken: () => { try { return !!localStorage.getItem(MARK); } catch { return false; } } };
})();
