// The four big buttons and the panels that rise from the bottom.
{
  const $ = id => document.getElementById(id), el = (t, p = {}, ...kids) => { const e = Object.assign(document.createElement(t), p); e.append(...kids); return e; };
  const btn = (text, onclick, cls = 'btn') => el('button', { type: 'button', className: cls, textContent: text, onclick });
  if (window.facts) Object.assign(window.facts, { TICKETS: window.facts.TICKETS ?? [], HOLIDAYS: window.facts.HOLIDAYS ?? {}, OPENING: window.facts.OPENING ?? new Date(2027, 2, 20), HOOPS: window.facts.HOOPS ?? [], BALLS: window.facts.BALLS ?? [], KIAGAMES: window.facts.KIAGAMES ?? [], PARKS: window.facts.PARKS ?? {}, correct: window.facts.correct ?? (() => {}), recode: window.facts.recode ?? (() => ''), dday: window.facts.dday ?? (() => '') });
  const { GAMES, SALES, SHOPS, PARKS, KIA, KIAGAMES, TICKETS, HOLIDAYS, OPENING, HOOPS, BALLS, correct, recode, dday, day, clock, opens, left } = window.facts, sheet = $('sheet'), M = window.meeting;
  const small = (...kids) => el('p', { className: 'small' }, ...kids), link = (href, t) => el('a', { href, target: '_blank', rel: 'noopener', textContent: t });
  let live = null, S = Object.assign({ tab: '', topic: '', mine: '', part: '경기 일정', view: '', memo: null }, window.claude?.hot?.data?.S);
  window.claude?.hot?.snapshot?.(() => ({ S: { ...S, tab: sheet.open ? S.tab : '' } }));

  // ---- a short message at the bottom, with one thing to press
  let hush = 0; const toast = $('toast');
  function say(text, label, act) { clearTimeout(hush); (sheet.open ? sheet : document.body).append(toast); toast.replaceChildren(el('span', { textContent: text }), ...(label ? [typeof act == 'string' ? Object.assign(link(act, label), { className: 'btn' }) : btn(label, () => { toast.hidden = true; act(); })] : [])); toast.hidden = false; hush = setTimeout(() => toast.hidden = true, 8000); }
  function remove(name, row, title, undone) { const { id, ...data } = row; store.del(name, id); say(`'${title.slice(0, 14)}${title.length > 14 ? '…' : ''}' 지웠어요`, '되돌리기', () => { store.set(name, id, data); undone?.(); }); }

  store.on(name => { if (name == 'games' && store.can('games')) correct(store.all('games')); }); // before anything is drawn again

  // ---- before anything is sent to an AI or to Notion : SECRET words hard-block; sensitive items show 2-step confirmation + partial masking
  function guard(text, field, send) {
    const found = window.shield.scan(text), secret = window.shield.secret?.(text) ?? [], box = $('guard'); box.ariaLabel = '보내기 전 확인';
    if (secret.length) {
      box.replaceChildren(el('h3', { textContent: '이 글은 보낼 수 없어요' }), el('p', { className: 'small', textContent: '밖에 나가면 안 되는 자료일 수 있어서 AI와 노션에 보내지 않았어요.' }), el('ul', {}, ...secret.map(w => el('li', {}, el('i', { textContent: '비공개 말' }), el('b', { textContent: w })))), el('div', { className: 'row' }, btn('글 고치기', () => { box.hidden = true; field?.focus(); }, 'btn hot')), small('내부 자료가 아니라면 이 말을 빼고 다시 보내 주세요.'));
      (sheet.open ? sheet : document.body).append(box); box.hidden = false; box.querySelector('.hot').focus({ focusVisible: false }); return;
    }
    if (!found.length) return send(text, true); const shut = () => { box.hidden = true; field?.focus(); };
    const sureChk = el('input', { type: 'checkbox' }), rawBtn = btn('그대로 보내기', () => { if (!sureChk.checked) return; box.hidden = true; send(text, true); });
    rawBtn.disabled = true; sureChk.onchange = () => { rawBtn.disabled = !sureChk.checked; };
    const autoBtn = btn('자동 마스킹해서 보내기', () => { box.hidden = true; send(window.shield.mask(text), true); }, 'btn hot');
    box.replaceChildren(el('h3', { textContent: '보내기 전에 봐 주세요' }), el('p', { className: 'small', textContent: 'AI나 노션으로 보내는 글에 민감정보 또는 보안 문구가 있어요.' }),
      el('ul', {}, ...found.slice(0, 12).map(f => el('li', {}, el('i', { textContent: f.kind }), el('b', {}, f.text, ...(f.masked ? [el('small', { textContent: `→ ${f.masked}` })] : []))))),
      ...(found.length > 12 ? [small(`그 밖에 ${found.length - 12}개가 더 있어요.`)] : []),
      el('div', { className: 'row wrap' }, autoBtn, btn('글 고치기', shut)),
      el('label', { className: 'pk', style: 'margin-top:8px' }, sureChk, el('span', { style: 'font-size:13px', textContent: '원문 그대로 전송함을 직접 확인했습니다 (2단계 확인)' })),
      el('div', { className: 'row' }, rawBtn),
      small('모두 찾아내지는 못해요. 등록하지 않은 사람 이름이나 내부 정보는 직접 봐 주세요.'));
    (sheet.open ? sheet : document.body).append(box); box.hidden = false; autoBtn.focus({ focusVisible: false });
  }
  // the settings for it, kept in this browser only
  function mineBox(part) {
    const head = el('summary', { textContent: '보내기 전 확인' }), told = small(), box = el('details', { className: 'mine', open: !!S['mine' + (part ?? '')] }, head); told.role = 'status'; let made = false; box.ontoggle = () => { S['mine' + (part ?? '')] = box.open; if (box.open && !made) fill(); }; return box;
    function fill() {
      made = true; const now = window.shield.get();
      const kept = yes => told.textContent = yes ? '이 기기에 저장했어요.' : '이 기기에는 저장할 수 없어요. 브라우저의 저장 기능이 꺼져 있는지 봐 주세요.';
      const w = el('textarea', { value: now.words, placeholder: '예 : 내부 사업 이름, 과제 이름', ariaLabel: '확인할 말', maxLength: 3000 });
      w.onchange = () => kept(window.shield.set({ words: w.value }));
      box.append(el('label', {}, '밖으로 보내면 안 되는 말 (쉼표나 줄로 나눠 적기)', w), small('전화번호, 주민번호, 사업자번호, 계좌번호, 주소, 이메일은 적지 않아도 찾아요.'), ...(window.shield.SECRET ? [small(`이 말이 있는 글은 아예 보내지 않아요 : ${window.shield.SECRET.join(', ')}`)] : []), small('이 기기의 브라우저에만 저장돼요. AI, 노션, 오피스 저장 공간에는 보내지 않아요. 다른 기기에서는 다시 적어야 하고, 브라우저 기록을 지우면 함께 지워질 수 있어요.'), btn('이 기기에서 모두 지우기', () => { window.shield.clear(); box.querySelectorAll('input,textarea').forEach(x => x.value = ''); told.textContent = '지웠어요.'; }), told);
    }
  }

  // ---- lists : rows stay in place, only what changed is redrawn
  const sync = (box, rows, make) => { const old = new Map([...box.children].map(e => [e.key, e])); rows.forEach((r, i) => { let e = old.get(r.id); if (!e) { e = make(r); e.key = r.id; } else old.delete(r.id); e.fill(r); if (box.children[i] != e) box.insertBefore(e, box.children[i] ?? null); }); for (const e of old.values()) e.remove(); };
  const waitText = name => store.can(name) ? '' : store.S.status == 'auth' ? '비밀번호를 입력해 로그인해 주세요.' : store.S.status == 'off' ? '저장 공간을 열 수 없어요. 새로고침하거나 로그인 상태를 확인해 주세요.' : store.S.status == 'slow' ? '아직 불러오지 못했어요. 인터넷 연결을 확인해 주세요.' : '불러오는 중이에요…';
  const isExternal = () => !window.claude?.use || store.S.mode != 'claude';
  const hasAnyAi = () => ['claude', 'gemini', 'gpt'].some(w => M.S[w] == 'on' || M.S[w] == 'maybe');
  const aiNotice = () => isExternal() && !hasAnyAi() ? '아직 연결된 AI 비서가 없어요. Vercel 환경변수(ANTHROPIC_API_KEY, GEMINI_API_KEY 또는 OPENAI_API_KEY)를 설정하면 클로드·제미나이·챗GPT를 바로 사용할 수 있어요. 기존 기록 열람과 본체 기능(할 일·일정·복무·초과근무·메모·자기개발·백업)은 모두 정상 동작합니다.' : '';
  const moreBtn = col => {
    if (!store.hasMore?.(col)) return [];
    const busy = !!store.loadingMore?.(col);
    const b = btn(busy ? '이전 기록 불러오는 중…' : '이전 기록 더보기', async () => { await store.loadMore(col); live?.draw(); }, 'btn wide');
    b.disabled = busy; b.style.marginTop = '10px';
    return [b];
  };
  const flashItem = id => {
    if (!id) return;
    requestAnimationFrame(() => {
      const target = $('body')?.querySelector(`[data-id="${CSS.escape(id)}"]`);
      if (!target) return;
      target.scrollIntoView({ behavior: 'smooth', block: 'center' });
      target.classList.add('hit');
      setTimeout(() => target.classList.remove('hit'), 2400);
    });
  };
  const lock = (name, form) => { for (const e of form.elements) e.disabled = !store.can(name); };
  const cross = (label, act) => { const x = btn('×', act, 'x'); x.ariaLabel = label; return x; };
  const list = (name, hint, empty, after) => box => {
    const ul = el('ul'), info = el('p', { className: 'empty', role: 'status' }), i = el('input', { type: 'text', id: name + '-new', placeholder: hint, ariaLabel: hint, maxLength: 200, autocomplete: 'off' }), f = el('form', { className: 'row' }, i, el('button', { className: 'btn hot', textContent: '추가' }));
    f.onsubmit = e => { e.preventDefault(); const text = i.value.trim(); if (text && store.add(name, { text, done: false })) i.value = ''; };
    const make = row => {
      const c = el('input', { type: 'checkbox' }), t = el('span'), l = el('label', {}, c, t), x = cross('', () => remove(name, { id: row.id, ...store.get(name, row.id) }, t.textContent)); c.onchange = () => store.edit(name, row.id, { done: c.checked });
      return Object.assign(el('li', { className: 'item' }, l, x), { fill(r) { c.checked = r.done; t.textContent = r.text; l.className = r.done ? 'done' : ''; x.ariaLabel = r.text + ' 지우기'; c.disabled = x.disabled = !store.can(name); } });
    };
    box.append(f, info, ul); return () => { const rows = store.all(name); lock(name, f); sync(ul, rows, make); info.textContent = waitText(name) || (rows.length ? '' : empty); after?.(rows); };
  };

  // ---- to-do : 업무 or 개인, once or repeating. A repeating item remembers the last day it was done and opens again when its next day comes.
  const DOW = '일월화수목금토', shift = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n), monthDay = (y, m, n) => new Date(y, m, Math.min(n, new Date(y, m + 1, 0).getDate()));
  const CYCLE_STEP = { 분기별: 3, 반기별: 6, 매년: 12 };
  const dayFull = d => d.getFullYear() == new Date().getFullYear() ? day(d) : `${d.getFullYear()}.${d.getMonth() + 1}.${d.getDate()}(${DOW[d.getDay()]})`;
  function turnOf(r, now = new Date()) { // the day this turn began, and the day of the next one
    const t = shift(now, 0);
    if (r.repeat == '매일') return [t, shift(t, 1)];
    if (r.repeat == '매주') { const s = shift(t, -((t.getDay() - r.day + 7) % 7)); return [s, shift(s, 7)]; }
    if (CYCLE_STEP[r.repeat]) {
      const step = CYCLE_STEP[r.repeat], dNum = Math.max(1, Math.min(31, +r.day || 1)), mNum = Math.max(1, Math.min(12, +r.month || 1));
      const off = ((mNum - 1) % step + step) % step, curM = t.getFullYear() * 12 + t.getMonth();
      let k = curM - (((curM - off) % step + step) % step);
      let s = monthDay(Math.floor(k / 12), k % 12, dNum);
      if (s > t) { k -= step; s = monthDay(Math.floor(k / 12), k % 12, dNum); }
      const nk = k + step;
      return [s, monthDay(Math.floor(nk / 12), nk % 12, dNum)];
    }
    const s = monthDay(t.getFullYear(), t.getMonth(), r.day || 1), k = s > t ? -1 : 0; return [monthDay(t.getFullYear(), t.getMonth() + k, r.day || 1), monthDay(t.getFullYear(), t.getMonth() + k + 1, r.day || 1)];
  }
  function stateOf(r, now = new Date()) {
    if (!r.repeat) return { done: !!r.done, rest: false, next: '', nextDate: '' };
    const [s, n] = turnOf(r, now), todayStr = date(now), early = date(s) < (r.from ?? ''), done = !early && (r.last ?? '') >= date(s);
    const nextDate = date(n);
    return { done, early, rest: early || done && r.last < todayStr, next: r.repeat != '매일' && (early || done) ? `다음 ${dayFull(n)}` : '', nextDate };
  }
  const when = r => !r.repeat ? '한 번' : r.repeat == '매일' ? '매일' : r.repeat == '매주' ? `매주 ${DOW[r.day]}` : CYCLE_STEP[r.repeat] ? `${r.repeat} ${r.month || 1}월 ${r.day || 1}일` : `매월 ${r.day}일`;
  // a time chosen by tapping : 오전/오후, hour, minute. The hidden field holds 'HH:MM', or '' for no time
  function timer3(id, title, value) {
    const f = el('input', { type: 'hidden', id, value }), row = el('div', { className: 'clock3' }), two = n => String(n).padStart(2, '0');
    const draw = () => {
      const has = !!f.value, [h, m] = has ? f.value.split(':').map(Number) : [9, 0], put = (half, hour, min) => { f.value = two(hour % 12 + (half == 'pm' ? 12 : 0)) + ':' + two(min); draw(); }, half = h < 12 ? 'am' : 'pm', mins = [...new Set([...Array.from({ length: 12 }, (_, i) => i * 5), m])].sort((a, b) => a - b);
      const again = [...row.children].indexOf(document.activeElement); row.replaceChildren(choose([['', '시간 없음'], ['am', '오전'], ['pm', '오후']], has ? half : '', title + ' 오전 오후', x => { if (!x) { f.value = ''; draw(); } else put(x, has ? h : x == 'am' ? 9 : 1, m); }),
        ...(has ? [choose([12, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map(n => [n, n == 12 ? (half == 'am' ? '밤 12시' : '낮 12시') : n + '시']), h % 12 || 12, title + ' 시', x => put(half, +x, m)), choose(mins.map(n => [n, two(n) + '분']), m, title + ' 분', x => put(half, h, +x))] : [])); if (again >= 0) row.children[again]?.focus();
    };
    draw(); const box = el('div', { className: 'pick3' }, el('span', { textContent: title }), row, f); box.field = f; return box;
  }
  const choose = (names, now, label, act) => { const s = el('select', { ariaLabel: label }, ...names.map(([v, t]) => el('option', { value: v, textContent: t }))); s.value = String(now); s.onchange = () => act(s.value); return s; };
  function picker(v, change) { // the row that sets 업무 or 개인 and how often
    const box = el('div', { className: 'pick' }), draw = () => box.replaceChildren(...['업무', '개인'].map(n => { const b = btn(n, () => { v.cat = n; draw(); change(); }, 'chip ' + (n == '업무' ? 'job' : 'own')); b.ariaPressed = String(v.cat == n); return b; }),
      choose([['', '한 번만'], ['매일', '매일'], ['매주', '매주'], ['매월', '매월'], ['분기별', '분기별'], ['반기별', '반기별'], ['매년', '매년']], v.repeat, '반복', x => {
        const now = new Date(); v.repeat = x;
        if (x == '매주') { v.day = now.getDay(); v.month = 0; }
        else if (x == '매월') { v.day = now.getDate(); v.month = 0; }
        else if (CYCLE_STEP[x]) { v.month = v.month || (now.getMonth() + 1); v.day = v.day || now.getDate(); }
        else { v.day = 0; v.month = 0; }
        draw(); change();
      }),
      ...(v.repeat == '매주' ? [choose([1, 2, 3, 4, 5, 6, 0].map(n => [n, DOW[n] + '요일']), v.day, '요일', x => { v.day = +x; change(); })]
        : v.repeat == '매월' ? [choose(Array.from({ length: 31 }, (_, i) => [i + 1, i + 1 + '일']), v.day || 1, '날짜', x => { v.day = +x; change(); })]
        : CYCLE_STEP[v.repeat] ? [
          choose(Array.from({ length: 12 }, (_, i) => [i + 1, i + 1 + '월']), v.month || 1, '기준 월', x => { v.month = +x; change(); }),
          choose(Array.from({ length: 31 }, (_, i) => [i + 1, i + 1 + '일']), v.day || 1, '기준 일', x => { v.day = +x; change(); })
        ] : []));
    draw(); return box;
  }
  const fresh = { cat: '업무', repeat: '', day: 0, month: 0 };

  // ---- 초과근무 : 1층 업무 > 할 일 상단(남은 연가 아래). 클로드 overBox 디자인·입력 UX + main 정확한 계산·하루 다건·근무표 사진 연동
  function overtimeBox() {
    const OT = window.overtimeTracker;
    if (!OT) return Object.assign(el('div'), { draw() {} });
    let ym = S.otMonth || date().slice(0, 7), made = false, editTarget = null;
    const cells = el('div', { className: 'cells' }), pen = el('div', { className: 'ot', hidden: true }), box = el('section', { className: 'year slim' }, cells, pen);
    const head = el('div', { className: 'mon' }), told = el('p', { className: 'small', role: 'status' }), ul = el('ul'), fields = el('div'), more = el('div'), flex = el('div');
    const v = { day: date(), type: '', start: '', end: '', breakMin: 0, note: '' };
    const TYPE_KO = { weekday: '평일', weekend: '토요일', holiday: '공휴일' };
    const fmtClock = t => OT.formatClock ? OT.formatClock(t) : t;
    const toPickerTime = t => { const n = OT.mins(t); return n != null && n >= 1440 ? `${String(Math.floor(n / 60) - 24).padStart(2, '0')}:${String(n % 60).padStart(2, '0')}` : (t || ''); };
    const fit = () => { const off = (v.type || OT.typeOf(v.day)) != '평일'; v.start = off ? '09:00' : (OT.get().flex.end || '18:00'); v.end = ''; v.breakMin = 0; };
    const bad = el('p', { className: 'small', role: 'alert' });

    const redo = () => {
      const d = el('input', { type: 'date', id: 'ot-day', value: v.day, required: true });
      const type = v.type || OT.typeOf(v.day), off = type != '평일';
      const a = timer3('ot-from', '시작', v.start), z = timer3('ot-to', '끝', v.end);
      const brk = el('input', { type: 'number', id: 'ot-break', min: 0, max: 480, step: 5, inputMode: 'numeric', value: String(v.breakMin ?? 0), ariaLabel: '휴게 분' });
      const n = el('input', { type: 'text', id: 'ot-note', maxLength: 100, autocomplete: 'off', value: v.note });
      const read = () => { v.start = a.field.value; v.end = z.field.value; v.breakMin = off ? (parseInt(brk.value, 10) || 0) : 0; v.note = n.value; };
      bad.textContent = '';
      d.onchange = () => {
        if (!d.value) return; read();
        const was = v.type || OT.typeOf(v.day); v.day = d.value; v.type = '';
        if (!editTarget && OT.typeOf(v.day) != was) fit();
        redo(); $('ot-day')?.focus();
      };
      const cancelEdit = btn('취소', () => { editTarget = null; v.day = date(); v.type = ''; v.note = ''; fit(); redo(); });
      const submitRow = editTarget
        ? el('div', { className: 'row wrap', style: 'margin:0' }, el('button', { className: 'btn hot', textContent: '수정 저장' }), cancelEdit)
        : el('button', { className: 'btn hot wide', textContent: '적기' });
      const f = el('form', { noValidate: true },
        el('div', { className: 'two' },
          el('label', {}, '날짜', d),
          el('label', {}, '구분', choose(OT.TYPES.map(t => [t, t]), type, '구분', t => {
            read(); const change = (t == '평일') != !off; v.type = t; if (!editTarget && change) fit(); redo();
          }))),
        a, z,
        ...(off ? [el('div', { className: 'two' }, el('label', {}, '휴게 (분, 안 빼면 0)', brk))] : [small('일찍 나왔으면 나온 시간부터 적어요. 새벽 05:00 이전 끝난 시간은 다음 날로 계산해요.')]),
        el('div', { className: 'two' }, el('label', {}, '한 일 (안 적어도 돼요)', n)),
        ...(Object.keys(HOLIDAYS).some(k => k.startsWith(v.day.slice(0, 4))) ? [] : [small(`${v.day.slice(0, 4)}년 공휴일은 오피스가 아직 몰라요. 공휴일이면 구분을 바꿔 주세요.`)]),
        bad, submitRow);
      f.onsubmit = e => {
        e.preventDefault(); read();
        const r = OT.entry({ date: v.day, start: v.start, end: v.end, type, breakMin: v.breakMin, note: v.note, work: editTarget?.work });
        if (typeof r == 'string') return bad.textContent = r;
        if (editTarget) {
          const prevLogs = JSON.parse(JSON.stringify(OT.get().logs));
          const updated = OT.updateEntry(editTarget.date, editTarget.id, { date: r.date, dayType: r.dayType, start: r.start, end: r.end, breakMin: r.breakMin, work: r.work, note: r.note });
          if (!updated) return bad.textContent = '아직 저장할 수 없어요. 잠시 뒤에 다시 눌러 주세요.';
          ym = r.date.slice(0, 7); S.otMonth = ym; editTarget = null; v.end = ''; v.note = ''; v.breakMin = 0;
          say(`${day(ymd(r.date))} 기록을 고쳤어요.`, '되돌리기', () => OT.save({ logs: prevLogs }));
          redo(); box.draw(); return;
        }
        const existing = OT.get().logs[r.date] ?? [];
        const addOne = () => {
          const prevLogs = JSON.parse(JSON.stringify(OT.get().logs));
          const saved = OT.addEntry(r);
          if (!saved) return bad.textContent = '아직 저장할 수 없어요. 잠시 뒤에 다시 눌러 주세요.';
          ym = r.date.slice(0, 7); S.otMonth = ym;
          const ds = OT.daySummary(r.date);
          say(`${day(ymd(r.date))} : 인정 ${OT.span(ds.recognizedMin)} 적었어요.`, '되돌리기', () => OT.save({ logs: prevLogs }));
          v.end = ''; v.note = ''; v.breakMin = 0; redo(); box.draw();
        };
        const replaceDay = () => {
          const prevLogs = JSON.parse(JSON.stringify(OT.get().logs));
          OT.importScheduleRows([r], { mode: 'overwrite' });
          ym = r.date.slice(0, 7); S.otMonth = ym;
          const ds = OT.daySummary(r.date);
          say(`${day(ymd(r.date))} : 인정 ${OT.span(ds.recognizedMin)}으로 바꿨어요.`, '되돌리기', () => OT.save({ logs: prevLogs }));
          v.end = ''; v.note = ''; v.breakMin = 0; redo(); box.draw();
        };
        if (!existing.length) return addOne();
        const prevTxt = existing.map(x => `${x.start}~${fmtClock(x.end)}`).join(', ');
        bad.replaceChildren(`이 날은 이미 ${prevTxt}로 적혀 있어요. `, el('div', { className: 'row wrap', style: 'margin-top:6px' }, btn('이 날에 추가하기', addOne, 'btn hot'), btn('새로 적은 것으로 바꾸기', replaceDay)));
      };
      fields.replaceChildren(f);
    };

    const many = () => {
      const t = el('textarea', { id: 'ot-text', className: 'short', placeholder: '2027-01-05 18:00~21:00\n2027-01-05 08:55~21:10 (근무 09:00~18:00)\n2027-01-09 09:00~14:00 공휴일', ariaLabel: '여러 날 적기' }), seen = el('div');
      let sums = {};
      const photo = window.sheetPhoto?.box({
        el, btn, small,
        done: ({ out, mins }) => {
          sums = mins || {};
          t.value = [t.value.trim(), ...out].filter(Boolean).join('\n');
          t.rows = Math.min(12, t.value.split('\n').length + 1);
          t.oninput(); seen.scrollIntoView({ block: 'nearest' });
        }
      });
      const match = r => sums[r.date] == null || sums[r.date] == r.otMin ? '' : `, 사진에는 ${OT.span(sums[r.date])}이에요. 봐 주세요`;
      const area = el('div', {}, ...(photo ? [photo] : []), t, seen);
      area.addEventListener('paste', e => { const f = [...(e.clipboardData?.files ?? [])].find(f => f.type.startsWith('image/')); if (f && photo) { e.preventDefault(); photo.open(f); } });
      area.ondragover = e => e.preventDefault();
      area.ondrop = e => { const f = e.dataTransfer?.files?.[0]; if (f && photo) { e.preventDefault(); photo.open(f); } };
      t.oninput = () => {
        const { rows, errors } = OT.parseScheduleText(t.value), logs = OT.get().logs;
        const twice = rows.filter(r => logs[r.date]?.length), news = rows.filter(r => !logs[r.date]?.length);
        const apply = (list, mode, word) => {
          const prevLogs = JSON.parse(JSON.stringify(OT.get().logs));
          const res = OT.importScheduleRows(list, { mode });
          if (!res.total) return say('새로 반영할 기록이 없어요.');
          t.value = ''; sums = {}; t.oninput();
          ym = list[0].date.slice(0, 7); S.otMonth = ym;
          say(`${res.total}건을 ${word}.`, '되돌리기', () => OT.save({ logs: prevLogs }));
          box.draw();
        };
        seen.replaceChildren(
          ...(rows.length ? [el('ul', {}, ...rows.map(r => el('li', { className: 'item' },
            el('span', {}, `${day(ymd(r.date))} ${r.start}~${fmtClock(r.end)}`,
              el('small', { textContent: `인정 ${OT.span(r.otMin)}${r.work ? `, 근무 ${r.work}` : ''}${r.exists ? ', 이미 적힌 날' : ''}${match(r)}` })))))] : []),
          ...errors.map(err => small(`${err.lineNo}번째 줄 : ${err.reason || '모양이 달라요.'}`)),
          el('div', { className: 'row wrap' },
            ...(news.length ? [btn(twice.length ? `새 날 ${news.length}건만 적기` : `${news.length}건 적기`, () => apply(news, 'append', '적었어요'), 'btn hot')] : []),
            ...(twice.length ? [btn(`이미 적힌 날에 추가하기`, () => apply(rows, 'append', '추가했어요')), btn(`이미 적힌 ${twice.length}건도 바꾸기`, () => apply(rows, 'overwrite', '바꿨어요'))] : [])));
      };
      more.replaceChildren(el('details', {}, el('summary', { textContent: '여러 날 한꺼번에 적기' }), area, small('한 줄에 하나씩 적어요. 근무표 사진을 붙여넣기(Ctrl+V)하거나 끌어다 놓을 수도 있어요.')));
    };

    const usual = () => {
      const now = OT.get(), a = timer3('ot-in', '출근', now.flex.start), z = timer3('ot-out', '퇴근', now.flex.end);
      const n = (id, val, max) => el('input', { type: 'number', id, min: 0, max, step: 'any', inputMode: 'decimal', value: val });
      const rest = n('ot-lunch', now.flex.breakMin, 240), goal = n('ot-goal', now.goalHours, 300), statusP = el('p', { className: 'small', role: 'status' });
      const f = el('form', { noValidate: true }, a, z, el('div', { className: 'two' }, el('label', {}, '점심 (분)', rest), el('label', {}, '한 달 목표 (시간)', goal)), statusP, el('button', { className: 'btn hot wide', textContent: '근무시간과 목표 저장' }));
      f.onsubmit = e => {
        e.preventDefault();
        const s = OT.mins(a.field.value), t = OT.mins(z.field.value), b = +rest.value, g = +goal.value;
        if (s == null || t == null || t <= s) return statusP.textContent = '출근과 퇴근 시간을 골라 주세요.';
        if (!(b >= 0 && b <= 240)) return statusP.textContent = '점심은 0부터 240분까지 적어 주세요.';
        if (!(g > 0 && g <= 300)) return statusP.textContent = '목표는 1부터 300시간까지 적어 주세요.';
        if (!OT.save({ goalHours: g, flex: { start: a.field.value, end: z.field.value, breakMin: b } })) return statusP.textContent = '아직 저장할 수 없어요. 잠시 뒤에 다시 눌러 주세요.';
        const w = t - s - b;
        statusP.textContent = `저장했어요. 점심을 빼면 하루 ${OT.span(Math.max(0, w))} 근무예요.${w == 480 ? '' : ' 8시간이 맞는지 봐 주세요.'}`;
        if (!editTarget) { fit(); redo(); }
        box.draw();
      };
      flex.replaceChildren(el('details', {}, el('summary', { textContent: '유연근무 시간과 한 달 목표' }), f, small('앞으로 적는 평일 기록부터 적용돼요. 과거 기록의 근무시간은 그대로 남아요.')));
    };

    const step = delta => { const [y, m] = ym.split('-').map(Number); ym = date(new Date(y, m - 1 + delta, 1)).slice(0, 7); S.otMonth = ym; box.draw(); };
    pen.append(head, told, fields, ul, more, flex, el('p', { className: 'small' }, '실제 인정 시간은 근무 시스템이 기준이에요. 근거 : ', link('https://www.law.go.kr/' + encodeURI('법령/지방공무원수당등에관한규정/제15조'), '지방공무원 수당 등에 관한 규정 제15조')));

    function draw() {
      const can = store.can('home'), sum = OT.monthSummary(ym), n = +sum.ym.slice(5), hours = Math.floor(sum.totalMin / 60), over = sum.overLimitMin > 0;
      const b = btn('', () => { S.ot = !S.ot; draw(); }, 'cell' + (over ? ' much' : ''));
      b.dataset.k = 'ot'; b.disabled = !can; b.ariaExpanded = String(!!S.ot);
      b.append(el('span', { textContent: `${n}월 초과근무` }), el('b', { textContent: sum.days.length ? hours + '시간' : '적기' }), el('small', { textContent: `목표 ${num(sum.goalHours)}시간` }), bar(sum.pct));
      const had = cells.contains(document.activeElement); cells.replaceChildren(b); if (had) b.focus();
      pen.hidden = !S.ot || !can; if (pen.hidden) return;
      if (!made) { made = true; fit(); redo(); many(); usual(); }
      head.replaceChildren(Object.assign(btn('‹', () => step(-1)), { ariaLabel: '이전 달' }), el('b', { textContent: `${sum.ym.slice(0, 4)}년 ${n}월` }), Object.assign(btn('›', () => step(1)), { ariaLabel: '다음 달' }));
      told.textContent = !sum.days.length ? '이 달에는 아직 적은 날이 없어요.' : `${sum.days.length}일, 모두 ${OT.span(sum.totalMin)}이에요.${over ? ` 수당은 한 달 ${OT.LIMIT}시간까지예요 (재난 근무 같은 예외가 있어요).` : ''}`;
      ul.replaceChildren(...sum.days.flatMap(d => d.entries.map((r, idx) => el('li', { className: 'item' },
        el('span', {}, `${day(ymd(d.date))} ${r.start}~${fmtClock(r.end)}${d.count > 1 ? ` (${idx + 1}/${d.count})` : ''}`,
          el('small', { textContent: `${d.count > 1 ? `이날 합계 인정 ${OT.span(d.recognizedMin)}` : `인정 ${OT.span(d.recognizedMin)}`}${r.dayType != 'weekday' ? `, ${TYPE_KO[r.dayType]}` : ''}${r.work ? `, 근무 ${r.work}` : ''}${r.dayType != 'weekday' && r.breakMin ? `, 휴게 ${r.breakMin}분` : ''}${r.note ? `, ${r.note}` : ''}` })),
        btn('수정', () => {
          editTarget = { date: r.date, id: r.id, work: r.work || '' };
          v.day = r.date; v.type = TYPE_KO[r.dayType] || ''; v.start = r.start; v.end = toPickerTime(r.end); v.breakMin = r.breakMin ?? 0; v.note = r.note ?? '';
          redo(); fields.scrollIntoView({ block: 'nearest' });
        }),
        cross(`${r.date} ${r.start} 초과근무 지우기`, () => {
          const prevLogs = JSON.parse(JSON.stringify(OT.get().logs));
          if (OT.removeEntry(r.date, r.id)) say(`${day(ymd(r.date))} 기록을 지웠어요.`, '되돌리기', () => OT.save({ logs: prevLogs }));
        })))));
    }
    OT.on(draw);
    return Object.assign(box, { draw });
  }

  function todos(box) {
    const i = el('input', { type: 'text', id: 'todo-new', placeholder: '새 할 일', ariaLabel: '새 할 일', maxLength: 200, autocomplete: 'off' }), f = el('form', { className: 'row' }, i, el('button', { className: 'btn hot', textContent: '추가' })), info = el('p', { className: 'empty', role: 'status' });
    f.onsubmit = e => { e.preventDefault(); const text = i.value.trim(); if (text && store.add('todo', { text, done: false, ...fresh, from: date() })) i.value = ''; };
    const leave = yearBox(['leave']), ot = overtimeBox(), parts = ['업무', '개인'].map(n => { const h = el('h3', { className: n == '업무' ? 'job' : 'own' }), ul = el('ul'); return [n, h, ul]; });
    const make = r0 => {
      const now = () => store.get('todo', r0.id), c = el('input', { type: 'checkbox' }), t = el('span'), tag = btn('', () => { const v = now(); if (edit.firstChild) return edit.replaceChildren(); const n = { cat: v.cat ?? '업무', repeat: v.repeat ?? '', day: v.day ?? 0, month: v.month ?? 0 }; edit.replaceChildren(picker(n, () => { const o = now(); if (!o) return; const same = o.repeat == n.repeat && o.day == n.day && (o.month ?? 0) == (n.month ?? 0); store.edit('todo', r0.id, same ? { cat: n.cat } : { ...n, done: false, last: '', nextDue: '', from: date() }); })); }, 'tag2'), l = el('label', {}, c, t), x = cross('', () => remove('todo', { id: r0.id, ...now() }, now().text)), edit = el('div');
      c.onchange = () => {
        const cur = now(); if (!cur) return;
        if (!cur.repeat) { store.edit('todo', r0.id, { done: c.checked }); return; }
        const [, nextDateObj] = turnOf(cur);
        const nextDue = c.checked ? date(nextDateObj) : '';
        store.edit('todo', r0.id, { last: c.checked ? date() : '', nextDue });
        if (c.checked && CYCLE_STEP[cur.repeat]) say(`완료했어요. 다음 주기 : ${dayFull(nextDateObj)}`);
      };
      const li = el('li', { className: 'todo' }, l, tag, x, edit); li.dataset.id = r0.id;
      return Object.assign(li, { fill(r) { const s = stateOf(r); c.checked = s.done; c.disabled = s.early || !store.can('todo'); t.textContent = r.text; l.className = s.done ? 'done' : s.early ? 'later' : ''; tag.textContent = when(r) + (s.next ? `, ${s.next}` : ''); tag.ariaLabel = `${r.text}, ${tag.textContent}, 분류와 반복 바꾸기`; x.ariaLabel = r.text + ' 지우기'; tag.disabled = x.disabled = !store.can('todo'); } });
    };
    box.append(leave, ot, f, picker(fresh, () => {}), info, ...parts.flatMap(([, h, ul]) => [h, ul]));
    return () => {
      leave.draw(); ot.draw(); const rows = store.all('todo').map(r => [r, stateOf(r)]).sort((a, b) => a[1].rest - b[1].rest).map(r => r[0]); lock('todo', f); info.textContent = waitText('todo') || (rows.length ? '' : '아직 할 일이 없어요. 위에 적고 추가를 눌러 보세요.');
      for (const [n, h, ul] of parts) { const mine = rows.filter(r => (r.cat ?? '업무') == n), open = mine.filter(r => { const s = stateOf(r); return !s.done && !s.early; }).length; h.hidden = !mine.length; h.textContent = `${n} : ${open ? open + '개 남음' : '모두 끝!'}`; sync(ul, mine, make); }
    };
  }
  // ---- 일정 : one month at a time, and one day hour by hour. Whose it is decides the colour; the names of the people are kept with 찌닝's own data, not here
  const ymd = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); }, daysOf = r => r.days?.length ? r.days : [ymd(r.from).getDay()];
  const onDay = (r, d) => d >= r.from && d <= (r.to || (r.repeat ? '9999' : r.from)) && (r.repeat != '매주' || daysOf(r).includes(ymd(d).getDay())) && !r.skip?.includes(d);
  const names = () => ({ me: '나', mate: '가족', us: '같이', sale: '예매', ...store.get('home', 'people') });
  const asOn = (r, d) => r.hol && HOLIDAYS[d] ? { ...r, time: r.hol, memo: r.holnote, raw: r } : r; // on a public holiday some events have another hour
  // ---- Google 캘린더 : a link that opens the calendar with everything filled in, and a file (.ics) for a computer. The link cannot carry its own reminder, so the calendar's usual one rings; the file asks for ten minutes
  const flat = d => date(d).replace(/-/g, ''), stamp = d => flat(d) + 'T' + [d.getHours(), d.getMinutes(), 0].map(n => String(n).padStart(2, '0')).join(''), moment = (d, time) => { const x = ymd(d), [h, m] = time.split(':'); x.setHours(h, m); return x; };
  function calOf(r) { // one of 찌닝's own events
    const whole = !r.time || !r.repeat && !!r.to, today = date(); let d = r.repeat && r.from < today ? today : r.from; if (r.repeat == '매주') for (let i = 0; i < 7 && !daysOf(r).includes(ymd(d).getDay()); i++) d = date(shift(ymd(d), 1));
    const from = whole ? ymd(d) : moment(d, r.time), to = whole ? shift(ymd(!r.repeat && r.to || d), 1) : new Date(+from + 36e5), end = r.to ? ';UNTIL=' + (whole ? r.to.replace(/-/g, '') : r.to.replace(/-/g, '') + 'T145959Z') : '';
    const rule = r.repeat == '매일' ? 'FREQ=DAILY' + end : r.repeat == '매주' ? 'FREQ=WEEKLY;BYDAY=' + daysOf(r).map(i => ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'][i]).join() + end : '';
    const hol = r.repeat && r.hol ? Object.keys(HOLIDAYS).filter(k => k >= d && onDay(r, k)) : [];
    return { id: 'plan-' + r.id, title: r.text, from, to, whole, rule, note: r.hol && r.repeat ? `공휴일에는 ${r.hol}` + (r.holnote ? `, ${r.holnote}` : '') : '', without: [...(r.skip ?? []).filter(k => k >= d), ...hol], extra: hol.map(k => ({ id: `plan-${r.id}-${k}`, title: r.text, from: moment(k, r.hol), to: new Date(+moment(k, r.hol) + 36e5), note: r.holnote ?? '' })) };
  }
  const calSale = s => { const from = moment(s.date, s.time); return { id: 'sale-' + s.id, title: (s.unsure ? '[확인 전] ' : '') + s.text, from, to: new Date(+from + 9e5), note: `예매하기 : ${s.href}` + (s.unsure ? '\n2026년 구단 규칙으로 계산한 시간이에요. 예매 전에 구단 공지를 확인해 주세요.' : '') }; };
  const calLink = x => 'https://calendar.google.com/calendar/render?' + new URLSearchParams({ action: 'TEMPLATE', text: x.title, dates: x.whole ? `${flat(x.from)}/${flat(x.to)}` : `${stamp(x.from)}/${stamp(x.to)}`, ctz: 'Asia/Seoul', ...(x.note ? { details: x.note } : {}), ...(x.rule ? { recur: 'RRULE:' + x.rule } : {}) });
  function ics(list) {
    const safe = t => t.replace(/\\/g, '\\\\').replace(/([;,])/g, '\\$1').replace(/\r?\n/g, '\\n'), at = d => ';TZID=Asia/Seoul:' + stamp(d), out = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//jjining office//KO', 'CALSCALE:GREGORIAN', 'BEGIN:VTIMEZONE', 'TZID:Asia/Seoul', 'BEGIN:STANDARD', 'DTSTART:19700101T000000', 'TZOFFSETFROM:+0900', 'TZOFFSETTO:+0900', 'TZNAME:KST', 'END:STANDARD', 'END:VTIMEZONE'], now = new Date().toISOString().replace(/[-:]|\.\d+/g, '');
    for (const x of list.flatMap(x => [x, ...(x.extra ?? [])])) out.push('BEGIN:VEVENT', `UID:${x.id}@jjining-office`, 'DTSTAMP:' + now, ...(x.whole ? ['DTSTART;VALUE=DATE:' + flat(x.from), 'DTEND;VALUE=DATE:' + flat(x.to)] : ['DTSTART' + at(x.from), 'DTEND' + at(x.to)]), 'SUMMARY:' + safe(x.title), ...(x.note ? ['DESCRIPTION:' + safe(x.note)] : []), ...(x.rule ? ['RRULE:' + x.rule] : []), ...(x.without ?? []).map(k => x.whole ? 'EXDATE;VALUE=DATE:' + k.replace(/-/g, '') : 'EXDATE;TZID=Asia/Seoul:' + k.replace(/-/g, '') + stamp(x.from).slice(8)), ...(x.whole ? [] : ['BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:' + safe(x.title), 'TRIGGER:-PT10M', 'END:VALARM']), 'END:VEVENT');
    const enc = new TextEncoder(), fold = l => { let row = '', n = 0, res = ''; for (const c of l) { const k = enc.encode(c).length; if (n + k > 74) { res += row + '\r\n '; row = ''; n = 1; } row += c; n += k; } return res + row; }; return [...out, 'END:VCALENDAR'].map(fold).join('\r\n') + '\r\n';
  }
  let saver = null; (async () => { saver = await window.claude?.use?.('downloads').catch(() => null) ?? null; })();
  async function downloadFile({ filename, data }) {
    if (saver) return saver.save({ filename, data });
    const blob = data instanceof Blob ? data : new Blob([data]);
    const url = URL.createObjectURL(blob);
    const a = Object.assign(document.createElement('a'), { href: url, download: filename, style: 'display:none' });
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { a.remove(); URL.revokeObjectURL(url); }, 1500);
  }
  const fileBtn = (label, name, list) => { const b = btn(label, async () => { try { await downloadFile({ filename: name + '.ics', data: new Blob([ics(list())], { type: 'text/calendar' }) }); say('파일을 받았어요. 구글 캘린더에서 가져오기로 넣어 주세요.'); } catch (e) { if (e?.code != 'declined') say(e?.code == 'host_unavailable' ? '이 앱에서는 파일을 받을 수 없어요. PC에서 눌러 주세요.' : e?.code == 'rate_limited' ? '잠시 뒤에 다시 눌러 주세요.' : '파일을 받지 못했어요.'); } }); return b; };
  const calBtn = (x, label = '캘린더에 추가') => Object.assign(link(calLink(x), label), { className: 'btn send', ariaLabel: `${x.title}, 구글 캘린더에 추가` });
  // the 블랙 sales were put in 찌닝's calendar on 2026-12-29, so only a moved game is offered again
  const calFor = s => !s ? '' : s.kind == '블랙' && !store.get('games', s.game) ? small('구글 캘린더에 넣어 둔 예매예요.') : calBtn(calSale(s));
  let drawn = ''; // the day on the today page
  function planner(box) {
    const WHO = ['me', 'mate', 'us'];
    const card = el('div', { className: 'today' }), nav = el('div', { className: 'month' }), legend = el('div'), daily = el('p', { className: 'small daily' }), grid = el('div', { className: 'cal' }), add = btn('일정 추가', () => write(null), 'btn hot wide'), pen = el('div'), head = el('div', { className: 'month' }), info = el('p', { className: 'empty', role: 'status' }), ul = el('ul'), foot = el('p', { className: 'small' }), bulk = el('div', { className: 'bulk' });
    box.append(card, nav, legend, daily, grid, add, pen, head, info, ul, foot, bulk);
    const go = n => { const m = S.month ? ymd(S.month) : new Date(); S.month = n ? date(new Date(m.getFullYear(), m.getMonth() + n, 1)) : ''; S.day = ''; live.draw(); };
    const show = d => { S.day = d; live.draw(); if (d) head.scrollIntoView({ block: 'start' }); };
    let sent = ''; // a memo on its way here
    function write(r, d) { // the form for a new event, or for changing one; d is the day that was pressed
      const v = { text: r?.text ?? sent, from: r?.from ?? (S.day || (S.month > date() ? S.month : date())), to: r?.to ?? '', time: r?.time ?? '', who: r?.who ?? 'me', repeat: r?.repeat ?? '', hol: r?.hol ?? '', holnote: r?.holnote ?? '', days: r?.repeat == '매주' ? [...daysOf(r)] : [] }, close = () => pen.replaceChildren();
      const t = el('input', { type: 'text', id: 'plan-text', placeholder: '무슨 일정인가요?', ariaLabel: '일정 이름', maxLength: 100, autocomplete: 'off', value: v.text }), a = el('input', { type: 'date', id: 'plan-from', required: true, value: v.from }), z = el('input', { type: 'date', id: 'plan-to', value: v.to }), hb = timer3('plan-time', '시간', v.time), h = hb.field, who = el('div'), again = el('div', { className: 'again' }), htb = timer3('plan-hol', '공휴일에만 다른 시간', v.hol), ht = htb.field, hn = el('input', { type: 'text', id: 'plan-holnote', maxLength: 100, autocomplete: 'off', value: v.holnote }), bad = el('p', { className: 'small', role: 'alert' });
      const draw = () => {
        who.replaceChildren(el('div', { className: 'chips' }, ...WHO.map(k => { const b = btn(names()[k], () => { v.who = k; draw(); }, 'chip ' + k); b.ariaPressed = String(k == v.who); return b; })));
        again.replaceChildren(choose([['', '반복 안 함'], ['매일', '매일'], ['매주', '매주']], v.repeat, '반복', x => { v.repeat = x; if (x == '매주' && !v.days.length) v.days = [ymd(a.value || date()).getDay()]; draw(); }), ...(v.repeat == '매주' ? [el('div', { className: 'chips' }, ...[...DOW].map((n, i) => { const b = btn(n, () => { v.days = v.days.includes(i) ? v.days.filter(k => k != i) : [...v.days, i].sort(); draw(); }, 'chip'); b.ariaPressed = String(v.days.includes(i)); b.ariaLabel = n + '요일'; return b; }))] : []), ...(v.repeat ? [el('div', { className: 'dates' }, htb, el('label', {}, '공휴일 메모 (없으면 비워 두기)', hn))] : []));
      }; draw();
      const f = el('form', { className: 'plan' }, el('h3', { textContent: r ? '일정 고치기' : '새 일정' }), t, who, el('div', { className: 'dates' }, el('label', {}, '시작하는 날', a), el('label', {}, '끝나는 날 (없으면 비워 두기)', z), hb), again, bad,
        el('div', { className: 'row wrap' }, el('button', { className: 'btn hot', textContent: r ? '고치기' : '추가' }), btn('그만두기', close), ...(r?.repeat ? [btn(`${day(ymd(d))} 하루만 지우기`, () => { store.edit('plan', r.id, { skip: [...(store.get('plan', r.id)?.skip ?? []), d] }); close(); })] : []), ...(r ? [btn(r.repeat ? '반복 모두 지우기' : '지우기', () => { remove('plan', { id: r.id, ...store.get('plan', r.id) }, r.text); close(); })] : [])),
        ...(r ? [el('div', { className: 'row wrap' }, calBtn(calOf({ id: r.id, ...store.get('plan', r.id) }), '구글 캘린더에 추가'), fileBtn('파일 (.ics)', r.text.slice(0, 40).replace(/[\\/:*?"<>|]/g, ' '), () => [calOf({ id: r.id, ...store.get('plan', r.id) })])), small('고친 내용은 먼저 저장한 뒤에 눌러 주세요. 파일은 컴퓨터용이에요.')] : []));
      f.onsubmit = e => {
        e.preventDefault(); const text = t.value.trim(); if (!text) { bad.textContent = '일정 이름을 적어 주세요.'; return t.focus(); } if (z.value && z.value < a.value) { bad.textContent = '끝나는 날이 시작하는 날보다 빨라요.'; return z.focus(); }
        if (v.repeat == '매주' && !v.days.length) return bad.textContent = '반복할 요일을 하나 이상 골라 주세요.';
        const data = { text, from: a.value, to: z.value, time: h.value, who: v.who, repeat: v.repeat, days: v.repeat == '매주' ? v.days : [], hol: v.repeat ? ht.value : '', holnote: v.repeat ? hn.value.trim() : '' }; if (!data.repeat && data.to == data.from) data.to = '';
        const id = r ? store.edit('plan', r.id, { ...data, cut: !!r.cut && text == r.text }) && r.id : store.add('plan', data);
        if (id) { say(r ? '고쳤어요. 캘린더에 넣어 둔 예전 일정은 지워 주세요.' : '저장했어요.', '캘린더에 추가', calLink(calOf({ id, ...store.get('plan', id) }))); S.month = ''; if ((d ?? data.from).slice(0, 7) != date().slice(0, 7)) S.month = (d ?? data.from).slice(0, 8) + '01'; close(); live.draw(); }
      };
      pen.replaceChildren(f); f.scrollIntoView({ block: 'nearest' }); if (!r) t.focus({ preventScroll: true });
    }
    function todays() { // the page of today on top, whatever month or person is chosen below
      const now = new Date(), d = date(now), n = names(), rows = [...store.all('plan').filter(r => onDay(r, d)).map(r => { const e = asOn(r, d), b = btn('', () => write(r, d), 'ev'); b.disabled = !store.can('plan'); return [e.time ?? '', e.text + (r.cut ? '…' : ''), r.who, b, e.memo]; }), ...TICKETS.filter(s => s.date == d).map(s => { const a = link(s.href, ''); a.className = 'ev'; return [s.time, s.text, 'sale', a, s.unsure ? '2026년 규칙으로 계산, 확인 전' : '']; })].sort((a, b) => a[0].localeCompare(b[0]));
      drawn = d; card.replaceChildren(el('div', { className: 'leaf' + (!now.getDay() || HOLIDAYS[d] ? ' sun' : now.getDay() == 6 ? ' sat' : '') }, el('b', { textContent: `${now.getMonth() + 1}월` }), el('strong', { textContent: now.getDate() }), el('span', { textContent: DOW[now.getDay()] + '요일' }), ...(HOLIDAYS[d] ? [el('small', { textContent: HOLIDAYS[d] })] : [])),
        el('div', {}, el('h3', { textContent: '오늘 일정' }), rows.length ? el('ul', {}, ...rows.map(([time, text, who, e, memo]) => { e.append(el('span', { textContent: time }), el('b', {}, text, ...(memo ? [el('small', { textContent: memo })] : [])), el('i', { className: who, textContent: n[who] ?? '' })); return el('li', {}, e); })) : el('p', { className: 'empty', textContent: waitText('plan') || '오늘은 일정이 없어요.' })));
    }
    return () => {
      if (S.planText && store.can('plan')) { sent = S.planText; S.planText = ''; write(null); sent = ''; }
      todays(); const can = store.can('plan'), n = names(), today = date(), base = S.month ? ymd(S.month) : new Date(), y = base.getFullYear(), m = base.getMonth(), last = new Date(y, m + 1, 0).getDate(), all = store.all('plan').filter(r => !S.whose || r.who == S.whose), long = r => !r.repeat && r.to ? 0 : 1;
      const at = d => all.filter(r => onDay(r, d)).map(r => asOn(r, d)).sort((a, b) => long(a) - long(b) || (a.time ?? '').localeCompare(b.time ?? '') || a.from.localeCompare(b.from) || a.at - b.at), key = k => date(new Date(y, m, k)); add.disabled = !can;
      const sales = d => !S.whose || S.whose == 'sale' ? TICKETS.filter(s => s.date == d) : [];
      nav.replaceChildren(Object.assign(btn('◀', () => go(-1)), { ariaLabel: '지난달' }), el('h3', { textContent: `${y}년 ${m + 1}월` }), Object.assign(btn('▶', () => go(1)), { ariaLabel: '다음 달' }));
      legend.replaceChildren(el('div', { className: 'chips' }, ...['', ...WHO, 'sale'].map(k => { const b = btn(k ? n[k] : '모두', () => { S.whose = k; live.draw(); }, 'chip ' + k); b.ariaPressed = String(k == (S.whose ?? '')); return b; })));
      const every = all.filter(r => r.repeat == '매일' && r.from <= key(last) && (r.to || '9999') >= key(1)); daily.hidden = !every.length; daily.textContent = '매일 : ' + every.map(r => [r.time, r.text].filter(Boolean).join(' ')).join(', ');
      grid.replaceChildren(...[...DOW].map(d => el('b', { textContent: d })), ...Array.from({ length: new Date(y, m, 1).getDay() }, () => el('i')), ...Array.from({ length: last }, (_, i) => {
        const d = key(i + 1), rows = at(d), tix = sales(d), w = ymd(d).getDay(), b = btn('', () => show(S.day == d ? '' : d), 'day' + (d == today ? ' now' : '') + (d == S.day ? ' on' : '') + (!w || HOLIDAYS[d] ? ' sun' : w == 6 ? ' sat' : ''));
        const marks = rows.filter(r => r.repeat != '매일').map(r => el('em', { className: r.who, textContent: long(r) || d == r.from || !w || !i ? r.text : '\u00a0' })); if (tix.length) marks.push(el('em', { className: 'sale', textContent: '예매' + (tix.length > 1 ? ' ' + tix.length : '') }));
        b.ariaLabel = `${m + 1}월 ${i + 1}일${HOLIDAYS[d] ? ' ' + HOLIDAYS[d] : ''}, 일정 ${rows.length}개${tix.length ? `, 예매 ${tix.length}개` : ''}`; b.ariaPressed = String(d == S.day);
        b.append(el('span', { textContent: i + 1 }), ...marks.slice(0, marks.length > 3 ? 2 : 3), ...(marks.length > 3 ? [el('small', { textContent: `+${marks.length - 2}` })] : [])); return b;
      }));
      const now = today.slice(0, 7) == key(1).slice(0, 7), first = S.day || (now && !S.past ? today : key(1)), end = S.day || key(last), out = [];
      const event = (d, r) => { const b = btn('', () => write(r.raw ?? r, d), 'ev'); b.append(el('span', { textContent: S.day ? (long(r) ? r.time || '시간 없음' : '여러 날') : long(r) ? day(ymd(d)) + (r.time ? ' ' + r.time : '') : `${day(ymd(r.from))} ~ ${day(ymd(r.to))}` }), el('b', {}, r.text + (r.cut ? '…' : ''), ...(r.memo ? [el('small', { textContent: r.memo })] : [])), el('i', { className: r.who, textContent: n[r.who] ?? '' })); b.ariaLabel = `${b.textContent}, 고치기`; b.disabled = !can; return el('li', {}, b); };
      const ticket = (d, s) => { const a = link(s.href, ''); a.className = 'ev'; a.append(el('span', { textContent: S.day ? s.time : `${day(ymd(d))} ${s.time}` }), el('b', {}, s.text, ...(s.unsure ? [el('small', { textContent: '2026년 규칙으로 계산, 확인 전' })] : [])), el('i', { className: 'sale', textContent: '예매' })); return el('li', { className: 'withcal' }, a, ...(moment(s.date, s.time) > new Date() ? [calFor(s)] : [])); };
      for (let d = ymd(first); date(d) <= end; d = shift(d, 1)) {
        const k = date(d), tix = sales(k), rows = at(k).filter(r => S.day || r.repeat != '매일' && (long(r) || k == r.from || k == first)).map(r => [long(r) ? r.time || '' : '', event(k, r)]);
        if (S.day || S.whose == 'sale') rows.push(...tix.map(s => [s.time, ticket(k, s)]));
        else if (tix.length) { const b = btn('', () => show(k), 'ev'); b.append(el('span', { textContent: `${day(d)} ${tix[0].time}` }), el('b', { textContent: tix.length > 1 ? `예매 ${tix.length}번` : tix[0].text }), el('i', { className: 'sale', textContent: '예매' })); rows.push([tix[0].time, el('li', {}, b)]); }
        out.push(...rows.sort((a, b) => a[0].localeCompare(b[0])).map(r => r[1]));
      }
      head.replaceChildren(el('h3', { textContent: S.day ? day(ymd(S.day)) + (HOLIDAYS[S.day] ? ' ' + HOLIDAYS[S.day] : '') + ' 시간별 일정' : now && !S.past ? '오늘부터 이달 말까지' : `${m + 1}월 일정` }), ...(S.day ? [btn('한 달 보기', () => { S.day = ''; live.draw(); })] : now ? [btn(S.past ? '오늘부터 보기' : '지난 일정도', () => { S.past = !S.past; live.draw(); })] : []));
      info.textContent = waitText('plan') || (out.length ? '' : '적힌 일정이 없어요.'); ul.replaceChildren(...out); foot.hidden = S.whose != 'sale';
      bulk.hidden = S.whose != 'sale'; const kinds = S.kinds ??= ['원정', '야구'], ahead = TICKETS.filter(s => kinds.includes(s.kind) && moment(s.date, s.time) > new Date());
      bulk.replaceChildren(el('h3', { textContent: '컴퓨터에서 한 번에 넣기' }), el('div', { className: 'chips' }, ...[['블랙', '정관장 블랙'], ['일반', '정관장 일반'], ['원정', '농구 원정'], ['야구', '야구']].map(([k, t]) => { const b = btn(t, () => { S.kinds = kinds.includes(k) ? kinds.filter(x => x != k) : [...kinds, k]; live.draw(); }, 'chip'); b.ariaPressed = String(kinds.includes(k)); return b; })), Object.assign(fileBtn(`남은 예매 ${ahead.length}개 파일로 받기 (.ics)`, '예매 일정', () => ahead.map(calSale)), { className: 'btn hot wide', disabled: !ahead.length }), small('블랙은 구글 캘린더에 이미 넣어 두어서 꺼 두었어요. 같은 파일을 두 번 넣으면 일정도 두 개가 될 수 있어요.'));
      foot.replaceChildren('경기 날짜 : ', link('https://www.kbl.or.kr/match/schedule', 'KBL'), ', ', link('https://www.koreabaseball.com/Schedule/Schedule.aspx', 'KBO'), '. 여는 시각은 구단 예매 규칙으로 계산했어요. 야구는 2026년 규칙이라 2027년에 바뀔 수 있고, 창원 NC 원정은 시즌권 기준이에요.');
    };
  }
  // ---- the alarm : while the office is open, a window for what starts within ten minutes. It takes no focus, so typing goes on. What was answered is kept on this device
  const bell = $('bell'), EARLY = 10, heard = () => { try { return JSON.parse(localStorage['office-heard'] ?? '[]'); } catch { return []; } }; let rung = heard(), ringing = '';
  function ring() {
    if (sheet.open && S.tab == 'plan' && drawn != date()) live.draw(); // midnight has passed
    const now = Date.now(), out = [], n = names(), soon = (d, time) => { const [h, m] = time.split(':'), t = ymd(d); t.setHours(h, m); const k = Math.ceil((t - now) / 6e4); return k <= EARLY && k > -EARLY ? k : null; };
    for (const i of [-1, 0, 1]) {
      const d = date(shift(new Date(), i)), put = (id, time, x) => { const k = time ? soon(d, time) : null, key = [d, time, id].join(' '); if (k != null && !rung.includes(key)) out.push({ d, time, key, k, ...x }); };
      if (store.can('plan')) for (const r of store.all('plan')) if (onDay(r, d) && (r.repeat || d == r.from)) { const e = asOn(r, d); put(r.id, e.time, { text: r.text, who: r.who, note: e.memo }); }
      for (const s of TICKETS) if (s.date == d) put(s.text, s.time, { text: s.text, who: 'sale', href: s.href, note: s.unsure ? '2026년 규칙으로 계산, 확인 전' : '' });
    }
    out.sort((a, b) => a.k - b.k); const is = JSON.stringify(out); if (is == ringing) return; ringing = is; bell.hidden = !out.length; if (!out.length) return;
    const quiet = () => { rung = [...heard(), ...out.map(x => x.key)].slice(-200); try { localStorage['office-heard'] = JSON.stringify(rung); } catch { } ring(); };
    bell.replaceChildren(el('h3', { textContent: '곧 시작해요' }), el('ul', {}, ...out.map(x => el('li', {}, el('span', { textContent: `${x.time}, ${x.k > 0 ? x.k + '분 뒤' : x.k ? -x.k + '분 지남' : '지금'}` }), el('b', { textContent: x.text }), el('i', { className: x.who, textContent: n[x.who] ?? '' }), ...(x.note ? [el('small', { textContent: x.note })] : []), ...(x.href ? [Object.assign(link(x.href, '예매하러 가기'), { className: 'btn' })] : [])))),
      el('div', { className: 'row' }, btn('확인', quiet, 'btn hot'), btn('일정 보기', () => { const d = out[0].d; quiet(); S.day = d; S.month = d.slice(0, 7) == date().slice(0, 7) ? '' : d.slice(0, 8) + '01'; S.whose = ''; open('plan'); })));
    if (out.every(x => x.k <= 0)) bell.firstChild.textContent = '시작했어요'; if (!bell.parentNode || bell.parentNode != (sheet.open ? sheet : document.body)) (sheet.open ? sheet : document.body).append(bell);
  }
  setInterval(ring, 5000); document.addEventListener('visibilitychange', () => { if (!document.hidden) ring(); }); store.on(name => { if (['plan', 'status', 'games'].includes(name)) ring(); });
  // ---- 맡긴 일 : give work to one AI, read the report, send it back or approve it
  const J = window.jobs, WORD = { work: '일하는 중', report: '보고 왔어요', stuck: '멈춰 있어요', ok: '승인했어요' }, at = t => { const d = new Date(t); return `${d.getMonth() + 1}/${d.getDate()} ${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`; };
  const area = (id, hint, key) => { const t = el('textarea', { id, className: 'short', placeholder: hint, ariaLabel: hint, maxLength: 5000, value: S[key] ?? '' }); t.oninput = () => S[key] = t.value; return t; };
  function desk(box) {
    let was = null, draw; return why => { const j = S.view && store.can('jobs') ? store.get('jobs', S.view) : null; if (S.view && store.can('jobs') && !j) S.view = ''; if (was !== S.view) { was = S.view; box.replaceChildren(); $('body').scrollTop = 0; draw = S.view ? oneJob(box, S.view) : deskList(box); } draw(why); };
  }
  function fontBar(onChange) {
    const bar = el('div', { className: 'docbar' }), label = el('b', { textContent: '문서 글꼴' }), wrap = el('div', { className: 'chips' });
    const draw = () => {
      const cur = P.getFont();
      wrap.replaceChildren(...Object.entries(P.FONTS).map(([k, name]) => {
        const c = btn(name, () => { P.setFont(k); draw(); onChange?.(k); }, 'chip');
        c.ariaPressed = String(cur == k); return c;
      }));
    };
    draw(); bar.append(label, wrap); bar.draw = draw; return bar;
  }
  function templateBox(onPick) {
    const head = el('summary', { textContent: '서식 3종 · 글꼴 설정 (업무보고 · 보도자료 · 기안문)' }), inner = el('div'), told = small(), prev = el('div'); told.role = 'status';
    const box = el('details', { className: 'tplbox', open: !!S.tplBox }, head, inner);
    let activePreview = '';
    const renderPreview = () => {
      if (!activePreview) { prev.replaceChildren(); return; }
      const form = activePreview, sample = P.SAMPLES[form] || '';
      const dl = ['한글', 'PDF'].map(k => btn(`샘플 ${k}`, async () => {
        for (const x of dl) x.disabled = true; told.textContent = `${form} 샘플 ${k} 파일을 만드는 중이에요…`;
        told.textContent = await P.save(k, sample, `${form} 샘플`, form);
        for (const x of dl) x.disabled = false;
      }));
      const cp = btn('본문 복사', async () => {
        try { await navigator.clipboard.writeText(P.plain(sample, form)); told.textContent = `${form} 샘플 본문을 복사했어요.`; }
        catch { told.textContent = '복사할 수 없어요.'; }
      });
      prev.replaceChildren(
        el('div', { className: 'row wrap', style: 'margin:8px 0 6px' }, el('b', { textContent: `${form} 미리보기 (${P.FONTS[P.getFont()]})` }), ...dl, cp, btn('닫기', () => { activePreview = ''; renderPreview(); })),
        P.view(sample, form)
      );
    };
    const draw = () => {
      const fb = fontBar(() => renderPreview());
      const rows = P.TPL_FORMS.map(form => {
        const info = P.templateInfo(form);
        const pickBtn = btn('이 서식 선택', () => { onPick?.(form); told.textContent = `"${form}" 서식을 선택했어요.`; }, 'btn');
        const viewBtn = btn(activePreview == form ? '미리보기 닫기' : '미리보기', () => { activePreview = activePreview == form ? '' : form; draw(); });
        const fileIn = el('input', { type: 'file', accept: '.hwpx', hidden: true });
        fileIn.onchange = async () => {
          const f = fileIn.files?.[0]; fileIn.value = ''; if (!f) return;
          try { await P.uploadTemplate(form, f); told.textContent = `"${form}" 사용자 서식(${f.name})을 적용했어요.`; draw(); }
          catch { told.textContent = '올바른 .hwpx 서식 파일인지 확인해 주세요.'; }
        };
        const upBtn = btn('.hwpx 교체', () => fileIn.click());
        const resetBtn = info.kind == 'custom' ? [btn('기본 복원', () => { P.clearTemplate(form); told.textContent = `"${form}" 기본 서식으로 되돌렸어요.`; draw(); })] : [];
        return el('div', { className: 'tpl-row' },
          el('div', { className: 'tpl-head' }, el('b', { textContent: form }), el('span', { className: 'tpl-tag' + (info.kind == 'custom' ? ' custom' : ''), textContent: info.label })),
          el('div', { className: 'row wrap', style: 'margin:0' }, pickBtn, viewBtn, upBtn, ...resetBtn, fileIn));
      });
      inner.replaceChildren(fb, ...rows, small('Paperlogy 9종(Thin~Black)과 경기천년 서체 간 전환이 가능하며, 기안문·협조전은 온나라 자동 입력 영역(결재선·문서번호·시행일자·공개구분)을 제외한 본문만 출력해요.'), told, prev);
      renderPreview();
    };
    box.ontoggle = () => { S.tplBox = box.open; if (box.open) draw(); };
    if (box.open) draw();
    return box;
  }
  function deskList(box) {
    const ext = el('div', { className: 'banner', hidden: true }), t = area('job-new', '맡길 일', 'order'), who = el('div'), whoNote = small(), kind = el('div'), go = btn('맡기기', () => { const text = t.value.trim(); if (!text) return t.focus(); guard(text, t, (x, ok) => { if (J.give(x, S.who, S.form, ok)) { t.value = S.order = ''; } }); }, 'btn hot wide'), info = el('p', { className: 'empty', role: 'status' }), list = el('div');
    whoNote.role = 'status';
    const general = small(); box.append(ext, el('h3', { textContent: '무엇을 맡길까요?' }), kind, general, t, who, whoNote, go, info, list, templateBox(f => { S.form = f; live.draw(); }), mineBox());
    return why => {
      if (why == 'text') return; const msg = aiNotice(); ext.hidden = !msg; ext.textContent = msg;
      const can = J.WHO.filter(J.ready); if (!can.includes(S.who)) S.who = can[0];
      who.replaceChildren(el('div', { className: 'chips' }, ...J.WHO.map(w => {
        const ok = can.includes(w);
        const c = btn(ok ? M.NAME[w] : `${M.NAME[w]} (연결 전)`, () => {
          if (ok) { S.who = w; whoNote.textContent = ''; live.draw(); }
          else { whoNote.textContent = `${M.NAME[w]}은(는) 아직 연결 전이에요.${can.length ? ` 지금 바로 쓸 수 있는 비서 : ${can.map(x => M.NAME[x]).join(', ')}` : ''}`; }
        }, 'chip');
        c.ariaPressed = String(ok && w == S.who);
        if (!ok) c.style.opacity = '0.62';
        return c;
      })));
      S.form ??= '글'; kind.replaceChildren(chips(J.FORMS, S.form, f => { S.form = f; live.draw(); })); kind.firstChild.classList.add('six'); t.placeholder = { 글: '예 : 팀 점심 모임 안내문을 짧게 써 줘', 표: '예 : 다과비 정산표. 과자 3개 2,000원씩, 음료 10개 1,500원씩', 업무보고: '예 : 신년 팀 행사 추진 계획. 1월 8일, 예산은 18만 원', '기안문·협조전': '예 : 1월 8일 신년 행사에 부서마다 2명씩 참석해 달라고 총무과에 협조 요청', '민원 답변': '예 : 주차장을 밤에도 열어 달라는 민원. 안전 때문에 어렵고, 3월에 다시 살펴볼 예정', 보도자료: '예 : 1월 8일 주민 200명과 청렴 행사를 연다는 소식' }[S.form]; const fg = formGuide(S.form); general.textContent = fg; general.hidden = !fg;
      t.disabled = !store.can('jobs'); go.disabled = t.disabled || !S.who; go.textContent = S.who ? M.NAME[S.who] + '에게 맡기기' : '맡기기'; const rows = J.all(); info.textContent = waitText('jobs') || (rows.length ? '' : msg ? '기존에 저장된 맡긴 일이 있으면 여기에서 열어볼 수 있어요.' : '맡기면 비서가 결과를 보고해요. 고칠 점을 적어 다시 시키거나 승인하면 돼요.');
      const line = j => { const s = J.state(j); return el('li', {}, el('button', { type: 'button', className: 'note job', onclick: () => { S.view = j.id; live.draw(); } }, el('img', { src: `./${j.who}.png`, alt: '' }), el('b', { textContent: j.text }), el('small', {}, `${M.NAME[j.who]}, ${j.form && j.form != '글' ? j.form + ', ' : ''}`, el('span', { className: 'st ' + s, textContent: WORD[s] }), J.reports(j) > 1 ? `, 보고 ${J.reports(j)}번` : ''))); };
      list.replaceChildren(...[['확인할 보고', ['report']], ['일하는 중', ['work', 'stuck']], ['승인한 일', ['ok']]].flatMap(([n, ss]) => { const mine = rows.filter(j => ss.includes(J.state(j))); return mine.length ? [el('h3', { textContent: `${n} ${mine.length}개` }), el('ul', {}, ...mine.map(line))] : []; }), ...moreBtn('jobs'));
    };
  }
  const P = window.papers, report = (l, form) => { const [body, ask] = P.split(l.text); return [form && form != '글' || P.hasTable(body) ? P.view(body, form) : el('p', { textContent: body }), ...(ask ? [el('small', { className: 'ask', textContent: ask })] : []), ...(l.fixed ? [el('small', { className: 'ask', textContent: '표의 합계가 틀려서 오피스가 다시 계산했어요.' })] : [])]; };
  // every answer of an AI is a draft until 찌닝 approves it. Shown on the screen only, so the files stay clean
  const draftTag = t => el('small', { className: 'draft', textContent: `미확인·초안, 확인 기준일 : ${date(new Date(t))}` });
  // 표기 점검 : shown before the files. It points out, and leaves the choice to 찌닝. Everything happens on this device
  const REGISTERED_TPL = '등록된 서식 기준으로 작성해요.';
  const GENERAL = '이 모양은 법령과 국립국어원 자료를 보고 만든 일반 서식이에요. 우리 기관 서식이 따로 있으면 그쪽에 맞춰 주세요.';
  const formGuide = form => P.hasTemplate?.(form) ? REGISTERED_TPL : P.own3(form) ? GENERAL : '';
  function proofBox(toFix) {
    const head = el('summary'), inner = el('div'), box = el('details', { className: 'proof' }, head, inner); let was = '';
    box.fill = (text, form, canFix) => {
      const [body] = P.split(text), key = JSON.stringify([body, form, canFix, window.shield.get()]); if (key == was) return; was = key; const own = window.shield.scan(body), list = window.shield.polish(body, form), n = list.length, SRC = window.shield.SRC, used = [...new Set(list.map(f => f.src))].filter(k => SRC[k][1]);
      box.open = P.own3(form) && n > 0; box.className = 'proof' + (n || own.length ? ' some' : ''); head.textContent = `받기 전 점검 : ${[...(n ? [`표기 ${n}곳`] : []), ...(own.length ? [`개인정보 ${own.length}곳`] : [])].join(', ') || '걸린 곳이 없어요'}`;
      const li = (kind, a, to, why) => el('li', {}, el('i', { textContent: kind }), el('p', {}, el('b', { textContent: a }), ...(to ? [' → ', el('b', { className: 'to', textContent: to })] : []), el('small', { textContent: why })));
      inner.replaceChildren(...(n || own.length ? [el('ul', {}, ...own.slice(0, 10).map(f => li('개인정보', f.text, '', `${f.kind}, 파일에 그대로 들어가요`)), ...list.slice(0, 40).map(f => li(f.kind, f.text, f.to, f.why)))] : []), ...(n > 40 ? [small(`그 밖에 ${n - 40}곳이 더 있어요.`)] : []), ...(n && canFix ? [btn('고칠 점에 옮겨 적기', () => toFix('표기를 이렇게 고쳐 줘.\n' + list.slice(0, 40).map(f => `- ${f.text}${f.to ? ' → ' + f.to : ''} (${f.why})`).join('\n')))] : []),
        small('이 기기에서 정해진 규칙으로만 찾아요. AI에게 보내지 않아요. 놓치거나 잘못 짚을 수 있고, 고치지 않아도 파일은 받을 수 있어요.'), ...(used.length ? [small('근거 : ', ...used.flatMap((k, i) => [i ? ', ' : '', link(encodeURI(decodeURI(SRC[k][1])), SRC[k][0])]))] : []));
    };
    return box;
  }
  const intoFix = (field, key) => text => { field.value = S[key] = (field.value.trim() ? field.value.trim() + '\n' : '') + text; field.scrollIntoView({ block: 'center' }); field.focus({ preventScroll: true }); };
  function oneJob(box, id) {
    const fbar = fontBar(() => live?.draw());
    const files = ['엑셀', 'PDF', '한글'].map(k => { const b = btn(k, async () => { const j = store.get('jobs', id); for (const x of files) x.disabled = true; told.textContent = k == '엑셀' ? '' : k + ' 파일을 만드는 중이에요…'; told.textContent = await P.save(k, J.last(j).text, j.text, j.form); for (const x of files) x.disabled = false; }); return b; }), told = small(), take = el('div', { className: 'take' }, el('b', { textContent: '파일로 받기' }), fbar, el('div', { className: 'row' }, ...files), told); told.role = 'status';
    const title = el('h3'), ul = el('ul'), info = el('p', { className: 'empty', role: 'status' }), stamp = el('p', { className: 'stamp', textContent: '승인' }), yes = btn('승인하기', () => { J.approve(id, true); }, 'btn hot'), undo = btn('승인 취소', () => J.approve(id, false)), copy = btn('결과 복사하기', async () => { const text = P.plain(P.split(J.last(store.get('jobs', id)).text)[0], store.get('jobs', id).form); try { await navigator.clipboard.writeText(text); copy.textContent = '복사했어요'; } catch { getSelection().selectAllChildren(ul.lastChild.querySelector('.words').firstChild); copy.textContent = '글을 길게 눌러 복사해 주세요'; } });
    if (S.fixing != id) { S.fixing = id; S.fix = ''; } const fix = area('job-fix', '고칠 점을 적어 주세요', 'fix'), back = btn('다시 시키기', () => { const text = fix.value.trim(); if (!text) return fix.focus(); guard(text, fix, (x, ok) => { if (J.again(id, x, ok)) fix.value = S.fix = ''; }); }), form = el('div', { className: 'fix' }, fix, back), more = btn('이어서 시키기', () => J.again(id), 'btn hot'), tools = el('div', { className: 'row wrap' }, yes, undo, copy, more), gone = btn('이 일 지우기', () => { const j = store.get('jobs', id); J.run.get(id)?.stop(); S.view = ''; remove('jobs', { id, ...j }, j.text); live.draw(); });
    const proof = proofBox(intoFix(fix, 'fix')), jobGuide = formGuide(store.get('jobs', id)?.form); box.append(btn('‹ 목록으로', () => { S.view = ''; live.draw(); }), title, ul, info, stamp, tools, proof, take, ...(jobGuide ? [small(jobGuide)] : []), form, el('div', { className: 'row wrap' }, gone)); let seen = 0;
    return why => {
      const j = store.get('jobs', id), now = J.run.get(id); if (!j) return; if (why == 'text') { if (now && ul.lastChild) ul.lastChild.querySelector('p').textContent = now.text || '일하는 중이에요…'; return; }
      const s = J.state({ id, ...j }); let n = 0; title.textContent = M.NAME[j.who] + '에게 맡긴 일'; fbar.draw();
      ul.replaceChildren(row('me', j.text, at(j.at)), ...j.log.map(l => l.by == 'me' ? row('me', l.text, `고칠 점, ${at(l.at)}`) : row(l.by, null, `${++n}번째 보고, ${at(l.at)}`, ...(j.ok ? [] : [draftTag(l.at)]), ...report(l, j.form))), ...(now ? [row(j.who, now.text || '일하는 중이에요…', '', btn('멈추기', () => now.stop()))] : []));
      info.textContent = J.errors.get(id) ?? (now ? '끝날 때까지 이 화면을 열어 두세요. 다른 방에 다녀와도 괜찮아요.' : !J.ready(j.who) ? `${M.NAME[j.who]}은(는) 아직 연결 전이에요. 기존 보고는 그대로 열람하고 파일로 받을 수 있어요.` : s == 'stuck' ? '오피스가 닫혀서 일이 멈췄어요. 이어서 시켜 주세요.' : ''); stamp.hidden = undo.hidden = s != 'ok'; yes.hidden = form.hidden = s != 'report'; copy.hidden = !['report', 'ok'].includes(s); proof.hidden = copy.hidden; if (!proof.hidden) proof.fill(J.last(j).text, j.form, s == 'report'); take.hidden = copy.hidden || !P.canSave(); if (!take.hidden) files[0].hidden = !P.hasTable(J.last(j).text); more.hidden = s != 'stuck'; for (const b of [yes, undo, gone, back]) b.disabled = !store.can('jobs'); back.disabled ||= !J.ready(j.who); more.disabled ||= !J.ready(j.who); if (j.log.length != seen) { told.textContent = ''; copy.textContent = '결과 복사하기'; if (j.log.length > 1) setTimeout(() => ul.lastChild?.scrollIntoView({ block: 'start' })); seen = j.log.length; }
    };
  }
  // ---- 함께 만들기 : split one piece of work between the AIs, get one report back
  const G = window.team, stepText = (step, who = G.lead?.() || 'claude') => { const n = M.NAME[who] || 'AI'; return { law: '법령 도구가 되는지 먼저 확인하는 중이에요.', parts: '각자 맡은 부분을 쓰는 중이에요.', draft: `${n}가 하나로 합치는 중이에요.`, review: '초안을 검토하는 중이에요.', final: `${n}가 검토 의견을 반영하는 중이에요.`, fix: `${n}가 고치는 중이에요.` }[step] ?? ''; }, TWORD = { work: '만드는 중', report: '다 됐어요', stuck: '멈춰 있어요', ok: '승인했어요' };
  function crew(box) {
    let was = null, draw; return why => { if (S.view && store.can('team') && !store.get('team', S.view)) S.view = ''; if (was !== S.view) { was = S.view; box.replaceChildren(); $('body').scrollTop = 0; draw = S.view ? oneTeam(box, S.view) : teamList(box); } draw(why); };
  }
  function teamList(box) {
    const ext = el('div', { className: 'banner', hidden: true }), t = area('team-new', '함께 만들 일', 'plan'), go = btn('함께 만들기', () => { const text = t.value.trim(); if (!text) return t.focus(); const part = G.roles().list.find(r => window.shield.stop ? window.shield.stop(r.part) : window.shield.scan(r.part).length); if (part) return say('맡은 부분의 이름에 보내면 안 되는 말이 있어요 : ' + part.part); guard(text, t, (x, ok) => { const id = G.give(x, ok, S.teamForm); if (id) { t.value = S.plan = ''; S.view = id; live.draw(); } }); }, 'btn hot wide'), info = el('p', { className: 'empty', role: 'status' }), list = el('div'), who = el('div'), fold = el('details', { className: 'roles', open: !!S.roles }, el('summary', { textContent: '누가 무엇을 맡을까요?' }), who); fold.ontoggle = () => S.roles = fold.open; t.placeholder = '예 : 3월에 주민 200명쯤 오는 야외 청렴 행사를 하려고 해. 예산은 300만 원';
    const kind = el('div'), general = small(); S.teamForm ??= '업무보고'; const pick = () => { kind.replaceChildren(chips(J.DOCS ?? ['업무보고'], S.teamForm, f => { S.teamForm = f; pick(); })); kind.firstChild.classList.add('four'); const fg = formGuide(S.teamForm); general.textContent = fg; general.hidden = !fg; }; pick();
    box.append(ext, el('h3', { textContent: '무엇을 함께 만들까요?' }), kind, general, t, fold, go, small('비서들이 서로의 답을 보지 않고 맡은 부분만 쓴 다음, 고른 모양의 문서 하나로 합쳐요. 연결 전인 비서 역할은 연결된 비서가 자동으로 이어받아 진행해요. 내부 자료나 개인 정보는 넣지 마세요.'), info, list, templateBox(f => { S.teamForm = f; pick(); }), mineBox()); let drawn = '', filling = false;
    const people = () => {
      const r = G.roles(), save = () => G.setRoles(r), leadWho = G.lead?.() || 'claude';
      const lines = r.list.map((x, i) => {
        const n = el('input', { type: 'text', value: x.part, ariaLabel: `${i + 1}번째 맡을 부분`, placeholder: '맡을 부분', maxLength: 60 });
        n.onchange = () => { x.part = n.value.trim(); save(); };
        const lockLaw = G.kind(x.part) == 'law' && M.hasTools?.() && J.ready('claude');
        return el('div', { className: 'role' }, n, Object.assign(choose(G.WHO.map(w => [w, J.ready(w) ? M.NAME[w] : `${M.NAME[w]} (연결 전)`]), lockLaw ? 'claude' : x.who, `${x.part || i + 1 + '번째 부분'} 맡을 비서`, v => { x.who = v; save(); }), { disabled: lockLaw }), cross(`${x.part} 빼기`, () => { r.list.splice(i, 1); save(); }));
      });
      const p = el('input', { type: 'checkbox', checked: r.pickle }); p.onchange = () => { r.pickle = p.checked; save(); };
      const mu = el('input', { type: 'checkbox', checked: r.muse }); mu.onchange = () => { r.muse = mu.checked; save(); };
      const rev = ['gpt', 'gemini', 'claude'].find(w => w != leadWho && J.ready(w));
      const roleGuide = M.hasTools?.() && J.ready('claude')
        ? '합치기는 클로드, 검토는 챗GPT가 해요. 이름에 "법"이나 "규정"이 있으면 꼭 클로드가 맡고, 시작하기 전에 법령 도구부터 확인해요. "사례"가 있고 클로드가 맡으면 웹을 찾아보고 써요.'
        : `지금은 ${M.NAME[leadWho]}가 하나로 합치고${rev ? `, ${M.NAME[rev]}가 빠진 점을 검토해요` : ''}. 연결 전인 비서가 맡은 부분은 ${M.NAME[leadWho]}가 이어받아 작성해요.`;
      who.replaceChildren(...lines, el('div', { className: 'row wrap' }, Object.assign(btn('+ 부분 추가', () => { r.list.push({ part: '새 부분', who: leadWho }); save(); }), { disabled: r.list.length > 7 }), btn('처음 역할로', () => { G.setRoles({ list: G.ROLES.map(x => ({ ...x })), pickle: true, muse: true }); })), el('label', { className: 'pk' }, p, el('span', { textContent: '피클 바통 터치 (일정·연락 확인 / 노션 연동 시 자동 요청)' })), el('label', { className: 'pk' }, mu, el('span', { textContent: '뮤즈 바통 터치 (웹 최신 가격·견적·장소 조사)' })), small(roleGuide));
    };
    return why => {
      if (why == 'text') return; if (filling) return; const msg = aiNotice(); ext.hidden = !msg; ext.textContent = msg;
      let r; while ((r = JSON.stringify([G.roles(), store.can('home'), M.S.claude, M.S.gemini, M.S.gpt])) != drawn) { drawn = r; filling = true; people(); filling = false; for (const e of who.querySelectorAll('input,select,button')) if (!store.can('home')) e.disabled = true; }
      t.disabled = !store.can('team'); go.disabled = !G.can() || !store.can('home'); const rows = G.all(); info.textContent = waitText('team') || (msg ? '' : !G.can() ? '연결된 AI 비서가 아직 없어요. 클로드·제미나이·챗GPT 중 하나 이상이 연결되면 바로 함께 만들 수 있어요.' : ''); const line = j => { const s = G.state(j); return el('li', {}, el('button', { type: 'button', className: 'note', onclick: () => { S.view = j.id; live.draw(); } }, el('b', { textContent: j.text.slice(0, 80) }), el('small', {}, at(j.at) + ', ', el('span', { className: 'st ' + s, textContent: TWORD[s] })))); };
      list.replaceChildren(...(rows.length ? [el('h3', { textContent: `만든 것 ${rows.length}개` }), el('ul', {}, ...rows.map(line))] : []), ...moreBtn('team'));
    };
  }
  function oneTeam(box, id) {
    const fbar = fontBar(() => live?.draw());
    const files = ['한글', 'PDF', '엑셀'].map(k => btn(k, async () => { const j = store.get('team', id); for (const x of files) x.disabled = true; told.textContent = k == '엑셀' ? '' : k + ' 파일을 만드는 중이에요…'; told.textContent = await P.save(k, G.full(j), j.text, G.formOf(j)); for (const x of files) x.disabled = false; })), told = small(), take = el('div', { className: 'take' }, el('b', { textContent: '파일로 받기' }), fbar, el('div', { className: 'row' }, ...files), told); told.role = 'status';
    const mine = el('ul'), steps = el('ul', { className: 'steps' }), info = el('p', { className: 'empty', role: 'status' }), halt = btn('멈추기', () => G.run.get(id)?.stop()), go = btn('이어서 하기', () => G.again(id), 'btn hot'), out = el('div'), stamp = el('p', { className: 'stamp', textContent: '승인' }), yes = btn('승인하기', () => G.approve(id, true), 'btn hot'), undo = btn('승인 취소', () => G.approve(id, false)), write = btn('노션에 적기', () => G.note(id)), dates = el('ul'), hand = el('div', { hidden: true }), use = btn('피클 의견을 결과에 넣기', () => guard(`피클이 적은 날짜와 준비할 일을 일정과 체크리스트에 넣어 줘. 피클의 의견 : ${store.get('team', id).dates}`, null, (x, ok) => G.again(id, x, ok)));
    if (S.fixing != id) { S.fixing = id; S.fix = ''; } const fix = area('team-fix', '고칠 점을 적어 주세요', 'fix'), back = btn('고쳐 달라고 하기', () => { const text = fix.value.trim(); if (!text) return fix.focus(); guard(text, fix, (x, ok) => { if (G.again(id, x, ok)) fix.value = S.fix = ''; }); }), form = el('div', { className: 'fix' }, fix, back), proof = proofBox(intoFix(fix, 'fix')), gone = btn('지우기', () => { const j = store.get('team', id); G.run.get(id)?.stop(); S.view = ''; remove('team', { id, ...j }, j.text); live.draw(); }), raw = el('div');

    // ---- 피클 · 뮤즈 반자동 바통 터치 UI
    const baton = el('section', { className: 'baton-box', hidden: true }), batonMsg = small(); batonMsg.role = 'status';
    const batonAgents = {};
    const syncApplyBtn = () => {
      const pVal = batonAgents.pickle.res.value.trim(), mVal = batonAgents.muse.res.value.trim();
      const j = store.get('team', id), free = !!G.last(j) && !G.run.get(id) && !j?.ok;
      applyBatonBtn.disabled = !free || !G.can() || !store.can('team') || !(pVal || mVal);
    };
    const makeBatonCard = who => {
      const meta = G.BATON_META[who], chk = el('input', { type: 'checkbox' }), card = el('div', { className: 'baton-card' });
      const briefTa = el('textarea', { id: `baton-brief-${who}`, ariaLabel: `${meta.name} 실행 지시서`, placeholder: `${meta.name}에게 보낼 지시서를 적거나 자동 생성해 주세요.`, maxLength: 4000 });
      const resTa = el('textarea', { id: `baton-res-${who}`, ariaLabel: `${meta.name} 결과 붙여넣기`, placeholder: `${meta.name}가 확인해 준 결과를 여기에 붙여넣어 주세요.`, maxLength: 10000 });
      const bodyWrap = el('div'), note = small(); note.role = 'status';
      chk.onchange = () => { G.setBaton(id, who, { on: chk.checked, brief: chk.checked ? briefTa.value : '' }); live.draw(); };
      briefTa.onchange = () => G.setBaton(id, who, { brief: briefTa.value });
      resTa.oninput = syncApplyBtn;
      resTa.onchange = () => G.setBaton(id, who, { result: resTa.value });
      const regen = btn('지시서 다시 만들기', () => {
        const j = store.get('team', id); if (!j) return;
        const fresh = G.buildBatonBriefs(j)[who];
        briefTa.value = fresh; G.setBaton(id, who, { on: true, brief: fresh }); note.textContent = '초안 기준으로 지시서를 새로 만들었어요.';
      });
      const copyOpen = btn(`지시서 복사 + ${meta.name} 열기`, () => {
        const text = briefTa.value.trim();
        if (!text) { note.textContent = '보낼 지시서가 비어 있어요.'; return briefTa.focus(); }
        guard(text, briefTa, async safeText => {
          let copied = false;
          try { await navigator.clipboard.writeText(safeText); copied = true; } catch {
            try { briefTa.select(); copied = document.execCommand('copy'); } catch { /* ignore */ }
          }
          const url = window.facts?.HOMES?.[who];
          if (url) window.open(url, '_blank', 'noopener,noreferrer');
          note.textContent = copied ? `지시서를 복사하고 ${meta.name}를 열었어요.` : `${meta.name}를 열었어요. 위 지시서를 직접 복사해 붙여넣어 주세요.`;
        });
      }, 'btn hot wide');
      let sendNotion = null, pStatusBar = null, sendingNotion = false;
      if (who == 'pickle') {
        pStatusBar = el('div', { className: 'pickle-bar', hidden: true });
        sendNotion = btn('노션으로 피클에 요청 보내기', () => {
          const text = briefTa.value.trim();
          if (!text) { note.textContent = '보낼 지시서가 비어 있어요.'; return briefTa.focus(); }
          guard(text, briefTa, async (safeText, ok) => {
            if (sendingNotion) return;
            sendingNotion = true; sendNotion.disabled = true; note.textContent = '피클 노션 우체통에 요청을 보내는 중이에요…';
            const res = await G.sendPickle(id, safeText, ok);
            sendingNotion = false;
            note.textContent = res?.ok ? '피클 노션 우체통에 요청을 보냈어요. 최대 5분 안에 결과가 자동으로 들어와요.' : (res?.error || '요청을 보내지 못했어요.');
            live.draw();
          });
        }, 'btn hot wide');
        sendNotion.hidden = true;
      }
      const icon = who == 'pickle' ? el('img', { src: './pickle.png', alt: '' }) : el('span', { className: 'baton-ico', textContent: 'M', ariaHidden: 'true' });
      bodyWrap.append(
        el('label', { className: 'blbl', htmlFor: briefTa.id, textContent: `${meta.name} 지시서 (필요시 수정 가능)` }),
        briefTa,
        el('div', { className: 'row wrap', style: 'margin:0 0 6px' }, ...(sendNotion ? [sendNotion] : []), copyOpen, regen),
        ...(pStatusBar ? [pStatusBar] : []),
        note,
        el('label', { className: 'blbl', htmlFor: resTa.id, textContent: `${meta.name} 결과 붙여넣기` }),
        resTa
      );
      card.append(
        el('div', { className: 'baton-head' }, icon, el('div', {}, el('b', { textContent: `${meta.name} (${meta.role})` }), el('small', { textContent: meta.desc })), el('label', {}, chk, '사용')),
        bodyWrap
      );
      batonAgents[who] = { card, chk, bodyWrap, brief: briefTa, res: resTa, copyOpen, sendNotion, pStatusBar, regen, note };
      return card;
    };
    const applyBatonBtn = btn('결과 반영해 최종 문서 완성', () => {
      const pRes = batonAgents.pickle.res.value.trim(), mRes = batonAgents.muse.res.value.trim();
      if (!pRes && !mRes) { batonMsg.textContent = '피클 또는 뮤즈 결과를 하나 이상 붙여넣어 주세요.'; return; }
      const combined = [pRes, mRes].filter(Boolean).join('\n\n');
      guard(combined, pRes ? batonAgents.pickle.res : batonAgents.muse.res, (_, ok) => {
        if (G.applyBaton(id, { pickle: pRes, muse: mRes }, ok)) batonMsg.textContent = '피클·뮤즈 결과를 반영해 최종 문서를 작성하고 있어요…';
      });
    }, 'btn hot wide');
    applyBatonBtn.id = 'baton-apply';
    baton.append(
      el('h3', { textContent: '바통 터치 협업 (피클 · 뮤즈)' }),
      small('초안을 바탕으로 외부 에이전트에게 확인할 지시서를 자동 생성했어요. 지시서를 복사해 피클·뮤즈에 붙여넣고, 돌아온 결과를 아래에 넣어 최종 문서를 완성해 보세요.'),
      el('div', { className: 'baton-cards' }, makeBatonCard('pickle'), makeBatonCard('muse')),
      applyBatonBtn,
      batonMsg
    );

    const teamGuide = formGuide(G.formOf(store.get('team', id)));
    box.append(btn('‹ 목록으로', () => { S.view = ''; live.draw(); }), mine, steps, info, el('div', { className: 'row wrap' }, halt, go), out, stamp, el('div', { className: 'row wrap' }, yes, undo, write), proof, take, ...(teamGuide ? [small(teamGuide)] : []), dates, hand, use, baton, form, raw, el('div', { className: 'row wrap' }, gone)); let shown = '', older = '';
    return why => {
      const j = store.get('team', id), now = G.run.get(id); if (!j) return; const leadWho = now?.lead || j.lead || G.lead?.() || 'claude';
      if (why == 'text') { const n = Object.values(now?.text ?? {}).reduce((a, t) => a + t.length, 0); if (now && n) info.textContent = `${stepText(now.step, leadWho)} 지금까지 ${n.toLocaleString()}자`; return; }
      const s = G.state({ id, ...j }), l = G.last(j), lost = G.lost(j), mark = (text, st) => el('li', { className: st }, el('b', { textContent: { done: '✓', now: '✱', no: '○' }[st] }), el('span', { textContent: text })), ended = !!l;
      mine.replaceChildren(row('me', j.text, at(j.at)));
      const order = ['law', 'parts', 'draft', 'review', 'final'], here = now ? order.indexOf(now.step) : -1, after = (k, had) => now && now.step == k ? 'now' : had && !(now && here >= 0 && here < order.indexOf(k)) ? 'done' : 'no'; steps.hidden = s == 'ok' || s == 'report' && !lost.length;
      const revWho = j.review?.who ?? now?.who ?? (['gpt', 'gemini', 'claude'].find(w => w != leadWho && J.ready(w)) || (leadWho == 'gpt' ? 'gemini' : 'gpt'));
      steps.replaceChildren(...(M.hasTools?.() && leadWho == 'claude' && j.roles.some(r => G.kind(r.part) == 'law') ? [mark('법령 도구 확인', now?.step == 'law' ? 'now' : j.lawAt ? 'done' : 'no')] : []), ...j.roles.map((r, i) => mark(`${r.part} : ${M.NAME[r.who]}`, j.got[i] ? 'done' : now?.on.has(i) ? 'now' : 'no')), mark('하나로 합치기 : ' + M.NAME[leadWho], after('draft', j.draft)), mark('빠진 점 검토 : ' + M.NAME[revWho], after('review', j.review)), mark('마무리 : ' + M.NAME[leadWho], now?.step == 'fix' ? 'now' : after('final', ended)));
      info.textContent = now ? (now.stopped ? '멈추는 중이에요.' : stepText(now.step, leadWho) + ' 끝날 때까지 이 화면을 열어 두세요.') : G.errors.get(id) ?? (s == 'stuck' && j.lawNo ? j.lawNo + ' 그래서 비서들은 아직 시작하지 않았어요.' : s == 'stuck' ? '오피스가 닫혀서 멈췄어요. 이어서 하면 남은 부분부터 해요.' : lost.length ? '빠진 부분이 있어요. 이어서 하면 채워서 다시 합쳐요.' : M.S.note && !j.noted ? M.S.note : '');
      halt.hidden = !now; halt.disabled = !!now?.stopped; go.hidden = !!now || !(s == 'stuck' || lost.length && s == 'report'); go.disabled = !G.can(); const free = ended && !now;
      fbar.draw();
      const key = JSON.stringify([l?.at, !!j.ok, j.got && Object.keys(j.got), P.getFont()]); if (key != shown) {
        shown = key; told.textContent = '';
        const lawLinks = ended && G.lawLinks ? G.lawLinks(j) : [];
        out.replaceChildren(...(ended ? [el('h3', { textContent: G.count(j) > 1 ? `결과물 (${G.count(j)}번째)` : '결과물' }), ...(j.ok ? [] : [draftTag(l.at)]), ...report({ text: G.full(j), fixed: l.fixed }, G.formOf(j)), ...(lawLinks.length ? [small('법령 원문 바로가기 : ', ...lawLinks.flatMap((x, k) => [k ? ', ' : '', link(x.url, x.label)]))] : []), ...(M.hasTools?.() && leadWho == 'claude' && j.roles.some((r, i) => G.kind(r.part) == 'law' && j.got[i] && !j.got[i].laws?.length) ? [small('이번에는 법령 도구로 읽은 원문이 없어요. 법 부분은 그대로 쓰지 마세요.')] : []), small('법과 예산은 틀릴 수 있어요. 쓰기 전에 꼭 확인해 주세요.')] : []));
      }
      stamp.hidden = undo.hidden = s != 'ok'; yes.hidden = s != 'report'; form.hidden = !free || s == 'ok'; proof.hidden = !free; if (free) proof.fill(l.text, G.formOf(j), s == 'report'); take.hidden = !free || !P.canSave(); if (!take.hidden) files[2].hidden = !P.hasTable(l.text); write.hidden = !free || j.noted == G.count(j) || M.S.notion != 'on' || M.isWriting(); for (const b of [yes, undo, gone, back, use]) b.disabled = !store.can('team'); back.disabled ||= !G.can(); use.disabled ||= !G.can();
      dates.replaceChildren(...(j.noted ? [el('li', { className: 'seen' }, small(link(M.urlOf(j), '노션에서 보기')))] : []), ...(j.dates ? [row('pickle', j.dates, '노션에 쓴 진짜 의견')] : j.asked && ended ? [row('pickle', '피클이 노션에서 날짜를 챙기면 여기에 저절로 떠요.', '')] : [])); handCard(hand, ended ? handsOfTeam(j) : []); use.hidden = !j.dates || !free || s == 'ok' || j.log.some(x => x.by == 'me' && x.text.includes(j.dates));
      baton.hidden = !free || s == 'ok';
      if (!baton.hidden) {
        const bData = G.batonOf(j);
        for (const w of ['pickle', 'muse']) {
          const ui = batonAgents[w], d = bData[w];
          ui.chk.checked = d.on;
          ui.chk.disabled = !store.can('team');
          ui.card.className = 'baton-card' + (d.on ? '' : ' off');
          ui.bodyWrap.hidden = !d.on;
          if (document.activeElement != ui.brief) ui.brief.value = d.brief;
          if (document.activeElement != ui.res) ui.res.value = d.result;
          ui.brief.disabled = ui.res.disabled = ui.copyOpen.disabled = ui.regen.disabled = !store.can('team');
          if (w == 'pickle' && ui.sendNotion && ui.pStatusBar) {
            const pOn = M.S.pickleApi == 'on', pJob = d.job, pending = ['대기', '처리중'].includes(pJob?.status);
            ui.sendNotion.hidden = !pOn;
            ui.sendNotion.disabled = !store.can('team') || M.S.pickleBusy || pending;
            ui.copyOpen.className = pOn ? 'btn' : 'btn hot wide';
            if (pOn && pending) {
              const chkBtn = btn(M.S.picklePolling ? '확인 중…' : '결과 확인', () => M.pollPickle(true), 'btn mini');
              chkBtn.disabled = M.S.picklePolling;
              ui.pStatusBar.hidden = false;
              ui.pStatusBar.replaceChildren(
                el('span', { className: 'pickle-badge', textContent: '피클 처리 중(최대 5분)' }),
                el('small', { textContent: pJob.status == '처리중' ? '피클이 답을 적는 중이에요.' : '노션 우체통에서 대기 중이에요.' }),
                chkBtn,
                ...(pJob.url ? [link(pJob.url, '노션 보기')] : [])
              );
            } else if (pOn && pJob?.status == '실패') {
              ui.pStatusBar.hidden = false;
              ui.pStatusBar.replaceChildren(
                el('small', { style: 'color:#c4245f;font-weight:700', textContent: `피클 처리 실패 : ${pJob.error || '다시 요청해 주세요.'}` })
              );
            } else {
              ui.pStatusBar.hidden = true;
            }
          }
        }
        syncApplyBtn();
      }
      const old = JSON.stringify([j.got, j.review, j.log.length]); if (old != older) {
        older = old; const fixes = j.log.filter(x => x.by == 'me');
        const lawNode = x => { const label = typeof x == 'string' ? x : x.label; const url = typeof x == 'string' ? G.lawUrl?.(x) : x.url; return url ? link(url, label) : label; };
        raw.replaceChildren(...j.roles.flatMap((r, i) => { const g = j.got[i]; return g ? [el('details', {}, el('summary', { textContent: `${r.part} (${M.NAME[r.who]})` }), P.view(g.text), ...(g.laws?.length ? [small('원문을 읽은 조문 : ', ...g.laws.flatMap((x, k) => [k ? ', ' : '', lawNode(x)]))] : []), ...(g.sources?.length ? [small('찾아본 곳 : ', ...g.sources.flatMap((x, k) => [k ? ', ' : '', link(x.url, x.title)]))] : []))] : []; }), ...(j.review ? [el('details', {}, el('summary', { textContent: `검토 의견 (${M.NAME[j.review.who]})` }), P.view(j.review.text))] : []), ...(fixes.length ? [el('details', {}, el('summary', { textContent: `내가 적은 고칠 점 ${fixes.length}개` }), el('ul', {}, ...fixes.map(x => row('me', x.text, at(x.at)))))] : []));
      }
    };
  }
  const bar = p => { const i = el('i'); i.style.width = Math.max(0, Math.min(100, p)) + '%'; return el('div', { className: 'bar' }, i); };
  const chips = (names, now, pick) => el('div', { className: 'chips' }, ...names.map(n => { const b = btn(n, () => pick(n), 'chip'); b.ariaPressed = String(n == now); return b; }));
  const pill = home => el('span', { className: home ? 'pill ours' : 'pill', textContent: home ? '홈' : '원정' });

  // ---- memo : what is in the box is kept a moment after typing stops (home/memo); 저장하기 moves it to the list below (memos)
  let memoWait = 0; const saveMemo = () => { clearTimeout(memoWait); const text = S.memo; if (text == null || !store.can('home')) return; S.memo = null; store.set('home', 'memo', { text, draft: true }); };
  for (const [t, n] of [[document, 'visibilitychange'], [window, 'pagehide']]) t.addEventListener(n, () => { if (n == 'pagehide' || document.hidden) saveMemo(); });

  // ---- timer : keeps the finishing time on this device, so it survives closing the page
  const T0 = { span: 25, left: 1500, end: 0 }, mem = { ...T0 }; try { Object.assign(mem, JSON.parse(localStorage.getItem('office-timer') ?? '{}')); } catch { /* starts fresh */ }
  const keep = () => { try { localStorage.setItem('office-timer', JSON.stringify(mem)); } catch { /* this visit only */ } };
  const date = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const study = n => { const k = date(), now = store.get('study', k)?.min ?? 0; return store.set('study', k, { min: Math.max(0, Math.min(1440, now + n)) }); };
  const secs = () => mem.end ? Math.max(0, Math.ceil((mem.end - Date.now()) / 1000)) : mem.left;
  let today = date();
  function tick() {
    if (today != date()) { today = date(); if (sheet.open) live?.draw(); } // a new day opens repeating items again
    if (mem.end && Date.now() >= mem.end) { const n = mem.span; mem.end = 0; mem.left = n * 60; keep(); say(`${n}분 집중 끝! 수고했어요.`, '공부 시간에 더하기', () => { if (!study(n)) say('아직 저장 공간이 열리지 않았어요. 자기개발에서 직접 더해 주세요.'); }); }
    if (S.tab == 'timer' && sheet.open) live?.draw(); $('clock').textContent = mem.end ? `집중 ${face()}` : ''; $('clock').hidden = !mem.end;
  }
  const face = (s = secs()) => `${String(s / 60 | 0).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`; setInterval(tick, 500);

  // ---- meeting
  const FACE = { claude: 'claude', gemini: 'gemini', gpt: 'gpt', bird: 'bird', pickle: 'pickle', me: 'jjining' };
  const row = (who, text, from, ...more) => el('li', { className: 'talk ' + who }, el('img', { src: `./${FACE[who]}.png`, alt: '' }), el('b', {}, M.NAME[who], ...(from ? [el('small', { textContent: from })] : [])), el('div', { className: 'words' }, ...(text == null ? [] : [el('p', { textContent: text })]), ...more));
  function words(m, ul, pen, opts = {}) {
    const canRetry = typeof opts.onRetry == 'function', avail = new Set(M.available?.() ?? []);
    const lastIdx = {};
    if (canRetry) m.turns.forEach((t, idx) => { if (avail.has(t.who)) lastIdx[t.who] = idx; });
    const out = m.turns.map((t, idx) => {
      const extras = [];
      if (t.who == 'me' && t.text) extras.push(btn('내 말 고치기', () => pen.open(m, 'm' + t.round)));
      const retryable = (avail.has(t.who) && (t.error || lastIdx[t.who] == idx)) || (t.who == 'pickle' && t.error && M.S.pickleApi == 'on');
      if (canRetry && retryable) {
        const rb = btn('다시 묻기', () => opts.onRetry(t.who, t.round), 'btn mini');
        rb.disabled = (t.who == 'pickle' ? !!M.S.pickleBusy : !!opts.busy) || !store.can('meetings');
        extras.push(rb);
      }
      const li = row(t.who, t.text, t.error ? (t.who == 'pickle' ? '노션 전송/처리 실패' : '응답 실패') : t.who == 'pickle' ? '노션 요청함 답변' : '', ...extras);
      if (t.error) li.classList.add('err');
      return li;
    });
    if (M.S.pickleApi == 'on' && M.isPicklePending(m)) {
      const pj = m.pickleJob || {};
      const isSending = pj.status == '전송중';
      const badgeText = isSending ? '노션 요청함 전송 중…' : '노션 요청함 전송됨 · 피클 처리 대기 (최대 5분)';
      const subText = isSending
        ? '보안 마스킹 후 노션 요청함 DB에 등록하고 있어요.'
        : pj.status == '처리중'
          ? '피클이 노션에서 답변을 작성 중이에요. 완료되면 자동으로 이 말풍선에 반영돼요.'
          : '완료되면 15초 내 또는 화면 복귀 시 자동으로 이 말풍선에 반영돼요.';
      const checkBtn = btn(M.S.picklePolling ? '확인 중…' : '결과 확인', () => M.pollPickle(true), 'btn mini');
      checkBtn.disabled = !!M.S.picklePolling || isSending;
      const bubble = el('div', { className: 'pickle-bubble' },
        el('span', { className: 'pickle-badge', textContent: badgeText }),
        el('small', { textContent: subText }),
        el('div', { className: 'pickle-actions' }, checkBtn, ...(pj.url ? [link(pj.url, '노션 보기')] : []))
      );
      const li = row('pickle', null, '노션 5분 대기 연동', bubble);
      li.classList.add('pickle-wait');
      out.push(li);
    }
    if (M.waiting(m)) out.push(row('pickle', '아직 피클이 노션에 답을 쓰지 않았어요. 피클이 쓰면 저절로 여기에 떠요. 급하면 전달 카드의 문장을 피클에게 보내 주세요.', '', Object.assign(btn(M.S.looking ? '보는 중…' : '노션 다시 읽기', M.look), { disabled: M.S.looking || M.S.notion != 'on' })));
    if (M.outside(m)) out.push(row('bird', '전달 카드의 문장을 버드에게 보내 주세요. 버드가 의견을 적으면 여기에 저절로 나타나요.', '')); ul.replaceChildren(...out);
  }
  const summary = m => { const k = Object.keys(m.sums ?? {}).sort((a, b) => a.slice(1) - b.slice(1)).at(-1); return k ? [el('h3', { textContent: '회의 정리' }), el('p', { className: 'sumup', textContent: m.sums[k] })] : []; };
  // a line that grows with what is typed. The Enter key only starts a new line : on a phone it used to send words that were still being written
  const line = (id, hint, key, max) => Object.assign(area(id, hint, key), { className: 'line', rows: 1, maxLength: max });
  function editor() { // corrects the topic or 찌닝's own words
    let id = '', key = ''; const q = el('b'), t = el('textarea', { className: 'line', id: 'pen', ariaLabel: '고칠 글' }), shut = () => { box.hidden = true; }, ok = btn('고친 대로 저장', () => { const v = t.value.trim(); if (!v) return t.focus(); guard(v, t, (x, ok) => { if (M.revise(id, key, x, ok)) shut(); }); }, 'btn hot');
    const box = el('div', { className: 'sure pen', hidden: true }, q, t, small('노션에 적힌 글도 같이 바뀌어요. 이미 나온 비서들의 답은 그대로이니, 고친 말로 다시 들으려면 저장한 뒤 "바퀴 더"를 눌러 주세요.'), el('div', { className: 'row wrap' }, ok, btn('그만두기', shut)));
    return Object.assign(box, { open(m, k) { id = m.id; key = k; q.textContent = k == 't1' ? '회의 주제 고치기' : '내 말 고치기'; t.maxLength = k == 't1' ? 300 : 1000; t.value = M.words(m, k) ?? ''; box.hidden = false; box.scrollIntoView({ block: 'center' }); t.focus(); }, check(m) { ok.disabled = !store.can('meetings'); if (m?.id != id) shut(); } });
  }
  async function trash(m) { const no = await M.drop(m); if (no) say('노션 하위 노트는 지우지 못했어요. ' + no, '다시 지우기', () => trash(m)); }
  M.on((why, x) => { if (why == 'kept') say('노션 하위 노트는 지우지 못했어요. ' + x.why, '다시 지우기', () => trash({ page: x.page })); });
  function wipe(get, after, ...beside) { // deletes a meeting, after asking once
    const no = btn('아니요', () => { open.hidden = false; sure.hidden = true; open.focus(); }), q = el('p'), says = small(), yes = btn('네, 지울게요', () => { const m = get(); if (m && m.id == sure.dataset.id) { M.leave(m.id); remove('meetings', m, m.topic, async () => { const no = await M.back(m); if (no) say('노션 하위 노트는 되살리지 못했어요. ' + no); }); after?.(); trash(m); } no.onclick(); }, 'btn hot');
    const sure = el('div', { className: 'sure', hidden: true }, q, says, el('div', { className: 'row wrap' }, yes, no)), open = btn('이 회의 지우기', () => { const m = get(); if (!m) return; sure.dataset.id = m.id; q.textContent = `'${m.topic}' 회의를 지울까요?`; says.textContent = M.alone(m) ? '노션에 만든 이 회의의 하위 노트도 함께 휴지통으로 가요.' : '이 회의는 노션의 한 페이지에 다른 회의와 같이 적혀 있어서, 노션 글은 그대로 남아요.'; open.hidden = true; sure.hidden = false; no.focus(); });
    const first = el('div', { className: 'row wrap' }, ...beside, open); return Object.assign(el('div', { className: 'wipe' }, first, sure), { check(m) { open.disabled = !store.can('meetings'); if (!sure.hidden && m?.id != sure.dataset.id) { open.hidden = false; sure.hidden = true; } } });
  }
  function copyThis(text, note, ...more) {
    const q = el('p', { className: 'quote', textContent: text }), c = btn('문장 복사하기', async () => { try { await navigator.clipboard.writeText(text); c.textContent = '복사했어요'; } catch { getSelection().selectAllChildren(q); c.textContent = '문장을 길게 눌러 복사해 주세요'; } }, 'btn hot');
    return el('div', {}, small(note), q, el('div', { className: 'row wrap' }, c), ...more);
  }
  // ---- 전달 카드 : the sentences 찌닝 has to carry to 피클 and 버드, all in one place and only while it is their turn
  const birdCall = m => { const d = M.doorOf(m); return `${d.home ?? d.url}\n지금 이 링크를 열어서 회의 내용을 읽고, "버드 의견" 칸에 네 의견을 3문장에서 5문장으로 적은 다음 "의견 보내기"를 눌러줘. 로그인은 필요 없어.`; };
  const where = m => `노션 "찌닝 오피스 AI 회의록" 페이지${m.pageName ? ` 안에 있는 "${m.pageName}" 페이지` : ''}에서`, call = m => `${where(m)} "피클 의견 ${M.mark(m, M.rounds(m))}" 제목 아래에 네 의견을 적어줘.`;
  function handsOf(m) {
    if (!m || M.S.run || M.S.busy) return []; const r = M.rounds(m), out = []; if (!M.turn(m, 'claude', r)) return out;
    if (M.S.notion == 'on' && M.waiting(m)) out.push({ who: 'pickle', text: call(m), note: '피클이 스스로 답하지 않을 때만 보내면 돼요.', href: M.urlOf(m) });
    if (M.outside(m)) out.push({ who: 'bird', text: birdCall(m), note: '링크를 가진 사람은 회의 내용을 볼 수 있으니 버드에게만 보내세요.' }); else if (M.S.relay == 'on' && !M.turn(m, 'bird', r)) out.push({ who: 'bird', m }); return out;
  }
  const handsOfTeam = j => j?.asked && !j.dates && Date.now() - j.asked < 7 * 864e5 && M.S.notion == 'on' ? [{ who: 'pickle', text: `${where(j)} "피클 의견 ${G.tag(j)}" 제목 아래에 챙길 날짜와 미리 준비할 일을 날짜 순서로 적어줘.`, note: '피클이 스스로 답하지 않을 때만 보내면 돼요.', href: M.urlOf(j) }] : [];
  function handCard(box, list, title = '전달 카드') { // drawn again only when something in it has changed, so a pressed button keeps its word
    const k = JSON.stringify(list.map(x => [x.who, x.text, x.m?.id, M.S.note])); if (box.dataset.k == k) return; box.dataset.k = k; box.hidden = !list.length; if (!list.length) return box.replaceChildren();
    box.className = 'hand'; box.replaceChildren(el('h3', { textContent: title }), el('ul', {}, ...list.map(x => { const face = [el('img', { src: `./${x.who}.png`, alt: '' }), el('b', { textContent: M.NAME[x.who] + '에게' })]; if (!x.text) return el('li', {}, ...face, btn('버드에게 보낼 문장 만들기', () => M.openDoor(x.m)));
      const q = el('p', { className: 'quote', textContent: x.text }), c = btn('문장 복사하기', async () => { try { await navigator.clipboard.writeText(x.text); c.textContent = '복사했어요'; } catch { getSelection().selectAllChildren(q); c.textContent = '문장을 길게 눌러 복사해 주세요'; } }, 'btn hot'); return el('li', {}, ...face, q, c, el('small', {}, x.note, ...(x.href ? [' ', link(x.href, '노션 열기')] : []))); })));
  }

  // ---- 내 스킬 : a card for each Claude skill 찌닝 has made. The page cannot read claude.ai's own list, so cards are written here, by 찌닝 or by Claude when asked
  const SKILL = [['name', '스킬 이름', '예 : 주간업무계획 만들기', 60], ['group', '묶음', '예 : 주간업무', 20], ['when', '언제 쓰나요', '예 : 매주 금요일', 200], ['need', '준비할 것', '예 : 서식 파일, 지난주 파일', 500], ['out', '나오는 것', '예 : 주간업무계획(한글)', 500], ['say', '부르는 말', '예 : 주간업무계획 만들어 줘', 500], ['note', '메모', '알아 둘 점', 1000]];
  const groupOf = r => r.group?.trim() || '그 밖';
  function shelf(box) {
    let was = null, draw; return () => { if (S.view && !['new', 'paste'].includes(S.view) && store.can('skills') && !store.get('skills', S.view)) S.view = ''; const now = S.view + (S.card ? '+' : ''); if (was !== now) { was = now; box.replaceChildren(); $('body').scrollTop = 0; draw = !S.view ? skillList(box) : S.view == 'paste' ? skillPaste(box) : S.card ? skillForm(box) : oneSkill(box, S.view); } draw(); };
  }
  const goSkill = (view, card = null) => { S.view = view; S.card = card; live.draw(); };
  function skillList(box) {
    const q = el('input', { type: 'text', id: 'skill-find', placeholder: '스킬 찾기', ariaLabel: '스킬 찾기', maxLength: 60, autocomplete: 'off', value: S.find ?? '' }), plus = btn('추가', () => goSkill('new', {}), 'btn hot'), many = btn('붙여넣어 한 번에 정리', () => goSkill('paste', {}), 'btn wide'), info = el('p', { className: 'empty', role: 'status' }), out = el('div'); q.oninput = () => { S.find = q.value; live.draw(); };
    box.append(el('div', { className: 'row' }, q, plus), many, info, out);
    return () => {
      const all = store.all('skills'), key = q.value.trim().toLowerCase().split(/\s+/), rows = all.filter(r => { const t = SKILL.map(([k]) => r[k] ?? '').join(' ').toLowerCase(); return key.every(k => t.includes(k)); }), groups = [...new Set(all.map(groupOf))]; many.disabled = plus.disabled = !store.can('skills');
      info.textContent = waitText('skills') || (!all.length ? '아직 적어 둔 스킬이 없어요. 추가를 눌러 적어 보세요.' : rows.length ? '' : '찾는 스킬이 없어요. 다른 말로 찾아 보세요.');
      out.replaceChildren(...groups.flatMap(g => { const mine = rows.filter(r => groupOf(r) == g); return mine.length ? [el('h3', { textContent: `${g} ${mine.length}개` }), el('ul', {}, ...mine.map(r => el('li', {}, el('button', { type: 'button', className: 'note skill', onclick: () => goSkill(r.id) }, el('b', { textContent: r.name }), ...[['when', '언제'], ['need', '준비'], ['out', '결과']].filter(([k]) => r[k]).map(([k, n]) => el('small', { textContent: `${n} : ${r[k]}` })))))) ] : []; }));
    };
  }
  function oneSkill(box, id) {
    const title = el('h3'), body = el('div'), fix = btn('고치기', () => goSkill(id, { ...store.get('skills', id) })), gone = btn('지우기', () => { const r = store.get('skills', id); S.view = ''; remove('skills', { id, ...r }, r.name); live.draw(); });
    box.append(btn('‹ 목록으로', () => goSkill('')), title, body, el('div', { className: 'row wrap' }, fix, gone), small('여기서 지워도 클로드에 있는 진짜 스킬은 그대로예요.'));
    return () => { const r = store.get('skills', id); if (!r) return; title.textContent = r.name; fix.disabled = gone.disabled = !store.can('skills');
      body.replaceChildren(...(r.say ? [copyThis(r.say, '클로드 새 대화에 이 문장을 보내면 돼요.')] : []), el('dl', {}, ...SKILL.filter(([k]) => !['name', 'say'].includes(k) && r[k]).flatMap(([k, n]) => [el('dt', { textContent: n }), el('dd', { textContent: r[k] })]), ...(r.code ? [el('dt', { textContent: '클로드 안의 이름' }), el('dd', { textContent: r.code })] : []), ...(r.fixed ? [el('dt', { textContent: '스킬을 마지막으로 고친 날' }), el('dd', { textContent: r.fixed })] : []))); };
  }
  function skillForm(box) {
    const id = S.view, fields = SKILL.map(([k, n, hint, max]) => { const big = max > 200, i = el(big ? 'textarea' : 'input', { id: 'skill-' + k, className: big ? 'short' : '', placeholder: hint, maxLength: max, value: S.card[k] ?? '', autocomplete: 'off', ...(big ? {} : { type: 'text' }) }); i.oninput = () => S.card[k] = i.value; return el('label', { className: 'field' }, el('b', { textContent: n }), i); }), told = small(), ok = el('button', { className: 'btn hot', textContent: '저장' }), f = el('form', {}, ...fields, told, el('div', { className: 'row wrap' }, ok, btn('그만두기', () => goSkill(id == 'new' ? '' : id)))); told.role = 'status';
    f.onsubmit = e => { e.preventDefault(); const data = Object.fromEntries(SKILL.map(([k]) => [k, (S.card[k] ?? '').trim()])); if (!data.name) { told.textContent = '스킬 이름을 적어 주세요.'; return $('skill-name').focus(); } if (id == 'new') { const n = store.add('skills', data); if (n) goSkill(n); } else if (store.edit('skills', id, data)) goSkill(id); };
    box.append(el('h3', { textContent: id == 'new' ? '스킬 추가' : '스킬 고치기' }), f); return () => { ok.disabled = !store.can('skills'); };
  }

  // ---- sports : one board, 야구 and 농구, each with its games and its ticket opening times
  const clubs = s => [el('h3', { textContent: '구단별 예매 오픈' }), el('ul', {}, ...SALES[s].map(([n, g, e]) => el('li', { className: 'club' }, el('b', { textContent: n }), el('div', {}, el('span', { textContent: g }), ...(e ? [el('small', { textContent: '선예매 : ' + e })] : [])), Object.assign(link(SHOPS[s][n], '예매'), { className: 'btn', ariaLabel: n + ' 예매 페이지 열기' })))),
    small((s == '농구' ? '2026-27 시즌' : '2026 시즌') + ' 기준이고, 홈팀의 경기일에서 센 날짜예요. 대부분 정리 글에서 찾은 시간이라 예매 전에 공식 앱에서 확인해 주세요.')];
  // ---- 경기 확인 : mark only the games that moved or were called off. The ticket times and the calendar follow at once, and the lines to change in data.js are written out
  function check(w, sport) {
    const base = sport == '야구' ? BALLS : HOOPS, now = new Date(), can = store.can('games'), fixed = id => store.get('games', id), code = g => `${g.code.split(':')[0]} → ${recode(g, fixed(g.id)).split(':')[0] || '지우기'}`, ahead = base.filter(g => g.at > now || fixed(g.id)), key = g => g.at.getFullYear() * 12 + g.at.getMonth(), all = [...new Set(ahead.map(key))]; if (!all.includes(S.gamemonth)) S.gamemonth = all[0];
    w.append(el('p', {}, '공식 일정과 다른 경기만 눌러서 고쳐 주세요. 공식 일정 : ', sport == '야구' ? link('https://www.koreabaseball.com/Schedule/Schedule.aspx', 'KBO') : link('https://www.kbl.or.kr/match/schedule', 'KBL')), ...(waitText('games') ? [el('p', { className: 'empty', textContent: waitText('games') })] : []));
    if (!all.length) return w.append(el('p', { className: 'empty', textContent: '남은 경기가 없어요.' }));
    w.append(el('div', { className: 'again' }, choose(all.map(k => [k, `${Math.floor(k / 12)}년 ${k % 12 + 1}월`]), S.gamemonth, '달', k => { S.gamemonth = +k; S.fixgame = ''; live.draw(); })), el('ul', {}, ...ahead.filter(g => key(g) == S.gamemonth).map(g => {
      const c = fixed(g.id), box = el('input', { type: 'checkbox', checked: !!c || S.fixgame == g.id, disabled: !can }), text = `${day(g.at)} ${clock(g.at)} ${g.vs}${g.home ? '전' : ' 원정'}`, li = el('li', { className: 'fixgame' }, el('label', {}, box, el('span', {}, c ? el('s', { textContent: text }) : text, ...(c ? [el('b', { textContent: c.off ? '취소된 경기' : `${day(ymd(c.date))} ${c.time}` })] : []))));
      box.onchange = () => { if (c) { S.fixgame = ''; remove('games', { id: g.id, ...c }, '고친 경기'); } else S.fixgame = S.fixgame == g.id ? '' : g.id; live.draw(); };
      if (S.fixgame == g.id && !c) {
        const d = el('input', { type: 'date', id: 'game-day', value: date(g.at) }), t = timer3('game-time', '시작 시간', `${String(g.at.getHours()).padStart(2, '0')}:${String(g.at.getMinutes()).padStart(2, '0')}`), bad = el('p', { className: 'small', role: 'alert' }), put = x => { S.fixgame = ''; store.set('games', g.id, { at: Date.now(), ...x }); };
        li.append(el('div', { className: 'plan' }, el('div', { className: 'dates' }, el('label', {}, '바뀐 날짜', d), t), bad, el('div', { className: 'row wrap' }, btn('바꾸기', () => { if (!d.value || !t.field.value) return bad.textContent = '날짜와 시간을 모두 골라 주세요.'; if (d.value == date(g.at) && moment(d.value, t.field.value) - g.at == 0) return bad.textContent = '지금 적힌 날짜와 같아요.'; put({ date: d.value, time: t.field.value }); }, 'btn hot'), btn('취소된 경기', () => put({ off: true })))));
      }
      if (c && !c.off) li.append(...TICKETS.filter(s => s.game == g.id && moment(s.date, s.time) > now).map(s => el('p', { className: 'newsale' }, el('span', { textContent: `${s.kind == '블랙' || s.kind == '일반' ? s.kind + ' ' : ''}예매 ${day(ymd(s.date))} ${s.time}${s.unsure ? ' (확인 전)' : ''}` }), calBtn(calSale(s))))); return li;
    })));
    const moved = base.filter(g => fixed(g.id)); if (!moved.length) return;
    const lines = `data.js 의 ${sport == '야구' ? 'BALLS' : 'HOOPS'}\n` + moved.map(code).join('\n'), pre = el('pre', { textContent: lines }), copy = btn('고칠 내용 복사하기', async () => { try { await navigator.clipboard.writeText(lines); copy.textContent = '복사했어요'; } catch { getSelection().selectAllChildren(pre); copy.textContent = '글을 길게 눌러 복사해 주세요'; } });
    w.append(el('h3', { textContent: `바뀐 경기 ${moved.length}개` }), pre, copy, small('오피스의 일정과 예매에는 벌써 반영됐어요. 코드에도 적으려면 복사해서 Claude에게 보내 주세요. 구글 캘린더에 넣어 둔 예전 예매는 직접 지워 주세요.'));
  }
  function sport(box, games, tickets) { const w = el('div'), top = el('div'); box.append(top, w); return () => { top.replaceChildren(chips(['경기 일정', '예매', '경기 확인'], S.part, k => { S.part = k; live.draw(); $('body').scrollTop = 0; })); w.replaceChildren(); (S.part == '예매' ? tickets : S.part == '경기 확인' ? w => check(w, S.tab == 'base' ? '야구' : '농구') : games)(w); }; }

  function skillPaste(box) {
    const C = window.care, t = area('skill-paste', '스킬 목록이나 설명', 'paste'), told = small(), out = el('ul', { className: 'sorted' }), ok = btn('이대로 정리하기', () => { const p = C.plan(t.value), back = C.apply(p), n = p.rows.filter(r => r.kind == 'new').length; S.paste = ''; goSkill(''); say(`스킬 ${n}개를 더하고 정리했어요.`, '되돌리기', back); }, 'btn hot wide'); told.role = 'status'; t.maxLength = 100000; t.placeholder = '클로드의 스킬 목록이나 스킬 설명을 그대로 붙여넣어요.\n예 : 주간업무계획 : 매주 금요일에 계획서를 만들 때 사용';
    box.append(btn('‹ 목록으로', () => goSkill('')), el('h3', { textContent: '붙여넣어 한 번에 정리' }), t, told, out, ok, small('겹치는 스킬은 하나로 두고, 이미 적어 둔 글은 바꾸지 않아요. 비어 있는 칸만 채워요. 붙여넣은 글은 AI에게 보내지 않고 이 화면에서 정리해요.')); t.addEventListener('input', () => live.draw());
    return () => {
      const p = C.plan(t.value), NAME = { new: '새로', fill: '채움', same: '있음' }, count = k => p.rows.filter(r => r.kind == k).length; ok.disabled = !store.can('skills') || !count('new') && !count('fill') && !p.pairs.length;
      told.textContent = !t.value.trim() ? '' : !p.rows.length ? '스킬 이름을 찾지 못했어요. "이름 : 설명"처럼 한 줄에 하나씩 적어 주세요.' : [`새로 ${count('new')}개`, `빈칸 채움 ${count('fill')}개`, `이미 있음 ${count('same')}개`, ...(p.twice ? [`붙여넣은 글 안에서 겹친 것 ${p.twice}개`] : []), ...(p.pairs.length ? [`합칠 카드 ${p.pairs.length}쌍`] : [])].join(', ');
      out.replaceChildren(...p.rows.map(r => el('li', {}, el('i', { className: r.kind, textContent: NAME[r.kind] }), el('b', { textContent: r.name }), el('small', { textContent: r.group ?? '' }))));
    };
  }

  // ---- 인사 : 제미나이 · 챗GPT · 클로드 3개 비서 충전금·만료일·사용량 관리, 전달 카드, 내 스킬
  function careTab(box) {
    const C = window.care, hand = el('div', { hidden: true }), grid = el('div', { className: 'care-grid' }), head = el('h3'), freeWrap = el('label', { className: 'care-free', hidden: true }), freeChk = el('input', { type: 'checkbox' }), freeTxt = el('span', { textContent: '무료 한도 사용 중 (충전액 없음)' });
    freeWrap.append(freeChk, freeTxt);
    const card = el('div'), told = small(); told.role = 'status';
    const usd = el('input', { type: 'text', inputMode: 'decimal', id: 'bill-left', placeholder: '예 : 7.50', maxLength: 9, autocomplete: 'off' });
    const when = el('input', { type: 'date', id: 'bill-date', value: date(), max: date() });
    const expIn = el('input', { type: 'date', id: 'bill-end', value: C.defaultEnd(date()) });
    let expTouched = false;
    when.onchange = () => { if (!expTouched && when.value) expIn.value = C.defaultEnd(when.value); };
    expIn.onchange = () => { expTouched = true; };
    const put = el('input', { type: 'text', inputMode: 'decimal', id: 'bill-usd', placeholder: '예 : 10', maxLength: 9, autocomplete: 'off' });
    const low = el('input', { type: 'text', inputMode: 'decimal', id: 'bill-low', maxLength: 6, autocomplete: 'off' });
    const billingNote = small(), lots = el('ul'), skills = btn('', () => open('skill'), 'btn wide');
    const num = i => { const n = parseFloat(String(i.value).replace(/[$,\s달러]/g, '')); return Number.isFinite(n) && n >= 0 && n < 1e5 ? Math.round(n * 100) / 100 : null; };
    S.careWho ??= 'gpt';
    let editLotId = '';

    const activeWho = () => C.PROVIDERS.includes(S.careWho) ? S.careWho : 'gpt';
    const pickWho = w => { S.careWho = w; editLotId = ''; told.textContent = ''; live.draw(); };

    freeChk.onchange = () => {
      const w = activeWho();
      if (C.save(w, { freeMode: freeChk.checked })) {
        told.textContent = freeChk.checked ? '무료 한도 사용 중으로 표시했어요.' : '충전금 관리 모드로 전환했어요.';
      }
    };

    const ask = btn('현재 잔액 직접 맞추기', () => {
      const w = activeWho(), n = num(usd);
      if (n == null) { told.textContent = '남은 돈을 숫자로 적어 주세요.'; return usd.focus(); }
      const cur = C.bill(w);
      const patch = { checks: [...cur.checks, { at: Date.now(), usd: n }].slice(-12), ...(w == 'gemini' ? { freeMode: false } : {}) };
      if (C.save(w, patch)) { usd.value = ''; told.textContent = `${C.META[w].name} 현재 잔액을 $${n.toFixed(2)}로 맞췄어요.`; }
    }, 'btn hot');

    const add = btn('충전 추가', () => {
      const w = activeWho(), n = num(put);
      if (!n) { told.textContent = '충전한 금액을 숫자로 적어 주세요.'; return put.focus(); }
      if (!/^\d{4}-\d\d-\d\d$/.test(when.value) || when.value > date()) { told.textContent = '충전한 날을 골라 주세요.'; return when.focus(); }
      const endVal = /^\d{4}-\d\d-\d\d$/.test(expIn.value) ? expIn.value : C.defaultEnd(when.value);
      const cur = C.bill(w);
      const patch = {
        charges: [...cur.charges, { id: Date.now().toString(36), at: Date.now(), date: when.value, end: endVal, usd: n }],
        ...(w == 'gemini' ? { freeMode: false } : {})
      };
      if (C.save(w, patch)) {
        put.value = ''; expTouched = false; expIn.value = C.defaultEnd(when.value || date());
        told.textContent = `${C.META[w].name} 충전 기록($${n.toFixed(2)})을 저장했어요.`;
      }
    }, 'btn hot');

    low.onchange = () => {
      const w = activeWho(), n = num(low);
      if (n != null) { C.save(w, { low: n }); told.textContent = `${C.META[w].name} 경고 기준액을 $${n.toFixed(2)}로 저장했어요.`; live.draw(); }
    };

    const details = el('details', { className: 'mine', open: true },
      el('summary', { textContent: '충전액 · 충전일 · 만료일 · 경고 기준액 관리' }),
      el('div', { className: 'two' }, el('label', {}, '충전액 (달러)', put), el('label', {}, '충전일', when), el('label', {}, '만료일 (기본 +1년)', expIn), add),
      lots,
      el('div', { className: 'two' }, el('label', {}, '경고 기준액 (달러 이하 시 알림)', low)),
      small('만료일은 충전일 기준 +1년이 기본이며 직접 바꿀 수 있어요. 세 비서 중 하나라도 기준액 이하이거나 만료 30일 이내면 AI 회의 버튼에 !로 알려 줘요.')
    );

    box.append(
      hand,
      el('h3', { textContent: 'AI 비서 충전금 · 사용량' }),
      grid,
      head,
      freeWrap,
      card,
      told,
      el('div', { className: 'two' }, el('label', {}, '콘솔 실제 잔액 (달러)', usd), ask),
      billingNote,
      details,
      el('h3', { textContent: '내 스킬' }),
      skills
    );

    return why => {
      if (why == 'text') return;
      const can = store.can('home'), w = activeWho(), meta = C.META[w], m = C.money(w), n = C.newsOf(w);
      const j = G.all().find(x => handsOfTeam(x).length), mt = M.latest();
      handCard(hand, [...(mt && Date.now() - mt.at < 7 * 864e5 ? handsOf(mt) : []), ...handsOfTeam(j)]);
      for (const x of [usd, when, expIn, put, low, ask, add, freeChk]) x.disabled = !can;

      // 3-provider summary cards
      grid.replaceChildren(...C.PROVIDERS.map(k => {
        const km = C.money(k), kn = C.newsOf(k);
        const val = km.freeActive ? '무료 한도' : km.left != null ? `${km.sure ? '' : '약 '}$${km.left.toFixed(2)}` : '미등록';
        const sub = kn ? kn.short.replace(C.META[k].name + ' ', '') : (km.usageCalls ? `호출 ${km.usageCalls}회` : (k == 'gemini' && km.freeActive ? '충전액 없음' : `기준 $${km.low}`));
        const c = el('button', { type: 'button', className: 'care-card' + (kn ? ' ' + kn.kind : ''), onclick: () => pickWho(k) },
          el('b', { textContent: C.META[k].name }),
          el('span', { textContent: val }),
          el('small', { textContent: sub })
        );
        c.ariaPressed = String(k == w);
        return c;
      }));

      head.textContent = `${meta.name} 충전금 · 사용량`;
      freeWrap.hidden = !meta.freeSupport;
      freeChk.checked = !!m.freeMode;

      const next = m.lots.find(c => c.days >= 0);
      card.className = 'bill ' + (n?.kind ?? '');
      const lines = [];
      if (!can) {
        lines.push(el('p', { className: 'empty', textContent: waitText('home') }));
      } else {
        if (n) lines.push(el('b', { textContent: n.text }));
        if (m.freeActive) {
          lines.push(el('strong', { textContent: '무료 한도 사용 중' }));
          lines.push(small('충전액 없음 · 무료 한도로 쓰는 중이라 잔액 부족 경고를 띄우지 않아요. 유료 충전금을 쓰기 시작하면 위 체크를 끄거나 충전액을 추가해 주세요.'));
        } else {
          lines.push(el('strong', { textContent: m.left == null ? '추정 잔액 : 아직 몰라요' : `추정 잔액 : ${m.sure ? '' : '약 '}$${m.left.toFixed(2)}` }));
          if (m.at) {
            const baseLabel = m.fromCharges ? '충전 기록 합계' : `${at(m.at)}에 맞춘 잔액`;
            const dedLabel = m.since
              ? `에서 이후 ${m.since}회 사용${m.sinceTokens ? ` (${m.sinceTokens.toLocaleString()}토큰)` : ''} 추정치 약 $${m.sinceSpent.toFixed(4)}를 뺐어요.`
              : ' 기준이에요.';
            lines.push(small(baseLabel + dedLabel));
          }
          if (m.more != null) lines.push(small(`현재 추세면 약 ${m.more.toLocaleString()}번 더 답할 수 있어요.`));
          if (next) lines.push(small(`가장 먼저 끝나는 충전금 : $${next.usd.toFixed(2)}, ${next.endStr.replace(/-/g, '.')} (${next.days}일 남음)`));
        }
        if (m.usageCalls > 0) {
          lines.push(small(`누적 API 기록 : ${m.usageCalls}회${m.totalTokens ? `, 총 ${m.totalTokens.toLocaleString()}토큰` : ''} (참고 추정 $${m.spentUsd.toFixed(4)})`));
        }
      }
      card.replaceChildren(...lines);

      billingNote.replaceChildren('실제 잔액은 ', link(meta.billingUrl, meta.billingLabel), '에서 확인하고 언제든 직접 맞출 수 있어요.');
      if (document.activeElement != low) low.value = m.low;

      lots.replaceChildren(...m.lots.map(c => {
        if (editLotId == c.id) {
          const eUsd = el('input', { type: 'text', inputMode: 'decimal', value: String(c.usd), ariaLabel: '충전액' });
          const eDate = el('input', { type: 'date', value: c.date, ariaLabel: '충전일' });
          const eEnd = el('input', { type: 'date', value: c.endStr, ariaLabel: '만료일' });
          const saveEdit = btn('저장', () => {
            const nv = num(eUsd);
            if (!nv) { told.textContent = '충전액을 숫자로 적어 주세요.'; return eUsd.focus(); }
            if (!/^\d{4}-\d\d-\d\d$/.test(eDate.value)) { told.textContent = '충전일을 확인해 주세요.'; return eDate.focus(); }
            const ne = /^\d{4}-\d\d-\d\d$/.test(eEnd.value) ? eEnd.value : C.defaultEnd(eDate.value);
            const cur = C.bill(w).charges.map(x => x.id == c.id ? { ...x, usd: nv, date: eDate.value, end: ne } : x);
            if (C.save(w, { charges: cur })) { editLotId = ''; told.textContent = '충전 기록을 고쳤어요.'; }
          }, 'btn hot');
          return el('li', { className: 'care-lot' },
            el('div', { className: 'two' }, el('label', {}, '충전액($)', eUsd), el('label', {}, '충전일', eDate), el('label', {}, '만료일', eEnd)),
            el('div', { className: 'row wrap', style: 'margin:0' }, saveEdit, btn('취소', () => { editLotId = ''; live.draw(); }))
          );
        }
        const editBtn = btn('수정', () => { editLotId = c.id; live.draw(); });
        editBtn.disabled = !can;
        const delBtn = cross(`${c.date} 충전 기록 지우기`, () => {
          const was = C.bill(w).charges;
          C.save(w, { charges: was.filter(x => x.id != c.id) });
          say('충전 기록을 지웠어요.', '되돌리기', () => C.save(w, { charges: was }));
        });
        delBtn.disabled = !can;
        return el('li', { className: 'care-lot' },
          el('div', { className: 'care-lot-top' },
            el('span', { textContent: `${c.date.replace(/-/g, '.')} · $${c.usd.toFixed(2)} · ${c.days < 0 ? '기한 만료' : `${c.endStr.replace(/-/g, '.')}까지 (D-${c.days})`}` }),
            editBtn,
            delBtn
          )
        );
      }));

      skills.textContent = `내 스킬 ${store.all('skills').length}개 보기, 붙여넣어 정리하기`;
    };
  }
  // 챗GPT / 클로드 잔액 소진 오류 감지 시 즉시 empty 타임스탬프 기록
  const dry = () => {
    const msgs = [M.S.error, M.S.note, ...J.errors.values(), ...G.errors.values()].filter(t => t && !heardDry.has(t));
    for (const t of msgs) {
      if (/충전한 돈|선불 충전금이 부족/.test(t)) { heardDry.add(t); if (store.can('home')) window.care.save('gpt', { empty: Date.now() }); }
      else if (/클로드 API 잔액이 부족/.test(t)) { heardDry.add(t); if (store.can('home')) window.care.save('claude', { empty: Date.now() }); }
    }
  }, heardDry = new Set(); for (const x of [M, J, G]) x.on(why => { if (why != 'text') dry(); });

  // ---- 올해의 숫자판 : leave that is left, hours of 상시학습, and the courses the law asks for. One document a year (home/year-2026), so a new year starts empty and the old one stays
  // Every number is typed by 찌닝. What is reached becomes a fruit on the goal tree, once : the goal has a fixed id, and it goes again when the number falls back
  const HOUR = 8, span = d => { const h = Math.round(d * HOUR * 10) / 10, a = Math.floor(h / HOUR), b = Math.round((h - a * HOUR) * 10) / 10; return [a || !b ? a + '일' : '', b ? b + '시간' : ''].filter(Boolean).join(' '); }, num = n => String(Math.round(n * 10) / 10); // 지방공무원 복무규정 제7조의2 제6항 : 8 hours are one day
  const LEAVE_DEDUCT = ['연가', '반일연가', '외출', '조퇴', '지각'], LEAVE_EXTRA = ['병가', '공가', '특별휴가', '대체휴무'];
  const LEAVE_DEF = { 연가: [1, 0], 반일연가: [0, 4], 외출: [0, 1], 조퇴: [0, 1], 지각: [0, 1], 병가: [1, 0], 공가: [1, 0], 특별휴가: [1, 0], 대체휴무: [1, 0] };
  const REACH = {
    leave: d => d.leave?.total > 0 && d.leave.left === 0 && '연가 모두 쓰기', learn: d => d.learn?.need > 0 && d.learn.done >= d.learn.need && `상시학습 ${num(d.learn.need)}시간 채우기`,
    law: d => d.law?.length > 0 && d.law.every(c => c.done) && '법정의무교육 모두 마치기'
  };
  const yearDoc = y => store.get('home', 'year-' + y) ?? {};
  function keepYear(y, part) {
    const old = yearDoc(y), next = { ...old, ...part }; if (!store.can('goal') || !store.set('home', 'year-' + y, next)) return false; let won = '';
    for (const [k, of] of Object.entries(REACH)) { const was = of(old), is = of(next), id = `year-${y}-${k}`, text = is && `${y}년 ${is}`; if (is && !was) { store.set('goal', id, { at: Date.now(), text, done: true, year: y }); won = text; } else if (!is && was) { if (store.get('goal', id)) store.del('goal', id); } else if (is && is != was) store.edit('goal', id, { text }); }
    if (won) say(`${won} : 이루었어요! 목표 나무에 열매가 열렸어요.`, '나무 보기', () => open('goal')); return won ? 'won' : true;
  }
  function yearBox(kinds) { // ['leave'] stands on top of 할 일 as one line, ['learn', 'law'] in 자기개발
    const slim = kinds.length == 1; let picked = false;
    const box = el('section', { className: 'year' + (slim ? ' slim' : '') }), title = el('h3'), years = el('div'), cells = el('div', { className: 'cells' }), pen = el('div'), bad = el('p', { className: 'small', role: 'alert' }); let which = '', y = new Date().getFullYear(), drawn = '';
    const field = (label, v, max) => { const i = el('input', { type: 'number', min: 0, max, step: 'any', inputMode: 'decimal', value: v ?? '' }); return [el('label', {}, label, i), i]; }, read = (i, max) => { const n = i.value.trim() === '' ? NaN : +i.value; return n >= 0 && n <= max ? n : (bad.textContent = `0부터 ${max}까지 숫자로 적어 주세요.`, i.focus(), null); };
    const form = (kids, save) => { const f = el('form', { className: 'two', noValidate: true }, ...kids, el('button', { className: 'btn hot', textContent: '저장' })); f.onsubmit = e => { e.preventDefault(); bad.textContent = ''; save(); }; return f; };
    const undo = (text, part) => { const old = yearDoc(y); if (keepYear(y, part) === true) { const back = Object.fromEntries(Object.keys(part).map(k => [k, old[k] ?? null])), year = y; say(text, '되돌리기', () => keepYear(year, back)); } };
    const yearLeaves = yr => store.can('leaves') ? store.all('leaves').filter(r => (r.year ?? +String(r.date ?? '').slice(0, 4)) == yr).sort((a, b) => String(b.date ?? '').localeCompare(String(a.date ?? '')) || (b.at ?? 0) - (a.at ?? 0)) : [];
    const PEN = {
      leave() {
        const v = yearDoc(y).leave ?? {}, h = v.left == null ? null : Math.round(v.left * HOUR * 10) / 10;
        const [a, all] = field('전체 (일)', v.total, 200), [b, d] = field('남은 날', h == null ? null : Math.floor(h / HOUR), 200), [c, t] = field('남은 시간', h == null ? null : Math.round((h % HOUR) * 10) / 10, 7.5);
        const [svWrap, svIn] = field('연가저축·이월 (일, 선택)', v.saved ?? '', 200);
        const addLedger = ({ entryDate, type, days, hours, note }) => {
          const yr = +entryDate.slice(0, 4) || y, totalHours = Math.round((days * HOUR + hours) * 10) / 10;
          if (!(totalHours > 0)) { bad.textContent = '사용 일수 또는 시간을 입력해 주세요.'; return false; }
          const deduct = LEAVE_DEDUCT.includes(type), deltaDays = totalHours / HOUR;
          const prevLeave = yearDoc(yr).leave;
          if (deduct) {
            if (prevLeave?.left == null) { bad.textContent = `먼저 ${yr}년 연가 일수를 적고 저장해 주세요.`; return false; }
            if (prevLeave.left * HOUR + 1e-6 < totalHours) { bad.textContent = `남은 연가가 ${span(prevLeave.left)}이에요.`; return false; }
          }
          bad.textContent = '';
          const rec = { date: entryDate, year: yr, type, deduct, days, hours, totalHours, note };
          const id = store.can('leaves') ? store.add('leaves', rec) : null;
          if (deduct) {
            const nextLeft = Math.max(0, Math.round((prevLeave.left * HOUR - totalHours) * 10) / 10 / HOUR);
            const res = keepYear(yr, { leave: { ...prevLeave, left: nextLeft } });
            if (res === true) say(`${type} ${span(deltaDays)}을 기록하고 연가에서 차감했어요.`, '되돌리기', () => { if (id) store.del('leaves', id); keepYear(yr, { leave: prevLeave }); });
          } else if (id) {
            say(`${type} ${span(deltaDays)}을 별도 이력에 기록했어요 (연가 미차감).`, '되돌리기', () => store.del('leaves', id));
          }
          return true;
        };
        const use = (n, text, type) => btn(text, () => {
          const todayD = date(), entryDate = todayD.startsWith(String(y)) ? todayD : `${y}-01-01`;
          const totalH = Math.round(n * HOUR * 10) / 10;
          addLedger({ entryDate, type, days: Math.floor(totalH / HOUR), hours: Math.round((totalH % HOUR) * 10) / 10, note: '' });
        }, 'btn');

        // 날짜별 복무·연가 이력 입력 폼
        const defDate = date().startsWith(String(y)) ? date() : `${y}-01-01`;
        const lDate = el('input', { type: 'date', value: defDate, ariaLabel: '복무 날짜' });
        const lType = el('select', { ariaLabel: '복무 유형' },
          el('optgroup', { label: '연가 차감' }, ...LEAVE_DEDUCT.map(k => el('option', { value: k, textContent: k }))),
          el('optgroup', { label: '별도 관리 (연가 미차감)' }, ...LEAVE_EXTRA.map(k => el('option', { value: k, textContent: k }))));
        const lDays = el('input', { type: 'number', min: 0, max: 60, step: 1, value: '1', ariaLabel: '사용 일' });
        const lHours = el('input', { type: 'number', min: 0, max: 7.5, step: 0.5, value: '0', ariaLabel: '사용 시간' });
        const lNote = el('input', { type: 'text', placeholder: '간단 메모 (선택)', maxLength: 80, ariaLabel: '복무 메모' });
        lType.onchange = () => { const [dd, hh] = LEAVE_DEF[lType.value] ?? [1, 0]; lDays.value = String(dd); lHours.value = String(hh); };
        const lForm = el('form', { className: 'ot-sec', noValidate: true },
          el('b', { style: 'display:block;margin-bottom:6px;font-size:15px', textContent: `${y}년 복무·연가 이력 기록` }),
          el('div', { className: 'ot-two' },
            el('label', {}, '날짜', lDate),
            el('label', {}, '유형', lType),
            el('label', {}, '일', lDays),
            el('label', {}, '시간', lHours),
            el('label', {}, '메모', lNote)),
          el('button', { className: 'btn hot', textContent: '이력 추가' }));
        lForm.onsubmit = e => {
          e.preventDefault();
          const entryDate = lDate.value, type = lType.value, dd = parseFloat(lDays.value) || 0, hh = parseFloat(lHours.value) || 0, note = lNote.value.trim();
          if (!/^\d{4}-\d\d-\d\d$/.test(entryDate)) { bad.textContent = '날짜를 골라 주세요.'; return lDate.focus(); }
          if (dd < 0 || hh < 0 || dd > 200 || hh > 24) { bad.textContent = '일·시간 값을 확인해 주세요.'; return; }
          if (addLedger({ entryDate, type, days: dd, hours: hh, note })) lNote.value = '';
        };

        // 유형별 누계(연가 차감 vs 별도 관리 분리) & 이력 목록
        const rows = yearLeaves(y);
        const deductRows = rows.filter(r => r.deduct !== false && LEAVE_DEDUCT.includes(r.type));
        const extraRows = rows.filter(r => r.deduct === false || LEAVE_EXTRA.includes(r.type));
        const deductHours = deductRows.reduce((acc, r) => acc + (r.totalHours || 0), 0);
        const extraTotals = LEAVE_EXTRA.map(k => {
          const mine = extraRows.filter(r => r.type == k), hrs = mine.reduce((acc, r) => acc + (r.totalHours || 0), 0);
          return el('span', { textContent: `${k} ${mine.length ? span(hrs / HOUR) : '0일'}` });
        });
        const summaryBox = el('div', { className: 'ot-sec' },
          el('div', { className: 'lv-sum' }, el('span', { style: 'background:#ffe3ec', textContent: `연가 차감 누계 : ${deductRows.length ? span(deductHours / HOUR) : '0일'} (${deductRows.length}건)` })),
          el('small', { textContent: '별도 관리 누계 (연가 미차감)' }),
          el('div', { className: 'lv-sum' }, ...extraTotals));

        const delRow = rec => {
          const { id, ...raw } = rec;
          store.del('leaves', id);
          const yr = rec.year ?? (+String(rec.date).slice(0, 4) || y);
          const isDeduct = rec.deduct !== false && LEAVE_DEDUCT.includes(rec.type);
          const prevLeave = yearDoc(yr).leave;
          if (isDeduct && prevLeave?.left != null) {
            const restored = Math.round((prevLeave.left * HOUR + (rec.totalHours || 0)) * 10) / 10 / HOUR;
            keepYear(yr, { leave: { ...prevLeave, left: restored } });
            say(`${rec.date} ${rec.type} 이력을 지우고 연가를 복원했어요.`, '되돌리기', () => { store.set('leaves', id, raw); keepYear(yr, { leave: prevLeave }); });
          } else {
            say(`${rec.date} ${rec.type} 이력을 지웠어요.`, '되돌리기', () => store.set('leaves', id, raw));
          }
        };
        const listEl = el('ul', { className: 'lv-list' }, ...(rows.length ? rows.map(r => {
          const isDeduct = r.deduct !== false && LEAVE_DEDUCT.includes(r.type);
          return el('li', { className: 'item', style: 'gap:6px' },
            el('span', { className: 'ot-tag' + (isDeduct ? '' : ' alt'), textContent: isDeduct ? '차감' : '별도' }),
            el('span', { style: 'flex:1;font-size:14px', textContent: `${r.date} · ${r.type} ${span((r.totalHours || 0) / HOUR)}${r.note ? ' · ' + r.note : ''}` }),
            cross(`${r.date} ${r.type} 지우기`, () => delRow(r)));
        }) : [el('li', { style: 'border:0' }, el('p', { className: 'empty', textContent: `${y}년 복무·연가 이력이 아직 없어요.` }))]));

        return [
          form([a, b, c, svWrap], () => {
            const T = read(all, 200); if (T == null) return;
            const D = d.value.trim() === '' && t.value.trim() === '' ? T : null, x = D ?? (d.value.trim() === '' ? 0 : read(d, 200)); if (x == null) return;
            const m = t.value.trim() === '' ? 0 : read(t, 7.5); if (m == null) return;
            const sv = svIn.value.trim() === '' ? null : read(svIn, 200); if (svIn.value.trim() !== '' && sv == null) return;
            const nextLeave = { total: T, left: Math.round((x + m / HOUR) * HOUR * 10) / 10 / HOUR, ...(sv != null ? { saved: Math.round(sv * HOUR * 10) / 10 / HOUR } : {}) };
            keepYear(y, { leave: nextLeave }) === true && say('저장했어요.');
          }),
          el('div', { className: 'row' }, use(1, '하루 씀', '연가'), use(.5, '반일 씀', '반일연가'), use(1 / HOUR, '1시간 씀', '외출')),
          small('남은 날을 비워 두면 전체와 같게 시작해요. 8시간을 하루로 셈하며, 연가저축(이월분)은 당해 연가와 따로 표시돼요.'),
          lForm, summaryBox, listEl
        ];
      },
      learn() {
        const v = yearDoc(y).learn ?? {}, [a, d] = field('들은 시간', v.done, 2000), [b, n] = field('올해 목표 시간', v.need, 2000), more = k => btn(`+${k}시간`, () => { const l = yearDoc(y).learn ?? {}; bad.textContent = ''; undo(`${k}시간을 더했어요.`, { learn: { ...l, done: (l.done ?? 0) + k } }); }, 'btn');
        return [form([a, b], () => { const x = d.value.trim() === '' ? 0 : read(d, 2000); if (x == null) return; const m = n.value.trim() === '' ? 0 : read(n, 2000); if (m == null) return; keepYear(y, { learn: { done: x, need: m } }) === true && say('저장했어요.'); }), el('div', { className: 'row' }, more(1), more(2), more(4)), small('목표 시간은 소속 기관에서 정한 시간을 적어 주세요.')];
      },
      law() {
        const t = el('input', { type: 'text', id: 'law-new', maxLength: 60, autocomplete: 'off' }), [b, h] = field('시간', null, 200); h.id = 'law-hours'; const ul = el('ul'), rows = () => yearDoc(y).law ?? [];
        ul.replaceChildren(...rows().map(r => { const c = el('input', { type: 'checkbox', checked: r.done }); c.onchange = () => keepYear(y, { law: rows().map(x => x.id == r.id ? { ...x, done: c.checked } : x) }); return el('li', { className: 'item' }, el('label', { className: r.done ? 'done' : '' }, c, el('span', { textContent: `${r.text}, ${num(r.h)}시간` })), cross(r.text + ' 지우기', () => undo(`${r.text} : 지웠어요.`, { law: rows().filter(x => x.id != r.id) }))); }));
        return [ul, form([el('label', {}, '교육 이름', t), b], () => { const text = t.value.trim(); if (!text) { bad.textContent = '교육 이름을 적어 주세요.'; return t.focus(); } const x = h.value.trim() === '' ? 0 : read(h, 200); if (x == null) return; keepYear(y, { law: [...rows(), { id: Date.now().toString(36), text, h: x, done: false }] }) && $('law-new')?.focus(); }), small('들은 교육을 누르면 그 시간이 이수시간에 더해져요. 상시학습 시간과는 따로 셈해요.')];
      }
    };
    box.append(title, years, cells, bad, pen);
    return Object.assign(box, { draw() {
      const now = new Date().getFullYear(), can = store.can('home') && store.can('goal'), kept = n => kinds.some(k => store.get('home', 'year-' + n)?.[k]); if (slim && !picked) y = !kept(now) && kept(now + 1) ? now + 1 : now; // next year's days are shown when this year's were never written
      const has = Array.from({ length: 11 }, (_, i) => now - 9 + i).filter(n => n == now || kept(n)), v = yearDoc(y), last = store.get('home', 'year-' + (y - 1)), done = (v.law ?? []).filter(c => c.done), sum = a => a.reduce((n, c) => n + c.h, 0);
      title.hidden = slim; title.textContent = `${y}년 학습`; years.replaceChildren(...(has.length > 1 && (!slim || which) ? [chips(has.slice(-3).map(n => n + '년'), y + '년', k => { y = parseInt(k); picked = true; if (!slim) which = ''; bad.textContent = ''; box.draw(); })] : []), ...(!slim && y >= now && can && last && !v.learn && !v.law && (last.learn?.need || last.law?.length) ? [btn(`${y - 1}년 목표와 교육 이름 가져오기`, () => keepYear(y, { ...(last.learn?.need ? { learn: { done: 0, need: last.learn.need } } : {}), ...(last.law?.length ? { law: last.law.map(c => ({ ...c, done: false })) } : {}) }), 'btn wide')] : []));
      const leaveSub = v.leave ? `전체 ${span(v.leave.total)}${v.leave.saved > 0 ? ` · 저축 ${span(v.leave.saved)}` : ''}` : '아직 없음';
      cells.replaceChildren(...[['leave', `${y}년 남은 연가`, v.leave ? span(v.leave.left) : '적기', leaveSub, v.leave?.total ? (1 - v.leave.left / v.leave.total) * 100 : 0], ['learn', '상시학습', v.learn ? num(v.learn.done) + '시간' : '적기', v.learn?.need ? `목표 ${num(v.learn.need)}시간` : '목표 없음', v.learn?.need ? v.learn.done / v.learn.need * 100 : 0], ['law', '법정의무교육', v.law?.length ? num(sum(done)) + '시간' : '적기', v.law?.length ? `${v.law.length}개 중 ${done.length}개` : '아직 없음', v.law?.length ? done.length / v.law.length * 100 : 0]].filter(c => kinds.includes(c[0])).map(([k, name, big, sub, p]) => {
        const b = btn('', () => { which = which == k ? '' : k; bad.textContent = ''; box.draw(); }, 'cell' + (REACH[k](v) ? ' won' : '')); b.dataset.k = k; b.disabled = !can; b.ariaExpanded = String(which == k); b.append(el('span', { textContent: name }), el('b', { textContent: big }), el('small', { textContent: sub }), bar(p)); return b;
      }));
      const is = JSON.stringify([y, which, which && v[which], which == 'leave' ? yearLeaves(y) : null]); if (is != drawn) { const at = [...pen.querySelectorAll('button, input, select')].indexOf(document.activeElement); drawn = is; pen.replaceChildren(...(which && can ? PEN[which]() : [])); if (at >= 0) pen.querySelectorAll('button, input, select')[at]?.focus(); } // a redraw for something else leaves what is being typed
    } });
  }
  // ---- 전체 백업 : the file is made and read in this browser (backup.js). Before anything is replaced a window says what would change
  function backupTab(box) {
    const B = window.backup, info = el('p', { className: 'empty', role: 'status' }), pick = el('input', { type: 'file', id: 'backup-file', hidden: true, ariaLabel: '백업 파일' }), skipMine = el('input', { type: 'checkbox', id: 'backup-skip-mine' }); let busy = false;
    const why = e => e == 'saving' ? '아직 저장하는 중이에요. 잠시 뒤에 다시 눌러 주세요.' : e == 'loading' ? '저장해 둔 내용을 아직 다 불러오지 못했어요. 잠시 뒤에 다시 눌러 주세요.' : typeof e == 'string' ? e : '';
    const lockAll = v => { busy = v; save.disabled = load.disabled = v || !!waitAll(); }, waitAll = () => Object.keys(B.NAMES).map(waitText).find(Boolean) ?? '';
    const talking = () => M.S.busy || M.S.run || M.isWriting() || J.run.size || G.run.size;
    async function down() {
      saveMemo(); lockAll(true); info.textContent = '백업 파일을 만드는 중이에요…';
      try { await downloadFile(await B.make({ excludeMine: skipMine.checked })); info.textContent = skipMine.checked ? '가림 목록을 제외하고 백업 파일을 받았어요.' : '백업 파일을 받았어요. 안전한 곳에 두세요.'; return true; }
      catch (e) { info.textContent = why(e) || (e?.code == 'declined' ? '' : e?.code == 'host_unavailable' ? '이 기기에서는 받을 수 없어요. PC에서 해 주세요.' : '파일을 받지 못했어요. 다시 눌러 주세요.'); return false; } finally { lockAll(false); }
    }
    const save = btn('전체 백업 내려받기 (.json)', down, 'btn hot wide'), load = btn('백업 파일 불러오기', () => { if (talking()) return info.textContent = 'AI 비서가 일하는 중이에요. 끝난 뒤에 불러와 주세요.'; pick.value = ''; pick.click(); }, 'btn wide');
    async function run(p) {
      lockAll(true); $('close').disabled = true; let text;
      try { const mine = await B.put(p, (n, all) => { info.textContent = `불러오는 중이에요. ${all}개 중 ${n}개. 이 화면을 닫지 마세요.`; }); S.memo = null; text = mine ? '백업을 모두 불러왔어요.' : '오피스 내용은 불러왔는데, 이 기기에 이름과 전화번호를 저장하지 못했어요.'; }
      catch (e) { text = e?.back ? '불러오지 못해서 원래대로 되돌렸어요. 잠시 뒤에 다시 해 주세요.' : '중간에 끊겼고 일부를 되돌리지 못했어요. 같은 백업 파일을 한 번 더 불러와 주세요.'; }
      $('close').disabled = false; lockAll(false); info.textContent = text;
    }
    function ask(p) { // the window before anything is replaced
      const w = $('guard'), shut = () => { w.hidden = true; }, d = new Date(p.at), lines = Object.entries(B.NAMES).filter(([k]) => p.sum[k]?.add || p.sum[k]?.change).map(([k, name]) => { const s = p.sum[k]; return [name, [s.add ? `새로 ${s.add}개` : '', s.change ? `덮어쓰기 ${s.change}개` : ''].filter(Boolean).join(', ')]; });
      if (p.mine) lines.push(['이름, 전화번호, 가릴 말', '이 기기 것을 덮어쓰기']); if (!lines.length) { info.textContent = '지금 오피스와 같은 내용이에요. 바꿀 것이 없어요.'; return; }
      w.replaceChildren(el('h3', { textContent: '백업 내용으로 덮어쓸까요?' }), small(p.at ? `${d.getFullYear()}년 ${d.getMonth() + 1}월 ${d.getDate()}일 ${d.getHours()}시 ${d.getMinutes()}분에 받은 파일이에요.` : '받은 때를 알 수 없는 파일이에요.'), el('ul', {}, ...lines.map(([a, b]) => el('li', {}, el('i', { textContent: b }), el('b', { textContent: a })))), small(`같은 항목은 백업 때의 내용으로 바뀌고, 백업한 뒤에 지운 것은 다시 생겨요.${p.only ? ` 지금 오피스에만 있는 ${p.only}개는 그대로 남아요.` : ''}`),
        el('div', { className: 'pair' }, btn('네, 불러올게요', () => { shut(); if (talking()) { info.textContent = 'AI 비서가 일하는 중이에요. 끝난 뒤에 불러와 주세요.'; return; } run(p); }, 'btn hot'), btn('지금 내용을 먼저 내려받기', async () => { shut(); if (await down()) ask(p); }), btn('그만두기', shut)));
      w.ariaLabel = '백업 불러오기 전 확인'; (sheet.open ? sheet : document.body).append(w); w.hidden = false; w.querySelector('button').focus();
    }
    pick.onchange = async () => {
      const f = pick.files[0]; if (!f || busy) return; lockAll(true); info.textContent = '파일을 살펴보는 중이에요…'; let p = null;
      try { if (f.size > 100e6) throw '파일이 너무 커요. 백업 파일이 맞는지 봐 주세요.'; p = await B.plan(B.read(await f.text())); info.textContent = ''; } catch (e) { info.textContent = (why(e) || '파일을 읽지 못했어요.') + ' 오피스는 그대로예요.'; } lockAll(false); if (p) ask(p);
    };
    box.append(el('h3', { textContent: '전체 백업 내려받기' }), small('할 일, 일정, 메모, 독서, 공부 시간, 목표 나무, 연가·복무 이력과 학습, 초과근무, AI챔피언(로드맵·프로젝트 카드), 언어(루틴·표현장), 운동(바레·러닝), 회의록, 맡긴 일, 함께 만들기, 내 스킬, 인사, 고친 경기와 이 기기에만 있는 이름, 전화번호, 가릴 말을 파일 하나에 담아요.'),
      el('label', { className: 'pk' }, skipMine, el('span', { textContent: '가림 목록(people/words) 제외하고 백업' })),
      el('p', { className: 'warnbox', textContent: '기본 백업 파일에는 이름과 전화번호가 그대로 적혀 있어요. 다른 사람이나 AI에게 보내지 말고 안전한 곳에 두세요.' }), save, info, el('h3', { textContent: '백업 파일 불러오기' }), small('파일을 고르면 무엇이 바뀌는지 먼저 보여 줘요. 누르기 전에는 아무것도 바뀌지 않아요. 파일은 이 화면에서만 읽고, AI나 노션으로 보내지 않아요.'), load, pick);
    return () => { if (busy) return; lockAll(false); if (waitAll()) info.textContent = waitAll(); else if (B.broken()) info.textContent = '지난번 불러오기가 끝나지 않았어요. 같은 백업 파일을 한 번 더 불러와 주세요.'; else if (info.dataset.w) info.textContent = ''; info.dataset.w = waitAll() ? '1' : ''; };
  }
  // a memo goes to another tab : only the box there is filled, 찌닝 presses the button. The memo itself stays
  function sendMemo(text, to) {
    const cap = { todo: 200, plan: 100, jobs: 5000 }[to], whole = (to == 'jobs' ? text : text.replace(/\s*\n\s*/g, ' ')).trim(), old = to == 'jobs' && S.order?.trim() ? S.order.trim() + '\n\n' : '', put = (old + whole).slice(0, cap);
    if (to == 'jobs') S.order = put; if (to == 'plan') { S.planText = put; S.day = S.month = S.whose = ''; } open(to); const i = $(to == 'todo' ? 'todo-new' : 'job-new'); if (to == 'todo') i.value = put; if (to != 'plan') { i.focus(); i.scrollIntoView({ block: 'nearest' }); }
    say((old + whole).length > cap ? `${cap}자까지만 옮겼어요. 확인하고 ${to == 'jobs' ? '맡기기' : '추가'}를 눌러 주세요.` : `옮겨 적었어요. 확인하고 ${to == 'jobs' ? '맡기기' : '추가'}를 눌러 주세요.`);
  }
  const T = {
    todo: ['할 일', ['todo', 'home', 'goal', 'leaves'], todos],
    plan: ['일정', ['plan', 'home', 'games'], planner],
    jobs: ['맡긴 일', ['jobs', 'meeting'], desk],
    skill: ['내 스킬', ['skills'], shelf],
    memo: ['메모', ['home', 'saving', 'memos'], box => {
      const t = el('textarea', { id: 'memo', ariaLabel: '새 메모', maxLength: 50000, placeholder: '여기에 생각나는 것을 적어요.' }), info = small(), count = el('h3'), ul = el('ul'); info.role = 'status';
      const keepIt = btn('저장하기', () => { const text = t.value.trim(); if (!text) return t.focus(); if (!store.add('memos', { text })) return; S.memo = ''; saveMemo(); t.value = ''; live.draw(); }, 'btn hot wide');
      t.oninput = () => { S.memo = t.value; clearTimeout(memoWait); memoWait = setTimeout(saveMemo, 900); }; t.onblur = saveMemo; box.append(t, keepIt, info, count, ul);
      const make = r0 => {
        const text = el('p', { className: 'words' }), when = el('small'), body = el('div'), now = () => store.get('memos', r0.id), fix = btn('고치기', () => {
          const v = el('textarea', { className: 'short', ariaLabel: '메모 고치기', maxLength: 50000, value: now().text }), shut = () => { body.replaceChildren(text, foot); };
          body.replaceChildren(v, el('div', { className: 'row' }, btn('고친 것 저장', () => { const w = v.value.trim(); if (!w) return v.focus(); if (store.edit('memos', r0.id, { text: w, fixed: Date.now() })) shut(); }, 'btn hot'), btn('그만두기', shut))); v.focus();
        }), gone = btn('지우기', () => remove('memos', { id: r0.id, ...now() }, now().text)), foot = el('div', {}, el('div', { className: 'under' }, when, fix, gone), el('div', { className: 'sends' }, ...[['todo', '할 일로 보내기'], ['plan', '일정으로 보내기'], ['jobs', '맡긴 일로 넘기기']].map(([to, name]) => btn(name, () => sendMemo(now().text, to)))));
        body.append(text, foot); const li = el('li', { className: 'kept' }, body); li.dataset.id = r0.id; return Object.assign(li, { fill(r) { text.textContent = r.text; when.textContent = r.old ? '전에 적어 둔 메모' : at(r.fixed ?? r.at) + (r.fixed ? ' 고침' : ''); fix.disabled = gone.disabled = !store.can('memos'); } });
      };
      return () => {
        const can = store.can('home') && store.can('memos'), old = store.get('home', 'memo'); t.disabled = keepIt.disabled = !can;
        // the one memo from before there was a list becomes its first entry. The old copy goes only after the new one is safely kept
        if (can && old?.text?.trim() && !old.draft && S.memo == null) { if (!store.get('memos', 'first')) return store.set('memos', 'first', { at: 1, old: true, text: old.text }); if (store.S.saving == 'saved' || store.S.saving == 'idle') return store.set('home', 'memo', { text: '', draft: true }); }
        const v = S.memo ?? (old?.draft ? old.text : '') ?? ''; if (t.value != v) t.value = v; const rows = store.all('memos').reverse(); sync(ul, rows, make); count.hidden = !rows.length; count.textContent = `저장한 메모 ${rows.length}개`;
        info.textContent = waitText('memos') || waitText('home') || (store.S.saving == 'failed' ? '아직 저장하지 못했어요.' : rows.length ? '' : '저장하기를 누르면 아래에 하나씩 쌓여요.');
      };
    }],
    timer: ['타이머', [], box => {
      const n = el('p', { className: 'big' }), b = btn('', () => { if (mem.end) { mem.left = Math.max(1, secs()); mem.end = 0; } else mem.end = Date.now() + mem.left * 1000; keep(); tick(); }, 'btn hot'), r = btn('처음으로', () => { mem.end = 0; mem.left = mem.span * 60; keep(); tick(); });
      n.id = 'tick'; box.append(chips(['10분', '25분', '50분'], mem.span + '분', k => { mem.span = parseInt(k); mem.end = 0; mem.left = mem.span * 60; keep(); open('timer'); }), n, el('div', { className: 'row center' }, b, r), small('창을 닫아도 시간은 계속 가요. 소리는 나지 않아요.'));
      return () => { n.textContent = face(); b.textContent = mem.end ? '잠깐 멈추기' : '집중 시작'; };
    }],
    meet: ['회의', ['meetings', 'meeting'], box => {
      const ext = el('div', { className: 'banner', hidden: true }), i = line('topic', '오늘의 고민이나 주제', 'topic', 300), go = el('button', { className: 'btn hot', textContent: '회의 시작' }), f = el('form', { className: 'row' }, i, go), seats = el('ul', { className: 'seats' }), info = el('p', { className: 'small', role: 'status' });
      f.onsubmit = e => { e.preventDefault(); if (i.value.trim()) guard(i.value.trim(), i, (x, ok) => { if (M.start(x, ok)) { S.topic = i.value = ''; i.blur(); } }); };
      const title = el('h3'), ul = el('ul'), flow = el('ul'), missBar = el('div', { className: 'retry-row', hidden: true }), pickleBar = el('div', { className: 'pickle-bar', hidden: true }), askPick = el('div', { className: 'ask-pick', hidden: true }), sum = el('div'), me = line('mine', '찌닝도 한마디 (비워도 돼요)', 'mine', 1000), more = el('button', { className: 'btn hot' });
      const getTarget = () => {
        const av = M.available?.() ?? [];
        if (S.askWho == 'pickle' && M.S.pickleApi == 'on') return 'pickle';
        if (S.askWho && S.askWho != 'all' && av.includes(S.askWho)) return S.askWho;
        return av.length ? 'all' : (M.S.pickleApi == 'on' ? 'pickle' : 'all');
      };
      const say2 = el('form', { className: 'row' }, me, more);
      say2.onsubmit = e => {
        e.preventDefault();
        const m = M.latest(), target = getTarget();
        if (!m) return;
        const raw = me.value.trim();
        if (target == 'pickle') {
          const checkText = raw || m.topic || '';
          guard(checkText, me, async (x, ok) => {
            const extra = raw ? x : '';
            const sent = await M.sendPickle(m, extra, ok);
            if (sent) { S.mine = me.value = ''; me.blur(); }
          });
          return;
        }
        guard(raw, me, (x, ok) => {
          const sent = target == 'all' ? M.more(m, x, ok) : M.askOne(m, target, x, ok);
          if (sent) { S.mine = me.value = ''; me.blur(); }
        });
      };
      const end = btn('정리하기', () => { const m = M.latest(); if (m) M.sum(m); }), again = btn('노션에 다시 적기', () => { const m = M.latest(), x = m && M.missing(m); if (x) M.record(m.id, ...x, true); });
      const saveSub = btn('노션에 하위 페이지로 저장', () => {
        const m = M.latest(); if (!m) return;
        guard(M.minutesPlainText(m), saveSub, async (_, ok) => { await M.saveMinutesToNotion(m, ok); });
      });
      const savedCard = el('div', { className: 'notion-saved', hidden: true });
      const hand = el('div', { hidden: true });
      const tools = el('div', { className: 'row wrap' }, end, saveSub, again); const plan = el('div'), halt = btn('회의 멈추기', () => M.S.run?.stop(), 'btn hot'); const pen = editor(), fixTopic = btn('주제 고치기', () => { const m = M.latest(); if (m) pen.open(m, 't1'); }), del = wipe(M.latest, null, fixTopic); box.append(ext, f, plan, seats, info, halt, title, del, pen, ul, flow, missBar, pickleBar, hand, askPick, say2, tools, savedCard, sum, mineBox('words'));
      return why => {
        const msg = aiNotice(); ext.hidden = !msg; ext.textContent = msg;
        const lead = M.host?.() || '', avail = M.available?.() ?? [], b = M.S.busy ?? M.S.run, m = M.latest(), on = !!lead && store.can('meetings');
        if (why == 'text' && flow.firstChild) { flow.querySelector('p').textContent = b?.text || '생각하는 중이에요…'; return; }
        const run = M.S.run, n = M.S.plan.n; halt.hidden = !run; halt.disabled = !!run?.stopped; halt.textContent = run?.stopped ? '멈추는 중…' : '회의 멈추기';
        if (plan.dataset.k != JSON.stringify([M.S.plan, lead, M.S.claude, M.S.gemini, M.S.gpt, !!run])) {
          plan.dataset.k = JSON.stringify([M.S.plan, lead, M.S.claude, M.S.gemini, M.S.gpt, !!run]); const turns = chips(M.ROUNDS.map(x => x + '바퀴'), n + '바퀴', x => M.plan({ n: parseInt(x) }));
          const guests = ['gemini', 'gpt'].filter(w => w != lead && ['on', 'maybe'].includes(M.S[w]));
          const who = el('div', { className: 'chips' }, ...guests.map(w => { const off = M.S.plan.off.includes(w), c = btn(M.NAME[w] + (off ? ' 쉬기' : ' 참여'), () => M.plan({ off: off ? M.S.plan.off.filter(x => x != w) : [...M.S.plan.off, w] }), 'chip'); c.ariaPressed = String(!off); return c; }));
          for (const c of [...turns.children, ...who.children]) c.disabled = !!run; plan.replaceChildren(small('비서들이 몇 바퀴 주고받을까요?'), turns, ...(who.children.length ? [who] : []));
        }
        go.disabled = !((on || M.isPickleActive()) && store.can('meetings')) || !!b; end.disabled = !on || !!b; i.disabled = me.disabled = !store.can('meetings');
        const pickleCanToggle = M.S.pickleApi == 'on' && M.S.notion != 'on';
        const pickleActive = M.isPickleActive();
        const pickleStatus = M.S.notion == 'on' ? '노션으로 참석' : pickleCanToggle ? (pickleActive ? '노션 5분 대기 연동' : '자리 비움') : (M.S.notion == 'wait' || M.S.pickleApi == 'wait') ? '오는 중' : '연결 전';
        const pickleOn = M.S.notion == 'on' || pickleActive;
        seats.replaceChildren(...[['claude', '클로드', { wait: '오는 중', on: '참석', no: '연결 전' }[M.S.claude], M.S.claude == 'on'], ['gemini', '제미나이', { wait: '오는 중', on: '참석', no: '연결 전' }[M.S.gemini], M.S.gemini == 'on'], ['gpt', '챗GPT', { wait: '오는 중', on: '참석', maybe: '초대 중', no: '연결 전' }[M.S.gpt], M.S.gpt == 'on'], ['pickle', '피클', pickleStatus, pickleOn], ['bird', '버드', { wait: '오는 중', on: '부르면 참석', no: '자리 비움' }[M.S.relay], M.S.relay == 'on']].map(([k, n, s, yes]) => {
          if (k == 'pickle' && pickleCanToggle) {
            const bSeat = el('button', {
              type: 'button',
              className: 'seat-btn',
              ariaPressed: String(yes),
              title: yes ? '피클 참석(회의 시작 시 자동 전송) — 누르면 자리 비움으로 전환' : '피클 자리 비움(전송 안 함) — 누르면 참석(자동 전송)으로 전환',
              onclick: () => M.togglePickle()
            }, el('img', { src: `./${k}.png`, alt: '' }), el('b', { textContent: n }), el('span', { textContent: s }));
            return el('li', { className: yes ? 'on' : '' }, bSeat);
          }
          return el('li', { className: yes ? 'on' : '' }, el('a', { href: window.facts.HOMES[k], target: '_blank', rel: 'noopener', title: n + ' 열기' }, el('img', { src: `./${k}.png`, alt: '' }), el('b', { textContent: n }), el('span', { textContent: s })));
        }));
        info.textContent = waitText('meetings') || M.S.error || (run ? `${run.of}바퀴 중 ${run.at}바퀴째 이야기하는 중이에요. 끝날 때까지 이 화면을 열어 두세요.` : '') || M.S.note || (msg ? '' : !(lead || pickleActive) ? '연결된 AI 비서가 아직 없어요.' : m ? '' : M.S.notion == 'on' ? '주제를 적고 회의 시작을 누르면 비서들이 차례로 이야기하고, 노션 회의록에도 적어 둬요.' : pickleCanToggle ? (pickleActive ? '주제를 적고 회의 시작을 누르면 연결된 비서들이 이야기하고, 피클도 노션 요청함으로 자동 전송돼요. (피클 아바타를 눌러 참석/자리 비움 전환)' : '주제를 적고 회의 시작을 누르면 연결된 비서들이 차례로 이야기해요. 피클 아바타를 누르면 자동 전송을 켤 수 있어요.') : '주제를 적고 회의 시작을 누르면 연결된 비서들이 차례로 이야기해요.');
        for (const e of [title, del, ul, say2, tools]) e.hidden = !m; handCard(hand, handsOf(m)); del.check(m); pen.check(m); fixTopic.disabled = !store.can('meetings'); if (!m) { flow.replaceChildren(); missBar.hidden = true; pickleBar.hidden = true; askPick.hidden = true; savedCard.hidden = true; return; }
        const activeLead = lead || 'claude', r = M.rounds(m), target = getTarget();
        title.textContent = m.topic;
        words(m, ul, pen, { busy: !!b, onRetry: (who, round) => { const cur = M.latest(); if (cur) M.retryOne(cur, who, round); } });
        // 발언이 누락된(아직 이번 바퀴에 답하지 않았고 오류 말풍선도 없는) 참석 비서 빠른 호출 바
        const missingNow = avail.filter(w => !M.turn(m, w, r) && !m.turns.some(t => t.who == w && t.round == r && t.error));
        if (!b && missingNow.length && m.turns.length) {
          missBar.hidden = false;
          missBar.replaceChildren(
            el('small', { textContent: '아직 답하지 않은 비서 :' }),
            ...missingNow.map(w => { const rb = btn(`${M.NAME[w]} 다시 묻기`, () => { const cur = M.latest(); if (cur) M.retryOne(cur, w, r); }, 'btn mini'); rb.disabled = !store.can('meetings'); return rb; })
          );
        } else {
          missBar.hidden = true;
        }
        // 피클 대기 배지는 피클 말풍선 자리(words)에 직접 표시하므로 별도 바는 숨김 유지
        pickleBar.hidden = true;
        pickleBar.replaceChildren();
        // 누구에게 물을지 고르는 버튼 줄 (전체 / 클로드 / 제미나이 / 챗GPT / 피클)
        const pickleOnApi = M.S.pickleApi == 'on';
        const pickOpts = [
          ...(avail.length ? [['all', '전체'], ...avail.map(w => [w, M.NAME[w]])] : []),
          ...(pickleOnApi ? [['pickle', '피클']] : [])
        ];
        if (pickOpts.length > 1) {
          askPick.hidden = false;
          askPick.style.setProperty('--n', String(pickOpts.length));
          askPick.replaceChildren(...pickOpts.map(([k, label]) => {
            const c = btn(label, () => { S.askWho = k; live?.draw(); }, 'chip');
            c.ariaPressed = String(target == k);
            c.disabled = k == 'pickle' ? (M.S.pickleBusy || !store.can('meetings')) : (!on || !!b);
            return c;
          }));
        } else {
          askPick.hidden = true;
        }
        more.textContent = target == 'pickle'
          ? (M.S.pickleBusy ? '노션에 보내는 중…' : '피클에게 요청 보내기')
          : target == 'all'
            ? (n > 1 ? `전체에게 묻기 (${n}바퀴)` : '전체에게 묻기')
            : `${M.NAME[target]}에게 묻기`;
        more.disabled = target == 'pickle' ? (M.S.pickleBusy || !store.can('meetings')) : (!on || !!b);
        end.hidden = !m.turns.some(t => !t.error && ['claude', 'gemini', 'gpt'].includes(t.who));
        saveSub.hidden = M.S.minutesApi != 'on';
        saveSub.disabled = !!b || !!M.S.minutesSaving || !store.can('meetings');
        saveSub.textContent = M.S.minutesSaving ? '노션 저장 중…' : '노션에 하위 페이지로 저장';
        const sub = m.notionSubpage;
        if (sub?.title) {
          savedCard.hidden = false;
          savedCard.replaceChildren(
            el('span', { textContent: '노션 하위 페이지 :' }),
            el('b', { textContent: sub.title }),
            ...(sub.url ? [link(sub.url, '노션에서 열기')] : [])
          );
        } else {
          savedCard.hidden = true;
          savedCard.replaceChildren();
        }
        const x = M.missing(m); again.hidden = !x || !!b || M.isWriting() || M.S.notion != 'on'; flow.replaceChildren(...(M.S.busy?.id == m.id ? [row(b.who, b.text || '생각하는 중이에요…', b.kind == 'sum' ? '회의를 정리하는 중' : '', btn(b.who != activeLead ? '건너뛰기' : '멈추기', () => b.who == activeLead && M.S.run ? M.S.run.stop() : b.stop()))] : [])); sum.replaceChildren(...summary(m));
      };
    }],
    team: ['함께 만들기', ['team', 'home', 'meeting'], crew],
    backup: ['전체 백업', ['home'], backupTab],
    care: ['인사', ['home', 'meeting', 'meetings', 'jobs', 'team', 'skills'], careTab],
    log: ['회의록', ['meetings', 'meeting'], box => {
      const info = el('p', { className: 'empty', role: 'status' }), w = el('div'), seen = () => M.all().find(x => x.id == S.view), pen = editor(), wipeLog = wipe(seen, () => { S.view = ''; live.draw(); }, btn('주제 고치기', () => { const m = seen(); if (m) pen.open(m, 't1'); })); box.append(info, pen, w);
      return why => {
        if (why == 'text') return; const all = M.all(); wipeLog.check(seen()); pen.check(seen()); const m = all.find(x => x.id == S.view), who = x => [...new Set(x.turns.filter(t => !t.error).map(t => M.NAME[t.who]))].join(', ') || '아직 답 없음'; info.textContent = waitText('meetings') || M.S.error || M.S.note || (all.length ? '' : '아직 회의록이 없어요. 회의를 시작하면 여기에 남아요.');
        if (m) {
          const ul = el('ul'); words(m, ul, pen);
          const saveLogBtn = btn(M.S.minutesSaving ? '노션 저장 중…' : '노션에 하위 페이지로 저장', () => {
            const cur = seen(); if (!cur) return;
            guard(M.minutesPlainText(cur), saveLogBtn, async (_, ok) => { await M.saveMinutesToNotion(cur, ok); });
          });
          saveLogBtn.disabled = !!M.S.minutesSaving || !store.can('meetings');
          const sub = m.notionSubpage;
          const savedNode = sub?.title
            ? [el('div', { className: 'notion-saved' }, el('span', { textContent: '노션 하위 페이지 :' }), el('b', { textContent: sub.title }), ...(sub.url ? [link(sub.url, '노션에서 열기')] : []))]
            : [];
          w.replaceChildren(
            btn('‹ 목록으로', () => { S.view = ''; live.draw(); }),
            el('h3', { textContent: m.topic }),
            small(m.tag),
            wipeLog,
            ...(M.S.minutesApi == 'on' ? [el('div', { className: 'row wrap', style: 'margin:8px 0' }, saveLogBtn)] : []),
            ...savedNode,
            ...summary(m),
            el('h3', { textContent: '대화' }),
            ul,
            small(link(M.urlOf(m), sub?.title ? `노션에서 보기 (${sub.title})` : '노션에서 보기'))
          );
          return;
        }
        w.replaceChildren(el('ul', {}, ...all.map(x => el('li', {}, el('button', { type: 'button', className: 'note', onclick: () => { S.view = x.id; live.draw(); $('body').scrollTop = 0; } }, el('span', { textContent: x.tag }), el('b', { textContent: x.topic }), el('small', { textContent: who(x) + (Object.keys(x.sums ?? {}).length ? ', 정리함' : '') + (x.notionSubpage?.title ? ` · 노션 ${x.notionSubpage.title.split(' ')[0]}` : '') }))))), ...moreBtn('meetings'), small(link(M.URL, '노션 회의록 열기')));
      };
    }],
    study: ['공부 시간', ['study'], box => {
      const w = el('div'), total = el('p', { className: 'sum' }), info = el('p', { className: 'empty', role: 'status' }), b = [10, 30, 60, -10].map(n => btn((n > 0 ? '+' : '−') + Math.abs(n) + '분', () => study(n), n > 0 ? 'btn hot grow' : 'btn grow')); box.append(total, el('div', { className: 'row' }, ...b), info, w);
      return () => {
        const now = new Date(), mon = new Date(now.getFullYear(), now.getMonth(), now.getDate() - (now.getDay() + 6) % 7), week = [...'월화수목금토일'].map((n, i) => [n, store.get('study', date(new Date(mon.getFullYear(), mon.getMonth(), mon.getDate() + i)))?.min ?? 0]), today = store.get('study', date())?.min ?? 0, top = Math.max(120, ...week.map(r => r[1]));
        info.textContent = waitText('study'); b.forEach(x => x.disabled = !store.can('study')); b[3].disabled ||= !today; total.textContent = `오늘 ${today}분, 이번 주 ${week.reduce((a, r) => a + r[1], 0)}분`; w.replaceChildren(...week.map(([n, v]) => el('div', { style: 'margin-bottom:10px' }, `${n} : ${v}분`, bar(v / top * 100))));
      };
    }],
    book: ['독서', ['books'], box => {
      const w = el('div'), info = el('p', { className: 'empty', role: 'status' }), t = el('input', { type: 'text', id: 'book-new', placeholder: '책 제목', ariaLabel: '책 제목', maxLength: 200, autocomplete: 'off' }), n = el('input', { type: 'number', id: 'book-pages', placeholder: '쪽수', ariaLabel: '전체 쪽수', min: 1, max: 99999, inputMode: 'numeric' }), f = el('form', { className: 'row', noValidate: true }, t, n, el('button', { className: 'btn hot', textContent: '추가' }));
      f.onsubmit = e => { e.preventDefault(); const total = Math.round(+n.value); if (!t.value.trim()) return t.focus(); if (!(total > 0)) { info.textContent = '전체 쪽수를 숫자로 적어 주세요.'; return n.focus(); } if (store.add('books', { title: t.value.trim(), read: 0, total })) t.value = n.value = ''; };
      const make = r0 => {
        const now = () => store.get('books', r0.id), at = el('input', { type: 'number', min: 0, inputMode: 'numeric' }), name = el('b'), of = el('span'), holder = el('div'), add = btn('+10쪽', () => { const b = now(); store.edit('books', r0.id, { read: Math.min(b.total, b.read + 10) }); }), x = cross('', () => remove('books', { id: r0.id, ...now() }, now().title));
        at.onchange = () => { const b = now(); store.edit('books', r0.id, { read: Math.max(0, Math.min(b.total, Math.round(+at.value) || 0)) }); at.value = now().read; };
        return Object.assign(el('div', { className: 'book' }, el('div', { className: 'item' }, name, x), holder, el('div', { className: 'pages' }, at, of, add)), { fill(b) { const p = Math.round(b.read / b.total * 100); name.textContent = b.title; if (document.activeElement != at) at.value = b.read; at.ariaLabel = b.title + ' 읽은 쪽'; of.textContent = b.read >= b.total ? `/ ${b.total}쪽, 다 읽었어요!` : `/ ${b.total}쪽 (${p}%)`; holder.replaceChildren(bar(p)); add.ariaLabel = b.title + ' 10쪽 더 읽음'; x.ariaLabel = b.title + ' 지우기'; add.disabled = x.disabled = at.disabled = !store.can('books'); } });
      };
      box.append(f, info, w); return () => { const rows = store.all('books'); lock('books', f); sync(w, rows, make); info.textContent = waitText('books') || (rows.length ? '' : '읽는 책의 제목과 쪽수를 적어 보세요.'); };
    }],
    goal: ['목표 나무', ['goal'], box => {
      const GOAL_CAT = { default: ['기본', '#ff3f6c', '#ffd0dc'], ai: ['AI챔피언', '#4c9bff', '#cfe4ff'], lang: ['영어·중국어', '#ffbb2e', '#fff0b8'], fitness: ['바레·러닝', '#1f8a64', '#a6eed0'] };
      const goalCat = g => g.category && GOAL_CAT[g.category] ? g.category : 'default';
      const spots = [[12, 4], [17, 4], [22, 4], [8, 7], [14, 7], [20, 7], [26, 7], [6, 11], [11, 10], [17, 10], [23, 10], [27, 11], [9, 14], [14, 13], [20, 13], [24, 14]];
      const tree = el('div', { className: 'tree' }), pick = el('div', { className: 'gpick' }), ul = el('ul'), info = el('p', { className: 'empty', role: 'status' }), i = el('input', { type: 'text', id: 'goal-new', placeholder: '새 목표', ariaLabel: '새 목표', maxLength: 200, autocomplete: 'off' }), f = el('form', { className: 'row' }, i, el('button', { className: 'btn hot', textContent: '추가' }));
      let cat = 'default';
      const drawPick = () => pick.replaceChildren(...Object.entries(GOAL_CAT).map(([k, [label, c]]) => {
        const b = btn('', () => { cat = k; drawPick(); }, 'chip'); b.ariaPressed = String(cat == k);
        b.append(el('span', { className: 'gdot', style: `background:${c};margin-right:5px` }), label); return b;
      })); drawPick();
      f.onsubmit = e => { e.preventDefault(); const text = i.value.trim(); if (text && store.add('goal', { text, done: false, category: cat })) i.value = ''; };
      const make = row => {
        const c = el('input', { type: 'checkbox' }), dot = el('span', { className: 'gdot' }), t = el('span'), l = el('label', {}, c, dot, t), x = cross('', () => remove('goal', { id: row.id, ...store.get('goal', row.id) }, t.textContent));
        c.onchange = () => store.edit('goal', row.id, { done: c.checked });
        return Object.assign(el('li', { className: 'item' }, l, x), { fill(r) { const [, fill] = GOAL_CAT[goalCat(r)]; c.checked = !!r.done; dot.style.background = fill; t.textContent = r.text; l.className = r.done ? 'done' : ''; x.ariaLabel = r.text + ' 지우기'; c.disabled = x.disabled = !store.can('goal'); } });
      };
      box.append(tree, f, pick, info, ul);
      return () => {
        const rows = store.all('goal'), done = rows.filter(g => g.done), n = done.length;
        lock('goal', f); for (const b of pick.children) b.disabled = !store.can('goal');
        sync(ul, rows, make); info.textContent = waitText('goal') || (rows.length ? '' : '목표를 적고, 이루면 눌러 주세요. 나무에 열매가 열려요.');
        tree.innerHTML = `<svg viewBox="0 0 36 28" role="img" aria-label="열매 ${n}개가 열린 나무"><path fill="#5c1c42" d="M15 19h6v8h-6z"/><path fill="#a5672f" d="M16 19h4v8h-4z"/><path fill="#c48144" d="M16 19h1v8h-1z"/><path fill="#5c1c42" d="M11 1h14v1h5v2h3v3h2v9h-2v3h-4v2H7v-2H3v-3H1V7h2V4h3V2h5z"/><path fill="#56cf87" d="M11 2h14v1h5v2h2v3h2v7h-2v3h-4v2H8v-2H4v-3H2V8h2V5h2V3h5z"/><path fill="#3cb06d" d="M4 16h28v2h-4v2H8v-2H4zM29 10h3v6h-3z"/><path fill="#94f2ba" d="M11 3h10v1H11zM7 5h5v1H7zM23 4h4v1h-4zM4 8h3v1H4zM15 9h5v1h-5zM25 8h4v1h-4z"/><path fill="#7fd67a" d="M0 27h36v1H0z"/>${done.slice(0, spots.length).map((g, idx) => { const [x, y] = spots[idx], [, fill, hi] = GOAL_CAT[goalCat(g)]; return `<path fill="#5c1c42" d="M${x} ${y}h3v3h-3z"/><path fill="${fill}" d="M${x} ${y}h3v2h-3z"/><path fill="${hi}" d="M${x} ${y}h1v1h-1z"/>`; }).join('')}</svg>`;
        tree.append(el('p', { textContent: `이룬 목표 ${n}개` + (n > spots.length ? ` (+${n - spots.length}개 더 열렸어요!)` : '') }), el('div', { className: 'legend' }, ...Object.values(GOAL_CAT).map(([label, c]) => el('span', {}, el('i', { style: `background:${c}` }), label))));
      };
    }],
    aichamp: ['AI챔피언', ['home', 'projects', 'goal'], box => {
      const STEPS = [['pre1', '선수과목 1'], ['pre2', '선수과목 2'], ['elearning', '이러닝'], ['camp3', '3일 집중수업'], ['selfstudy', '셀프스터디'], ['evalDone', '수행평가 75점 이상']];
      const syncAutoGoal = (id, reached, text, category) => {
        if (!store.can('goal')) return; const old = store.get('goal', id);
        if (reached && !old) { store.set('goal', id, { at: Date.now(), text, done: true, category }); say(`${text} : 목표 나무에 열매가 열렸어요!`, '나무 보기', () => open('goal')); }
        else if (reached && old && (old.text != text || !old.done || old.category != category)) store.edit('goal', id, { text, done: true, category });
        else if (!reached && old) store.del('goal', id);
      };
      const getDoc = () => {
        const d = store.get('home', 'ai-champ') ?? {}, s = d.steps ?? {};
        return { steps: { pre1: !!s.pre1, pre2: !!s.pre2, elearning: !!s.elearning, camp3: !!s.camp3, selfstudy: !!s.selfstudy, evalDone: !!s.evalDone }, evalScore: Number.isFinite(d.evalScore) ? d.evalScore : null, lastNoticeCheck: typeof d.lastNoticeCheck == 'string' ? d.lastNoticeCheck : '', noticeMemo: typeof d.noticeMemo == 'string' ? d.noticeMemo : '' };
      };
      const saveDoc = next => {
        if (!store.can('home') || !store.set('home', 'ai-champ', next)) return false;
        const passed = next.steps.evalDone && Number.isFinite(next.evalScore) && next.evalScore >= 75;
        syncAutoGoal('ai-champ-eval', passed, `AI챔피언 블루 수행평가 달성 (${next.evalScore}점)`, 'ai');
        return true;
      };
      const banner = el('div'), noticeBox = el('div', { className: 'gcard' }), progText = el('p', { className: 'sum' }), progBar = el('div'), stepList = el('ul');
      const scoreIn = el('input', { type: 'number', id: 'ai-score', min: 0, max: 100, step: 'any', inputMode: 'decimal', placeholder: '점수 (0~100)', ariaLabel: '수행평가 점수' });
      const scoreBtn = el('button', { className: 'btn hot', textContent: '점수 저장' }), scoreForm = el('form', { className: 'row', style: 'margin-top:10px', noValidate: true }, scoreIn, scoreBtn), scoreMsg = el('p', { className: 'small', role: 'status' });
      scoreForm.onsubmit = e => {
        e.preventDefault(); const raw = scoreIn.value.trim(), d = getDoc();
        if (raw === '') { scoreMsg.textContent = '점수를 비웠어요.'; saveDoc({ ...d, evalScore: null, steps: { ...d.steps, evalDone: false } }); return; }
        const v = Math.round(+raw * 10) / 10; if (!Number.isFinite(v) || v < 0 || v > 100) { scoreMsg.textContent = '0부터 100 사이 숫자로 적어 주세요.'; return scoreIn.focus(); }
        scoreMsg.textContent = v >= 75 ? `${v}점 저장 완료! 수행평가 75점 이상을 달성했어요.` : `${v}점 저장했어요. 75점 이상이면 자동 달성 배지가 열려요.`;
        saveDoc({ ...d, evalScore: v, steps: { ...d.steps, evalDone: v >= 75 } });
      };
      const memoIn = el('input', { type: 'text', id: 'ai-notice-memo', placeholder: '모집 일정·신청 메모 (선택)', ariaLabel: '모집 공지 메모', maxLength: 120, autocomplete: 'off' });
      memoIn.onchange = () => { const d = getDoc(); saveDoc({ ...d, noticeMemo: memoIn.value.trim() }); };
      let editId = '', formKey = '';
      const projHead = el('div', { className: 'month', style: 'margin-top:18px' }), projFormWrap = el('div'), projInfo = el('p', { className: 'empty', role: 'status' }), projList = el('div');
      const openForm = id => { editId = id; formKey = ''; live.draw(); };
      const drawForm = () => {
        if (!editId) return projFormWrap.replaceChildren();
        const r = editId == 'new' ? {} : store.get('projects', editId) ?? {};
        const ti = el('input', { type: 'text', id: 'proj-title', placeholder: '프로젝트 제목', ariaLabel: '프로젝트 제목', maxLength: 100, value: r.title ?? '', autocomplete: 'off' });
        const da = el('input', { type: 'date', id: 'proj-date', ariaLabel: '날짜 (선택)', value: r.date ?? '' });
        const pr = el('textarea', { className: 'short', id: 'proj-problem', placeholder: '어떤 문제·불편함이 있었나요?', ariaLabel: '문제 또는 불편한 점', maxLength: 1000, value: r.problem ?? '' });
        const so = el('textarea', { className: 'short', id: 'proj-solution', placeholder: 'AI로 어떻게 해결했나요?', ariaLabel: 'AI로 해결한 방법', maxLength: 1000, value: r.solution ?? '' });
        const ef = el('textarea', { className: 'short', id: 'proj-effect', placeholder: '기대 효과 또는 실제 변화', ariaLabel: '기대 또는 실제 효과', maxLength: 1000, value: r.effect ?? '' });
        const tg = el('input', { type: 'text', id: 'proj-tags', placeholder: '태그 (쉼표로 구분, 예: 자동화, RAG)', ariaLabel: '태그', maxLength: 120, value: Array.isArray(r.tags) ? r.tags.join(', ') : (r.tags ?? ''), autocomplete: 'off' });
        const bad = el('p', { className: 'small', role: 'alert' });
        const f = el('form', { className: 'plan' }, el('h3', { textContent: editId == 'new' ? '새 프로젝트 카드' : '프로젝트 카드 고치기' }), el('label', { className: 'field' }, el('b', { textContent: '제목' }), ti), el('label', { className: 'field' }, el('b', { textContent: '날짜 (선택)' }), da), el('label', { className: 'field' }, el('b', { textContent: '문제 / 불편한 점' }), pr), el('label', { className: 'field' }, el('b', { textContent: 'AI로 해결한 방법' }), so), el('label', { className: 'field' }, el('b', { textContent: '기대 / 실제 효과' }), ef), el('label', { className: 'field' }, el('b', { textContent: '태그 (선택)' }), tg), bad, el('div', { className: 'row wrap' }, el('button', { className: 'btn hot', textContent: editId == 'new' ? '추가' : '저장' }), btn('그만두기', () => openForm(''))));
        f.onsubmit = e => {
          e.preventDefault(); const title = ti.value.trim(); if (!title) { bad.textContent = '제목을 적어 주세요.'; return ti.focus(); }
          const tags = tg.value.split(',').map(x => x.trim()).filter(Boolean);
          const data = { title, date: da.value, problem: pr.value.trim(), solution: so.value.trim(), effect: ef.value.trim(), ...(tags.length ? { tags } : { tags: [] }) };
          const ok = editId == 'new' ? store.add('projects', data) : store.edit('projects', editId, data);
          if (ok) { openForm(''); say(editId == 'new' ? '프로젝트 카드를 저장했어요.' : '프로젝트 카드를 고쳤어요.'); }
        };
        projFormWrap.replaceChildren(f); ti.focus();
      };
      box.append(banner, el('h3', { textContent: 'AI챔피언 블루 로드맵' }), progText, progBar, stepList, scoreForm, scoreMsg, el('h3', { textContent: '매월 모집 공지 확인' }), noticeBox, projHead, projFormWrap, projInfo, projList);
      return () => {
        const canH = store.can('home'), canP = store.can('projects'), d = getDoc(), ym = date().slice(0, 7), checked = d.lastNoticeCheck.slice(0, 7) == ym;
        const doneN = STEPS.filter(([k]) => d.steps[k]).length, pct = Math.round(doneN / STEPS.length * 100), passed = d.steps.evalDone && Number.isFinite(d.evalScore) && d.evalScore >= 75;
        const checkBtn = btn(checked ? '오늘 날짜로 다시 확인' : '이번 달 확인 완료', () => { saveDoc({ ...getDoc(), lastNoticeCheck: date() }); say('이번 달 모집 공지 확인을 기록했어요.'); }, checked ? 'btn' : 'btn hot'); checkBtn.disabled = !canH;
        const siteBtn = Object.assign(link('https://databus.kr', 'databus.kr 공지 보기'), { className: 'btn send' });
        banner.hidden = !canH || checked;
        banner.replaceChildren(...(banner.hidden ? [] : [el('div', { className: 'banner' }, el('p', { textContent: `이번 달(${+ym.slice(5, 7)}월) AI챔피언 블루 모집 공지를 아직 확인하지 않았어요.` }), el('div', { className: 'row wrap', style: 'margin:0' }, siteBtn.cloneNode(true), Object.assign(btn('이번 달 확인 완료', () => { saveDoc({ ...getDoc(), lastNoticeCheck: date() }); say('이번 달 모집 공지 확인을 기록했어요.'); }, 'btn hot'), { disabled: !canH })))]));
        progText.replaceChildren(`진행률 ${doneN} / ${STEPS.length}단계 (${pct}%)`, ...(passed ? [el('span', { className: 'gbadge', textContent: `수행평가 ${d.evalScore}점 달성!` })] : []));
        progBar.replaceChildren(bar(pct));
        stepList.replaceChildren(...STEPS.map(([k, label]) => {
          const c = el('input', { type: 'checkbox', checked: d.steps[k], disabled: !canH });
          c.onchange = () => { const cur = getDoc(); saveDoc({ ...cur, steps: { ...cur.steps, [k]: c.checked } }); };
          const extra = k == 'evalDone' && Number.isFinite(d.evalScore) ? ` (${d.evalScore}점)` : '';
          return el('li', { className: 'item' }, el('label', { className: d.steps[k] ? 'done' : '' }, c, el('span', { textContent: label + extra })));
        }));
        if (document.activeElement != scoreIn) scoreIn.value = d.evalScore == null ? '' : d.evalScore;
        scoreIn.disabled = scoreBtn.disabled = !canH;
        if (document.activeElement != memoIn) memoIn.value = d.noticeMemo; memoIn.disabled = !canH;
        noticeBox.replaceChildren(el('p', { textContent: d.lastNoticeCheck ? `마지막 확인일 : ${d.lastNoticeCheck}${checked ? ' (이번 달 확인 완료)' : ''}` : '아직 공지 확인 기록이 없어요.' }), el('div', { className: 'row wrap', style: 'margin:8px 0' }, siteBtn, checkBtn), memoIn);
        projHead.replaceChildren(el('h3', { textContent: '내 프로젝트 카드' }), Object.assign(btn(editId ? '닫기' : '+ 카드 추가', () => openForm(editId ? '' : 'new'), 'btn hot'), { disabled: !canP }));
        if (editId && editId != 'new' && canP && !store.get('projects', editId)) editId = '';
        if (formKey != editId) { formKey = editId; drawForm(); }
        const cards = store.all('projects').reverse();
        projInfo.textContent = waitText('projects') || waitText('home') || (cards.length ? '' : '실무에서 AI로 해결한 사례를 카드로 모아 보세요.');
        projList.replaceChildren(...cards.map(r => {
          const tags = Array.isArray(r.tags) ? r.tags : (r.tags ? String(r.tags).split(',').map(x => x.trim()).filter(Boolean) : []);
          return el('div', { className: 'gcard' }, el('h4', { textContent: r.title }), ...(r.date ? [small(r.date)] : []), ...(r.problem ? [el('p', {}, el('b', { textContent: '문제 : ' }), r.problem)] : []), ...(r.solution ? [el('p', {}, el('b', { textContent: 'AI 해결 : ' }), r.solution)] : []), ...(r.effect ? [el('p', {}, el('b', { textContent: '효과 : ' }), r.effect)] : []), ...(tags.length ? [el('div', { className: 'gtags' }, ...tags.map(t => el('span', { textContent: '#' + t })))] : []), el('div', { className: 'row wrap', style: 'margin:8px 0 0' }, Object.assign(btn('고치기', () => openForm(r.id)), { disabled: !canP }), Object.assign(btn('지우기', () => remove('projects', { id: r.id, ...store.get('projects', r.id) }, r.title)), { disabled: !canP })));
        }));
      };
    }],
    lang: ['언어', ['lang', 'phrases', 'goal'], box => {
      const LANGS = [['en', '영어'], ['zh', '중국어']], TASKS = [['word', '단어'], ['listen', '듣기'], ['speak', '말하기']];
      const syncAutoGoal = (id, reached, text, category) => {
        if (!store.can('goal')) return; const old = store.get('goal', id);
        if (reached && !old) { store.set('goal', id, { at: Date.now(), text, done: true, category }); say(`${text} : 목표 나무에 열매가 열렸어요!`, '나무 보기', () => open('goal')); }
        else if (reached && old && (old.text != text || !old.done || old.category != category)) store.edit('goal', id, { text, done: true, category });
        else if (!reached && old) store.del('goal', id);
      };
      const streakOf = code => {
        const done = new Set(store.all('lang').filter(r => r[code]?.word && r[code]?.listen && r[code]?.speak).map(r => r.id));
        const todayStr = date(), yestStr = date(shift(new Date(), -1));
        let cur = 0, d = done.has(todayStr) ? ymd(todayStr) : done.has(yestStr) ? ymd(yestStr) : null;
        while (d && done.has(date(d))) { cur++; d = shift(d, -1); }
        const sorted = [...done].sort(); let best = 0, run = 0, prev = '';
        for (const k of sorted) { run = prev && date(shift(ymd(prev), 1)) == k ? run + 1 : 1; if (run > best) best = run; prev = k; }
        return { cur, best };
      };
      const top = el('div'), streakBox = el('div', { className: 'gcard' }), checkUl = el('ul'), weekBox = el('div', { className: 'gcard' });
      const exprIn = el('input', { type: 'text', id: 'phrase-expr', placeholder: '표현', ariaLabel: '표현', maxLength: 200, autocomplete: 'off' });
      const meanIn = el('input', { type: 'text', id: 'phrase-mean', placeholder: '뜻', ariaLabel: '뜻', maxLength: 200, autocomplete: 'off' });
      const noteIn = el('input', { type: 'text', id: 'phrase-note', placeholder: '메모 (선택)', ariaLabel: '메모 (선택)', maxLength: 200, autocomplete: 'off' });
      const addBtn = el('button', { className: 'btn hot wide', textContent: '표현 저장' }), phErr = el('p', { className: 'small', role: 'alert' });
      const phForm = el('form', { className: 'plan' }, el('h3', { textContent: '한 줄 표현 추가' }), el('div', { className: 'field' }, exprIn), el('div', { className: 'field' }, meanIn), el('div', { className: 'field' }, noteIn), phErr, addBtn);
      phForm.onsubmit = e => {
        e.preventDefault(); phErr.textContent = ''; const code = S.langCode || 'en', expr = exprIn.value.trim(), mean = meanIn.value.trim(), note = noteIn.value.trim();
        if (!expr) { phErr.textContent = '표현을 적어 주세요.'; return exprIn.focus(); }
        if (store.add('phrases', { lang: code, expr, mean, ...(note ? { note } : {}) })) { exprIn.value = meanIn.value = noteIn.value = ''; exprIn.focus(); }
      };
      const phInfo = el('p', { className: 'empty', role: 'status' }), phUl = el('ul');
      box.append(top, streakBox, checkUl, el('h3', { textContent: '이번 주 밸런스 (월~일)' }), weekBox, el('h3', { textContent: '한 줄 표현장' }), phForm, phInfo, phUl);
      return () => {
        const code = S.langCode = S.langCode == 'zh' ? 'zh' : 'en', label = code == 'en' ? '영어' : '중국어';
        const canL = store.can('lang'), canP = store.can('phrases'), todayStr = date(), doc = store.get('lang', todayStr) ?? {}, cur = doc[code] ?? { word: false, listen: false, speak: false };
        top.replaceChildren(chips(LANGS.map(([, t]) => t), label, picked => { S.langCode = picked == '중국어' ? 'zh' : 'en'; live.draw(); }));
        const st = streakOf(code);
        streakBox.replaceChildren(el('p', { className: 'sum', style: 'margin:0' }, `${label} 오늘 루틴 (${day(new Date())})`, ...(st.best >= 7 ? [el('span', { className: 'gbadge', textContent: '7일 연속 달성!' })] : [])), small(`연속 달성 : ${st.cur}일째${st.best > st.cur ? ` (최고 ${st.best}일)` : ''} · 단어·듣기·말하기 3개를 모두 체크하면 하루 달성!`));
        checkUl.replaceChildren(...TASKS.map(([k, name]) => {
          const c = el('input', { type: 'checkbox', checked: !!cur[k], disabled: !canL });
          c.onchange = () => {
            const base = store.get('lang', todayStr) ?? {}, prev = base[code] ?? { word: false, listen: false, speak: false };
            const next = { ...base, [code]: { word: !!prev.word, listen: !!prev.listen, speak: !!prev.speak, [k]: c.checked } };
            if (store.set('lang', todayStr, next)) {
              const s2 = streakOf(code);
              syncAutoGoal(`lang-${code}-streak-7`, s2.best >= 7, `${label} 루틴 7일 연속 달성`, 'lang');
            }
          };
          return el('li', { className: 'item' }, el('label', { className: cur[k] ? 'done' : '' }, c, el('span', { textContent: `${label} ${name}` })));
        }));
        const now = new Date(), mon = new Date(now.getFullYear(), now.getMonth(), now.getDate() - (now.getDay() + 6) % 7);
        let enCnt = 0, zhCnt = 0, enDays = 0, zhDays = 0;
        for (let idx = 0; idx < 7; idx++) {
          const d = store.get('lang', date(new Date(mon.getFullYear(), mon.getMonth(), mon.getDate() + idx)));
          if (d?.en) { const n = ['word', 'listen', 'speak'].filter(k => d.en[k]).length; enCnt += n; if (n == 3) enDays++; }
          if (d?.zh) { const n = ['word', 'listen', 'speak'].filter(k => d.zh[k]).length; zhCnt += n; if (n == 3) zhDays++; }
        }
        const sumCnt = enCnt + zhCnt, enPct = sumCnt ? Math.round(enCnt / sumCnt * 100) : 0, zhPct = sumCnt ? 100 - enPct : 0;
        weekBox.replaceChildren(el('p', { textContent: sumCnt ? `영어 ${enCnt}개 (${enPct}%) · 중국어 ${zhCnt}개 (${zhPct}%)` : '이번 주 영어·중국어 체크 기록이 아직 없어요.' }),
          el('div', { className: 'split', role: 'img', ariaLabel: `영어 ${enPct}%, 중국어 ${zhPct}%` }, el('i', { className: 'en', style: `width:${enPct}%` }), el('i', { className: 'zh', style: `width:${zhPct}%` })),
          small(`이번 주 완료일 : 영어 ${enDays}일 / 중국어 ${zhDays}일 (항목 최대 21개씩)`));
        exprIn.placeholder = `${label} 표현`; lock('phrases', phForm);
        const listRows = store.all('phrases').filter(r => r.lang == code).reverse();
        phInfo.textContent = waitText('phrases') || waitText('lang') || (listRows.length ? '' : `저장한 ${label} 표현이 없어요. 위에서 한 줄씩 모아 보세요.`);
        phUl.replaceChildren(...listRows.map(r => el('li', { className: 'item', style: 'padding:8px 0' }, el('div', { style: 'flex:1;min-width:0' }, el('b', { textContent: r.expr }), ...(r.mean ? [el('div', { textContent: r.mean })] : []), ...(r.note ? [el('small', { textContent: r.note })] : [])), Object.assign(cross(r.expr + ' 지우기', () => remove('phrases', { id: r.id, ...store.get('phrases', r.id) }, r.expr)), { disabled: !canP }))));
      };
    }],
    fitness: ['운동', ['home', 'runs', 'goal'], box => {
      const syncAutoGoal = (id, reached, text, category) => {
        if (!store.can('goal')) return; const old = store.get('goal', id);
        if (reached && !old) { store.set('goal', id, { at: Date.now(), text, done: true, category }); say(`${text} : 목표 나무에 열매가 열렸어요!`, '나무 보기', () => open('goal')); }
        else if (reached && old && (old.text != text || !old.done || old.category != category)) store.edit('goal', id, { text, done: true, category });
        else if (!reached && old) store.del('goal', id);
      };
      const roundKm = v => Math.round(v * 100) / 100;
      const top = el('div'), barreWrap = el('div'), runWrap = el('div');
      box.append(top, barreWrap, runWrap);

      // ---- 바레 (home/barre)
      const getBarre = () => {
        const d = store.get('home', 'barre') ?? {}, r = d.reg ?? {}, stamps = Array.isArray(r.stamps) ? r.stamps.filter(x => typeof x == 'string') : [];
        return { mode: d.mode == 'after' ? 'after' : 'before', candidates: Array.isArray(d.candidates) ? d.candidates : [], reg: { studio: typeof r.studio == 'string' ? r.studio : '', total: Number.isFinite(r.total) ? r.total : 0, used: stamps.length, expireDate: typeof r.expireDate == 'string' ? r.expireDate : '', stamps } };
      };
      const saveBarre = next => store.can('home') && store.set('home', 'barre', { ...next, reg: { ...next.reg, used: next.reg.stamps.length } });
      const modeBar = el('div'), beforeWrap = el('div'), afterWrap = el('div');
      barreWrap.append(modeBar, beforeWrap, afterWrap);
      let candEdit = '', candKey = '';
      const candHead = el('div', { className: 'month' }), candFormWrap = el('div'), candList = el('div');
      beforeWrap.append(candHead, candFormWrap, candList);
      const openCand = id => { candEdit = id; candKey = ''; live.draw(); };
      const drawCandForm = () => {
        if (!candEdit) return candFormWrap.replaceChildren();
        const cur = candEdit == 'new' ? {} : getBarre().candidates.find(c => c.id == candEdit) ?? {};
        const nm = el('input', { type: 'text', id: 'barre-name', placeholder: '학원명', ariaLabel: '학원명', maxLength: 80, value: cur.name ?? '', autocomplete: 'off' });
        const di = el('input', { type: 'text', id: 'barre-dist', placeholder: '거리 / 위치 (예: 집에서 도보 10분)', ariaLabel: '거리 또는 위치', maxLength: 80, value: cur.distance ?? '', autocomplete: 'off' });
        const pr = el('input', { type: 'text', id: 'barre-price', placeholder: '가격 (예: 20회 40만원)', ariaLabel: '가격', maxLength: 80, value: cur.price ?? '', autocomplete: 'off' });
        const sc = el('input', { type: 'text', id: 'barre-sched', placeholder: '시간표 (예: 평일 저녁 7시, 토 오전)', ariaLabel: '시간표', maxLength: 120, value: cur.schedule ?? '', autocomplete: 'off' });
        const me = el('input', { type: 'text', id: 'barre-memo', placeholder: '메모 (분위기, 시설 등)', ariaLabel: '메모', maxLength: 200, value: cur.memo ?? '', autocomplete: 'off' });
        const tr = el('input', { type: 'checkbox', checked: !!cur.trialDone });
        const bad = el('p', { className: 'small', role: 'alert' });
        const f = el('form', { className: 'plan' }, el('h3', { textContent: candEdit == 'new' ? '바레 학원 후보 추가' : '학원 후보 고치기' }), el('label', { className: 'field' }, el('b', { textContent: '학원명' }), nm), el('label', { className: 'field' }, el('b', { textContent: '거리 / 위치' }), di), el('label', { className: 'field' }, el('b', { textContent: '가격' }), pr), el('label', { className: 'field' }, el('b', { textContent: '시간표' }), sc), el('label', { className: 'field' }, el('b', { textContent: '메모' }), me), el('label', { className: 'pk' }, tr, el('span', { textContent: '체험 수업 완료' })), bad, el('div', { className: 'row wrap' }, el('button', { className: 'btn hot', textContent: candEdit == 'new' ? '추가' : '저장' }), btn('그만두기', () => openCand(''))));
        f.onsubmit = e => {
          e.preventDefault(); const name = nm.value.trim(); if (!name) { bad.textContent = '학원명을 적어 주세요.'; return nm.focus(); }
          const b = getBarre(), entry = { id: candEdit == 'new' ? Date.now().toString(36) + Math.random().toString(36).slice(2, 5) : candEdit, name, distance: di.value.trim(), price: pr.value.trim(), schedule: sc.value.trim(), memo: me.value.trim(), trialDone: tr.checked };
          const list = candEdit == 'new' ? [...b.candidates, entry] : b.candidates.map(c => c.id == candEdit ? entry : c);
          if (saveBarre({ ...b, candidates: list })) openCand('');
        };
        candFormWrap.replaceChildren(f); nm.focus();
      };
      const regCard = el('div', { className: 'gcard' }), stampGrid = el('div', { className: 'stamps' }), stampNote = small();
      const regStudio = el('input', { type: 'text', id: 'reg-studio', placeholder: '등록한 학원명', ariaLabel: '등록한 학원명', maxLength: 80, autocomplete: 'off' });
      const regTotal = el('input', { type: 'number', id: 'reg-total', min: 1, max: 200, inputMode: 'numeric', placeholder: '예: 20', ariaLabel: '총 횟수' });
      const regExp = el('input', { type: 'date', id: 'reg-expire', ariaLabel: '만료일' });
      const regBad = el('p', { className: 'small', role: 'alert' }), regSaveBtn = el('button', { className: 'btn hot wide', textContent: '등록 정보 저장' });
      const regForm = el('form', { className: 'plan', noValidate: true }, el('label', { className: 'field' }, el('b', { textContent: '학원명' }), regStudio), el('div', { className: 'two', style: 'margin-bottom:10px' }, el('label', {}, '총 횟수', regTotal), el('label', {}, '만료일', regExp)), regBad, regSaveBtn);
      regForm.onsubmit = e => {
        e.preventDefault(); regBad.textContent = ''; const total = Math.round(+regTotal.value);
        if (!(total >= 1 && total <= 200)) { regBad.textContent = '총 횟수를 1~200 사이 숫자로 적어 주세요.'; return regTotal.focus(); }
        const b = getBarre();
        if (saveBarre({ ...b, mode: 'after', reg: { ...b.reg, studio: regStudio.value.trim(), total, expireDate: regExp.value } })) { say('바레 등록 정보를 저장했어요.'); regDetails.open = false; }
      };
      const regDetails = el('details', { className: 'mine' }, el('summary', { textContent: '등록 정보 설정 (학원명·총 횟수·만료일)' }), regForm);
      afterWrap.append(regCard, el('h3', { textContent: '출석 도장판' }), small('빈 칸을 누르면 오늘 날짜로 도장이 찍히고, 찍힌 도장을 누르면 취소돼요.'), stampGrid, stampNote, regDetails);

      // ---- 러닝 (runs + home/run-goal)
      const getRunGoal = () => { const g = store.get('home', 'run-goal')?.monthlyKm; return Number.isFinite(g) && g > 0 ? g : 30; };
      const checkRunGoal = ym => {
        if (!store.can('runs') || !store.can('goal')) return;
        const goal = getRunGoal(), sum = roundKm(store.all('runs').filter(r => r.date?.slice(0, 7) == ym).reduce((a, r) => a + (Number.isFinite(r.km) ? r.km : 0), 0));
        syncAutoGoal('run-goal-' + ym, goal > 0 && sum >= goal, `${+ym.slice(0, 4)}년 ${+ym.slice(5, 7)}월 러닝 ${num(goal)}km 달성`, 'fitness');
      };
      const runSumCard = el('div', { className: 'gcard' }), goalIn = el('input', { type: 'number', id: 'run-goal-km', min: 1, max: 1000, step: 'any', inputMode: 'decimal', ariaLabel: '이번 달 목표 거리(km)' });
      const goalBtn = el('button', { className: 'btn', textContent: '목표 저장' }), goalForm = el('form', { className: 'row', style: 'margin-top:8px', noValidate: true }, goalIn, goalBtn), goalMsg = el('p', { className: 'small', role: 'alert' });
      goalForm.onsubmit = e => {
        e.preventDefault(); goalMsg.textContent = ''; const v = roundKm(+goalIn.value);
        if (!(v > 0 && v <= 1000)) { goalMsg.textContent = '목표 거리를 1~1000 사이 숫자로 적어 주세요.'; return goalIn.focus(); }
        if (store.set('home', 'run-goal', { monthlyKm: v })) { say(`이번 달 목표를 ${v}km로 저장했어요.`); checkRunGoal(date().slice(0, 7)); }
      };
      const runDate = el('input', { type: 'date', id: 'run-date', value: date(), ariaLabel: '러닝 날짜' });
      const runKm = el('input', { type: 'number', id: 'run-km', min: 0.1, max: 200, step: 'any', inputMode: 'decimal', placeholder: '거리 (예: 5.2)', ariaLabel: '거리 km' });
      const runNote = el('input', { type: 'text', id: 'run-note', placeholder: '한 줄 컨디션 (예: 호흡 편안함)', ariaLabel: '한 줄 컨디션', maxLength: 150, autocomplete: 'off' });
      const runErr = el('p', { className: 'small', role: 'alert' }), runAddBtn = el('button', { className: 'btn hot wide', textContent: '러닝 기록 추가' });
      const runForm = el('form', { className: 'plan', noValidate: true }, el('h3', { textContent: '러닝 기록 남기기' }), el('div', { className: 'two', style: 'margin-bottom:8px' }, el('label', {}, '날짜', runDate), el('label', {}, '거리 (km)', runKm)), el('div', { className: 'field' }, runNote), runErr, runAddBtn);
      runForm.onsubmit = e => {
        e.preventDefault(); runErr.textContent = ''; const d = runDate.value, km = roundKm(+runKm.value), note = runNote.value.trim();
        if (!/^\d{4}-\d\d-\d\d$/.test(d)) { runErr.textContent = '날짜를 골라 주세요.'; return runDate.focus(); }
        if (!(km > 0 && km <= 200)) { runErr.textContent = '거리를 0보다 큰 숫자(소수점 가능)로 적어 주세요.'; return runKm.focus(); }
        if (store.add('runs', { date: d, km, note })) { runKm.value = runNote.value = ''; checkRunGoal(d.slice(0, 7)); }
      };
      const runInfo = el('p', { className: 'empty', role: 'status' }), runCurUl = el('ul'), runPastWrap = el('div');
      runWrap.append(runSumCard, goalForm, goalMsg, runForm, el('h3', { textContent: '이번 달 러닝 기록' }), runInfo, runCurUl, runPastWrap);

      return () => {
        const sub = S.fitTab = S.fitTab == 'run' ? 'run' : 'barre', canH = store.can('home'), canR = store.can('runs');
        top.replaceChildren(chips(['바레', '러닝'], sub == 'run' ? '러닝' : '바레', picked => { S.fitTab = picked == '러닝' ? 'run' : 'barre'; live.draw(); }));
        barreWrap.hidden = sub != 'barre'; runWrap.hidden = sub != 'run';

        if (sub == 'barre') {
          const b = getBarre();
          modeBar.replaceChildren(chips(['등록 전 (학원 비교)', '등록 후 (출석부)'], b.mode == 'after' ? '등록 후 (출석부)' : '등록 전 (학원 비교)', picked => {
            saveBarre({ ...getBarre(), mode: picked.startsWith('등록 후') ? 'after' : 'before' });
          }));
          for (const c of modeBar.querySelectorAll('button')) c.disabled = !canH;
          beforeWrap.hidden = b.mode != 'before'; afterWrap.hidden = b.mode != 'after';
          if (b.mode == 'before') {
            candHead.replaceChildren(el('h3', { textContent: `학원 후보 ${b.candidates.length}곳` }), Object.assign(btn(candEdit ? '닫기' : '+ 후보 추가', () => openCand(candEdit ? '' : 'new'), 'btn hot'), { disabled: !canH }));
            if (candEdit && candEdit != 'new' && !b.candidates.some(c => c.id == candEdit)) candEdit = '';
            if (candKey != candEdit) { candKey = candEdit; drawCandForm(); }
            candList.replaceChildren(...(!canH ? [el('p', { className: 'empty', textContent: waitText('home') })] : !b.candidates.length ? [el('p', { className: 'empty', textContent: '비교해 볼 바레 학원 후보를 추가해 보세요.' })] : b.candidates.map(c => {
              const chk = el('input', { type: 'checkbox', checked: !!c.trialDone, disabled: !canH });
              chk.onchange = () => { const cur = getBarre(); saveBarre({ ...cur, candidates: cur.candidates.map(x => x.id == c.id ? { ...x, trialDone: chk.checked } : x) }); };
              return el('div', { className: 'gcard' }, el('h4', {}, c.name, ...(c.trialDone ? [el('span', { className: 'gbadge', textContent: '체험 완료' })] : [])),
                ...(c.distance ? [el('p', {}, el('b', { textContent: '거리/위치 : ' }), c.distance)] : []),
                ...(c.price ? [el('p', {}, el('b', { textContent: '가격 : ' }), c.price)] : []),
                ...(c.schedule ? [el('p', {}, el('b', { textContent: '시간표 : ' }), c.schedule)] : []),
                ...(c.memo ? [small(c.memo)] : []),
                el('label', { className: 'pk' }, chk, el('span', { textContent: '체험 수업 완료' })),
                el('div', { className: 'row wrap', style: 'margin:6px 0 0' },
                  Object.assign(btn('이 학원으로 등록', () => { const cur = getBarre(); saveBarre({ ...cur, mode: 'after', reg: { ...cur.reg, studio: c.name } }); regDetails.open = true; say(`'${c.name}' 등록 정보를 입력해 주세요.`); }, 'btn hot'), { disabled: !canH }),
                  Object.assign(btn('고치기', () => openCand(c.id)), { disabled: !canH }),
                  Object.assign(btn('지우기', () => { const prev = getBarre(); saveBarre({ ...prev, candidates: prev.candidates.filter(x => x.id != c.id) }); say(`'${c.name}' 지웠어요`, '되돌리기', () => saveBarre(prev)); }), { disabled: !canH })));
            })));
          } else {
            const r = b.reg, used = r.stamps.length, leftN = Math.max(0, r.total - used), pct = r.total > 0 ? Math.min(100, Math.round(used / r.total * 100)) : 0;
            let ddayTxt = '만료일 미설정';
            if (r.expireDate && /^\d{4}-\d\d-\d\d$/.test(r.expireDate)) {
              const diff = Math.round((ymd(r.expireDate) - shift(new Date(), 0)) / 864e5);
              ddayTxt = diff > 0 ? `만료 D-${diff} (${r.expireDate})` : diff === 0 ? `오늘 만료 D-DAY (${r.expireDate})` : `만료 지남 (${Math.abs(diff)}일 경과)`;
            }
            if (!r.total && !regDetails.dataset.init) { regDetails.open = true; regDetails.dataset.init = '1'; }
            const is = JSON.stringify([r.studio, r.total, r.expireDate]); if (is != regDetails.dataset.is) { regDetails.dataset.is = is; regStudio.value = r.studio; regTotal.value = r.total || ''; regExp.value = r.expireDate; }
            regStudio.disabled = regTotal.disabled = regExp.disabled = regSaveBtn.disabled = !canH;
            regCard.replaceChildren(...(!canH ? [el('p', { className: 'empty', textContent: waitText('home') })] : [el('h4', { textContent: r.studio || '등록한 바레 학원' }), el('p', { className: 'sum', style: 'margin:4px 0' }, r.total ? `남은 횟수 ${leftN}회 (출석 ${used} / ${r.total}회)` : '아래에서 총 횟수와 만료일을 설정해 주세요.'), small(ddayTxt), bar(pct)]));
            stampGrid.replaceChildren(...Array.from({ length: r.total }, (_, idx) => {
              const stamped = idx < used, dt = stamped ? r.stamps[idx] : '';
              const bStamp = btn('', () => {
                const cur = getBarre(), nextStamps = stamped ? cur.reg.stamps.filter((_, k) => k != idx) : [...cur.reg.stamps, date()];
                if (saveBarre({ ...cur, reg: { ...cur.reg, stamps: nextStamps } })) say(stamped ? `${idx + 1}회 도장(${dt})을 취소했어요.` : `${nextStamps.length}회 출석 도장을 찍었어요!`, '되돌리기', () => saveBarre(cur));
              }, stamped ? 'on' : '');
              bStamp.disabled = !canH; bStamp.ariaLabel = stamped ? `${idx + 1}회 출석 (${dt}), 누르면 취소` : `${idx + 1}회 미출석, 누르면 오늘 도장`;
              bStamp.append(el('b', { textContent: stamped ? '★ ' + (idx + 1) : String(idx + 1) }), el('span', { textContent: stamped ? dt.slice(5).replace('-', '.') : '도장' }));
              return bStamp;
            }));
            stampNote.textContent = used > r.total && r.total > 0 ? `기록된 도장(${used}개)이 설정한 총 횟수(${r.total}회)보다 많아요.` : '';
          }
        } else {
          const ym = date().slice(0, 7), goal = getRunGoal(), all = store.all('runs').sort((a, b) => (b.date ?? '').localeCompare(a.date ?? '') || (b.at ?? 0) - (a.at ?? 0));
          const curRuns = all.filter(r => r.date?.slice(0, 7) == ym), pastRuns = all.filter(r => r.date?.slice(0, 7) != ym);
          const curSum = roundKm(curRuns.reduce((a, r) => a + (Number.isFinite(r.km) ? r.km : 0), 0)), pct = goal > 0 ? Math.round(curSum / goal * 100) : 0;
          runSumCard.replaceChildren(el('p', { className: 'sum', style: 'margin:0 0 6px' }, `${+ym.slice(5, 7)}월 누적 ${curSum}km / 목표 ${num(goal)}km (${pct}%)`, ...(curSum >= goal ? [el('span', { className: 'gbadge', textContent: '월간 목표 달성!' })] : [])), bar(pct), small(curSum >= goal ? '이번 달 러닝 목표를 채웠어요!' : `목표까지 ${roundKm(goal - curSum)}km 남았어요.`));
          if (document.activeElement != goalIn) goalIn.value = goal;
          goalIn.disabled = goalBtn.disabled = !canH; lock('runs', runForm);
          const makeRunLi = r => el('li', { className: 'item', style: 'padding:8px 0' }, el('div', { style: 'flex:1;min-width:0' }, el('b', { textContent: `${r.date} · ${roundKm(r.km)}km` }), ...(r.note ? [el('small', { textContent: r.note })] : [])), Object.assign(cross(`${r.date} ${r.km}km 지우기`, () => { const m = r.date.slice(0, 7); remove('runs', { id: r.id, ...store.get('runs', r.id) }, `${r.date} ${r.km}km`, () => checkRunGoal(m)); checkRunGoal(m); }), { disabled: !canR }));
          runInfo.textContent = waitText('runs') || waitText('home') || (curRuns.length ? '' : '이번 달 러닝 기록이 아직 없어요.');
          runCurUl.replaceChildren(...curRuns.map(makeRunLi));
          const pastSum = roundKm(pastRuns.reduce((a, r) => a + (Number.isFinite(r.km) ? r.km : 0), 0));
          runPastWrap.replaceChildren(...(pastRuns.length ? [el('details', {}, el('summary', { textContent: `지난 달 기록 보기 (${pastRuns.length}건, 총 ${pastSum}km)` }), el('ul', {}, ...pastRuns.map(makeRunLi)))] : []));
        }
      };
    }],
    base: ['야구', ['games'], box => sport(box, w => {
      if (dday()) w.append(el('div', { className: 'next' }, el('span', { textContent: `프로야구 개막전 ${day(OPENING)}, KIA 대 키움 (광주)` }), el('b', { textContent: dday() == 'D-DAY' ? '오늘 개막!' : dday() }), el('span', { className: 'pill ours', textContent: '홈' })));
      const now = Date.now(), next = KIAGAMES.find(g => +g.at > now - 4 * 36e5), months = [...new Set(KIAGAMES.map(g => g.at.getMonth() + 1))], m = months.includes(S.basemonth) ? S.basemonth : next ? next.at.getMonth() + 1 : months.at(-1), rows = KIAGAMES.filter(g => g.at.getMonth() + 1 == m);
      w.append(el('h3', { textContent: `KIA 2027년 ${m}월 경기 ${rows.length}개` }), chips(months.map(k => k + '월'), m + '월', k => { S.basemonth = parseInt(k); live.draw(); }), el('ul', {}, ...rows.map(g => el('li', { className: 'game' }, el('span', { textContent: `${day(g.at)} ${clock(g.at)}` }), el('b', { textContent: g.vs }), el('span', { className: g.home ? 'pill ours' : 'pill', textContent: g.home ? '홈' : PARKS[g.vs] ?? '원정' })))),
        small('출처 : ', link('https://www.koreabaseball.com/Schedule/Schedule.aspx', 'KBO 공식 일정'), '. 2026년 12월 30일에 확인한 정규시즌 경기로, KBO가 날짜를 정한 8월 29일까지예요. 그 뒤 경기는 발표되면 넣을게요.'));
    },
      w => w.append(...clubs('야구')))],
    hoop: ['농구', ['home', 'games'], box => sport(box, w => {
      const now = Date.now(), soon = GAMES.filter(g => +g.at > now - 3 * 36e5); let m = 0; const kids = [];
      if (soon[0]) kids.push(el('div', { className: 'next' }, el('span', { textContent: '정관장 다음 경기, ' + left(soon[0].at) }), el('b', { textContent: `${day(soon[0].at)} ${clock(soon[0].at)} ${soon[0].vs}` }), pill(soon[0].home))); else kids.push(el('p', { className: 'empty', textContent: '2026-27 정규리그 일정이 모두 끝났어요.' }));
      // this month in full (played games with their score), then the months ahead; earlier months fold away
      const month = g => g.at.getFullYear() * 12 + g.at.getMonth(), t = new Date(), here = t.getFullYear() * 12 + t.getMonth(), waiting = new Set(soon);
      const row = g => el('li', { className: 'game' }, el('span', { textContent: `${day(g.at)} ${clock(g.at)}` }), el('b', {}, g.vs + ' ', el('span', { style: 'white-space:nowrap', textContent: g.us ? `${g.us}:${g.them} ${g.us > g.them ? '승' : '패'}` : waiting.has(g) ? '' : '끝난 경기' })), pill(g.home));
      const months = games => { const out = []; for (const g of games) { const k = g.at.getMonth() + 1; if (k != m) { m = k; out.push(el('h3', { textContent: `정관장 ${k}월` }), el('ul')); } out.at(-1).append(row(g)); } return out; };
      kids.push(...months(GAMES.filter(g => month(g) >= here))); m = 0;
      const past = GAMES.filter(g => month(g) < here); if (past.length) kids.push(el('details', {}, el('summary', { textContent: '지난달까지 경기 보기' }), ...months(past)));
      w.append(...kids, small('출처 : ', link('https://www.kbl.or.kr/match/schedule', 'KBL 공식 일정'), ' (2026년 12월 28일 확인). 일정이 바뀌면 자동으로 고쳐지지 않아요.'));
    }, w => {
      const kept = store.get('home', 'prefs')?.tier ?? S.tier ?? '일반', tier = kept == '레드' ? '블랙' : kept, now = Date.now(), next = GAMES.filter(g => g.home && +opens(g, tier) > now).slice(0, 3);
      w.append(el('h3', { textContent: '정관장 홈경기, 곧 열리는 예매' }), chips(['블랙', '일반'], tier, k => { S.tier = k; store.set('home', 'prefs', { tier: k }) || live.draw(); }),
        next.length ? el('ul', {}, ...next.map(g => { const o = opens(g, tier); return el('li', { className: 'sale' }, el('b', { textContent: `${day(o)} 15시 오픈` }), el('span', { className: 'when', textContent: left(o) }), el('small', { textContent: `${day(g.at)} ${clock(g.at)} ${g.vs}전` }), calFor(TICKETS.find(s => s.game == g.id && s.kind == tier))); })) : el('p', { className: 'empty', textContent: '남은 홈경기 예매가 없어요.' }), Object.assign(link(SHOPS.농구.정관장, '정관장 예매하러 가기'), { className: 'btn hot go' }), ...clubs('농구'));
    })],
    search: ['통합 검색', ['todo', 'memos', 'meetings', 'jobs', 'team'], box => {
      const SCATS = [['all', '전체'], ['todo', '할 일'], ['memos', '메모'], ['meetings', '회의록'], ['jobs', '맡긴 일'], ['team', '함께 만들기']];
      const qIn = el('input', { type: 'text', id: 'search-q', placeholder: '할 일·메모·회의록·맡긴 일·함께 만들기 통합 검색', ariaLabel: '통합 검색어', maxLength: 100, autocomplete: 'off', value: S.q ?? '' });
      const goBtn = el('button', { className: 'btn hot', textContent: '검색' });
      const f = el('form', { className: 'row' }, qIn, goBtn), catBar = el('div'), info = el('p', { className: 'empty', role: 'status' }), ul = el('ul');
      let remoteKey = '';
      const snippet = (hay, q) => {
        const clean = String(hay ?? '').replace(/\s+/g, ' ').trim();
        const idx = clean.toLowerCase().indexOf(q);
        if (idx < 0) return clean.slice(0, 90);
        const start = Math.max(0, idx - 26), end = Math.min(clean.length, idx + q.length + 54);
        return (start > 0 ? '…' : '') + clean.slice(start, end) + (end < clean.length ? '…' : '');
      };
      const collect = () => {
        const out = [];
        for (const r of store.all('todo')) {
          out.push({ col: 'todo', kind: '할 일', id: r.id, at: r.at ?? 0, title: r.text ?? '', body: `${r.cat ?? '업무'} ${when(r)}` });
        }
        for (const r of store.all('memos')) {
          const firstLine = String(r.text ?? '').split('\n')[0] || '메모';
          out.push({ col: 'memos', kind: '메모', id: r.id, at: r.fixed ?? r.at ?? 0, title: firstLine.slice(0, 60), body: r.text ?? '' });
        }
        for (const r of store.all('meetings')) {
          const body = [...(r.turns ?? []).map(t => t.text ?? ''), ...Object.values(r.sums ?? {})].join('\n');
          out.push({ col: 'meetings', kind: '회의록', id: r.id, at: r.at ?? 0, title: r.topic ?? '', body });
        }
        for (const r of store.all('jobs')) {
          const body = [r.form ?? '', ...(r.log ?? []).map(l => l.text ?? '')].join('\n');
          out.push({ col: 'jobs', kind: '맡긴 일', id: r.id, at: r.at ?? 0, title: r.text ?? '', body });
        }
        for (const r of store.all('team')) {
          const body = [r.form ?? '', r.draft ?? '', r.review?.text ?? '', ...Object.values(r.got ?? {}).map(g => g?.text ?? ''), ...(r.log ?? []).map(l => l.text ?? '')].join('\n');
          out.push({ col: 'team', kind: '함께 만들기', id: r.id, at: r.at ?? 0, title: r.text ?? '', body });
        }
        return out.sort((a, b) => (b.at ?? 0) - (a.at ?? 0));
      };
      const jump = item => {
        if (item.col == 'todo') { open('todo'); flashItem(item.id); }
        else if (item.col == 'memos') { open('memo'); flashItem(item.id); }
        else if (item.col == 'meetings') { open('log'); S.view = item.id; live.draw(); }
        else if (item.col == 'jobs') { open('jobs'); S.view = item.id; live.draw(); }
        else if (item.col == 'team') { open('team'); S.view = item.id; live.draw(); }
      };
      let timer = 0;
      const runExtra = q => {
        if (!q || q == remoteKey || !store.searchExtra) return;
        remoteKey = q;
        store.searchExtra(q).then(found => { if (found?.length && S.tab == 'search') live?.draw(); });
      };
      qIn.oninput = () => {
        S.q = qIn.value;
        const topIn = $('quick-q'); if (topIn && topIn.value != qIn.value) topIn.value = qIn.value;
        clearTimeout(timer); timer = setTimeout(() => runExtra(qIn.value.trim().toLowerCase()), 250);
        live.draw();
      };
      f.onsubmit = e => { e.preventDefault(); S.q = qIn.value; runExtra(qIn.value.trim().toLowerCase()); live.draw(); };
      box.append(f, catBar, info, ul);
      setTimeout(() => qIn.focus({ preventScroll: true }), 0);
      return () => {
        if (document.activeElement != qIn) qIn.value = S.q ?? '';
        const cat = S.sCat ?? 'all';
        catBar.replaceChildren(el('div', { className: 'gpick' }, ...SCATS.map(([k, label]) => {
          const b = btn(label, () => { S.sCat = k; live.draw(); }, 'chip'); b.ariaPressed = String(cat == k); return b;
        })));
        const rawQ = (S.q ?? '').trim(), q = rawQ.toLowerCase();
        if (!rawQ) {
          info.textContent = '검색어를 입력하면 할 일, 메모, 회의록, 맡긴 일, 함께 만들기의 제목과 본문을 한 번에 찾아요.';
          ul.replaceChildren();
          return;
        }
        runExtra(q);
        const terms = q.split(/\s+/).filter(Boolean);
        const items = collect().filter(item => {
          if (cat != 'all' && item.col != cat) return false;
          const hay = (item.title + '\n' + item.body).toLowerCase();
          return terms.every(t => hay.includes(t));
        });
        info.textContent = items.length ? `검색 결과 ${items.length}건` : `'${rawQ}'와 일치하는 기록이 없어요.`;
        ul.replaceChildren(...items.slice(0, 120).map(item => el('li', {}, el('button', { type: 'button', className: 'note', onclick: () => jump(item) },
          el('span', {}, el('i', { className: 'ot-tag', style: 'margin-right:6px', textContent: item.kind }), item.at ? at(item.at) : ''),
          el('b', { textContent: item.title.slice(0, 80) }),
          el('small', { textContent: snippet(item.body || item.title, terms[0]) })))));
      };
    }],
    guide: ['사용 설명서', [], box => {
      const infoCard = el('div', { className: 'gcard' });
      const dlFile = async (url, filename, mime) => {
        try {
          const res = await fetch(url, { cache: 'no-cache' });
          if (!res.ok) throw new Error('HTTP ' + res.status);
          const text = await res.text();
          const blob = new Blob([text], { type: mime });
          const href = URL.createObjectURL(blob);
          const a = Object.assign(document.createElement('a'), { href, download: filename });
          document.body.append(a); a.click(); a.remove();
          setTimeout(() => URL.revokeObjectURL(href), 1500);
          say(`'${filename}' 파일을 내려받았어요.`);
        } catch {
          say('설명서 파일을 불러오지 못했어요. 인터넷 연결이나 새로고침을 확인해 주세요.');
        }
      };
      const openGuide = Object.assign(link('./public/guide.html', '새 탭에서 설명서 보기'), { className: 'btn hot wide go', style: 'margin:0 0 8px' });
      const printBtn = btn('인쇄 / PDF 저장', () => {
        const w = window.open('./public/guide.html?print=1', '_blank');
        if (!w) location.href = './public/guide.html?print=1';
      });
      const mdBtn = btn('Markdown (.md) 내려받기', () => {
        const ver = appMeta.version || 'latest';
        dlFile('./public/USER_GUIDE.md', `찌닝오피스-사용설명서-${ver}.md`, 'text/markdown;charset=utf-8');
      });
      const htmlBtn = btn('HTML (.html) 내려받기', () => {
        const ver = appMeta.version || 'latest';
        dlFile('./public/guide.html', `찌닝오피스-사용설명서-${ver}.html`, 'text/html;charset=utf-8');
      });
      const btnRow = el('div', { className: 'row wrap', style: 'margin-top:0' }, printBtn, mdBtn, htmlBtn);
      const toc = el('div', { className: 'gcard', style: 'margin-top:12px' },
        el('h4', { textContent: '그림으로 따라 하는 매뉴얼 목차' }),
        el('ul', {},
          ...[
            '1. 찌닝 오피스 한눈에 보기 (전체 구조 그림, 층·탭 이동, 휴대폰 홈 화면 추가)',
            '2. 시작하기 (로그인, 다른 기기와 자동 동기화, 통합 검색, 이전 기록 더보기)',
            '3. 1층 업무 공간 따라 하기 (할 일·반복 일정, 맡긴 일·보내기 전 확인, 초과근무, 복무)',
            '4. 2층 자기개발 공간 따라 하기 (목표 나무, 공부 시간, 독서, AI챔피언, 언어, 운동)',
            '5. AI 회의·인사·함께 만들기 (AI에게 맡기기, 인사 탭 남은 한도, 서식·법령, 피클·뮤즈 카드)',
            '6. 내 데이터 백업·복원 (내 정보 제외 체크 옵션 포함)',
            '7. 자주 묻는 질문 (동기화·실수 삭제·새 화면 반영 해결법)',
            '8. 버전 정보 및 바뀐 점 (쉬운 말 요약)'
          ].map(t => el('li', { style: 'padding:5px 0;font-size:14px', textContent: t }))
        )
      );
      box.append(infoCard, openGuide, btnRow, toc, small('실제 화면 그림과 흐름도가 함께 담겨 있어요. 인쇄 창에서 "PDF로 저장"을 누르면 그림이 잘리지 않게 깔끔하게 보관할 수 있어요.'));
      const draw = () => {
        const v = appMeta.version || 'v2027-19';
        const u = appMeta.updatedAtKst || '최신 기준';
        infoCard.replaceChildren(
          el('h4', {}, '찌닝 오피스 사용자 매뉴얼 ', el('span', { className: 'gbadge', textContent: v })),
          el('p', { style: 'font-size:14px', textContent: `현재 버전: ${v}\n마지막 업데이트: ${u}` })
        );
      };
      draw();
      loadAppMeta().then(() => { if (S.tab == 'guide') draw(); });
      return draw;
    }]
  };
  const icon = r => `<svg viewBox="0 0 13 13" aria-hidden="true">${r.map(([x, y, w, h, c]) => `<path fill="${c}" d="M${x} ${y}h${w}v${h}h-${w}z"/>`).join('')}</svg>`, K = '#5c1c42';
  const ROOMS = {
    find: ['통합 검색', '#ffd9e8', ['search']],
    set: ['설정', '#ffd9e8', ['backup', 'guide']], // opened by the buttons under the picture
    clock: ['일정', '#a8dcff', ['plan', 'timer']], // opened by the two clocks in the picture, so it has no button of its own
    work: ['업무', '#ffb3cf', ['todo', 'jobs', 'skill', 'memo'], icon([[1, 1, 11, 8, K], [2, 2, 9, 6, '#a8e2ff'], [3, 3, 5, 1, '#fff'], [3, 5, 7, 1, '#fff'], [5, 9, 3, 2, K], [3, 11, 7, 1, K]])],
    meet: ['AI 회의', '#d0c6ff', ['meet', 'team', 'log', 'care'], icon([[1, 1, 11, 8, K], [2, 2, 9, 6, '#fff'], [4, 9, 2, 2, K], [3, 4, 1, 2, '#ff8a4c'], [6, 4, 1, 2, '#25b48c'], [9, 4, 1, 2, '#4c9bff']])],
    grow: ['자기개발', '#b6f0d8', ['study', 'book', 'goal', 'aichamp', 'lang', 'fitness'], icon([[1, 2, 11, 9, K], [2, 3, 4, 7, '#fff'], [7, 3, 4, 7, '#fff'], [3, 5, 2, 1, '#25b48c'], [3, 7, 2, 1, '#25b48c'], [8, 5, 2, 1, '#25b48c'], [8, 7, 2, 1, '#25b48c']])],
    play: ['취미생활', '#ffe28a', ['base', 'hoop'], icon([[3, 1, 7, 11, K], [1, 3, 11, 7, K], [2, 2, 9, 9, K], [3, 2, 7, 9, '#fff'], [2, 3, 9, 7, '#fff'], [4, 3, 1, 2, '#e0203c'], [3, 5, 1, 3, '#e0203c'], [4, 8, 1, 2, '#e0203c'], [8, 3, 1, 2, '#e0203c'], [9, 5, 1, 3, '#e0203c'], [8, 8, 1, 2, '#e0203c']])]
  };
  function open(tab) {
    saveMemo(); const [name, color, tabs] = Object.values(ROOMS).find(r => r[2].includes(tab)); if (S.tab != tab) S.view = '', S.card = null; S.tab = tab; sheet.style.setProperty('--b', color); $('title').textContent = name;
    const tb = $('tabs'); tb.classList.toggle('many', tabs.length > 4);
    tb.replaceChildren(...tabs.map(k => { const b = el('button', { type: 'button', textContent: T[k][0], role: 'tab', ariaSelected: String(k == tab) }); b.onclick = () => { open(k); tb.querySelector('[aria-selected=true]')?.focus(); }; return b; }));
    tb.querySelector('[aria-selected=true]')?.scrollIntoView({ inline: 'nearest', block: 'nearest' });
    $('body').replaceChildren(); $('body').scrollTop = 0; live = { deps: T[tab][1], draw: T[tab][2]($('body')) ?? (() => {}) }; live.draw(); if (!sheet.open) { sheet.showModal(); $('close').focus({ focusVisible: false }); if (!toast.hidden) sheet.append(toast); sheet.append(bell); }
  }
  const mainEl = document.querySelector('main'), navEl = document.querySelector('nav');
  const authGate = $('auth-gate'), authForm = $('auth-form'), authPw = $('auth-pw'), authSubmit = $('auth-submit'), authErr = $('auth-err');
  let authBusy = false, wasLocked = false;
  if (authForm && authPw && authSubmit) {
    authForm.onsubmit = async e => {
      e.preventDefault();
      if (authBusy || !store.S.authConfigured) return;
      const pw = authPw.value;
      if (!pw) { authPw.focus(); return; }
      authBusy = true;
      authSubmit.disabled = true;
      authSubmit.textContent = '확인하는 중…';
      if (authErr) authErr.textContent = '';
      const res = await store.signIn(pw);
      authBusy = false;
      authSubmit.disabled = !store.S.authConfigured;
      authSubmit.textContent = '입장하기';
      if (res?.ok) {
        authPw.value = '';
      } else {
        if (authErr) authErr.textContent = res?.error || store.S.authError || '비밀번호가 맞지 않아요.';
        authPw.select();
        authPw.focus();
      }
    };
  }
  function header() {
    const here = [M.S.claude == 'on' && '클로드', M.S.gemini == 'on' && '제미나이', M.S.gpt == 'on' && '챗GPT', (M.S.notion == 'on' || M.isPickleActive()) && '피클', M.S.relay == 'on' && '버드'].filter(Boolean);
    const s = store.S;
    const locked = s.mode == 'api' && s.status == 'auth';
    if (authGate) {
      authGate.hidden = !locked;
      if (mainEl) mainEl.hidden = locked;
      if (navEl) navEl.hidden = locked;
      if (locked) {
        if (sheet.open) sheet.close();
        if (authErr) authErr.textContent = s.authError || '';
        if (authPw) authPw.disabled = !s.authConfigured || authBusy;
        if (authSubmit) authSubmit.disabled = !s.authConfigured || authBusy;
        if (!wasLocked && authPw && !authPw.disabled) setTimeout(() => authPw.focus(), 0);
      } else if (wasLocked) {
        requestAnimationFrame(() => window.dispatchEvent(new Event('resize')));
      }
      wasLocked = locked;
    }
    $('state').replaceChildren(el('b', { textContent: M.S.claude == 'wait' ? '출근하는 중' : here.length ? here.join(', ') + ' 참석 중' : isExternal() ? (s.mode == 'api' ? (s.user ? '동기화 연결됨' : '로그인 필요') : '독립 웹앱 · 로컬 저장') : '모두 자리 비움' }));
    const readyNote = s.mode == 'api'
      ? '서버 DB와 PC·모바일이 자동 동기화 중이에요. 적은 내용은 바로 저장돼요.'
      : s.mode == 'local'
        ? '이 브라우저에 자동 저장 중이에요. Vercel DB 환경변수를 연결하면 PC·모바일이 자동 동기화돼요.'
        : '하트가 뜬 물건을 누르면 기능 창이, 회의실의 비서를 누르면 그 비서의 앱이나 사이트가 열려요. 2층, 1층 표지를 누르면 그 층만 크게 보여요. 적은 내용은 저절로 저장돼요.';
    $('note').textContent = s.saving == 'failed' ? '아직 저장하지 못한 내용이 있어요. 이 화면을 닫지 말고 다시 시도해 주세요.' : {
      loading: '저장해 둔 내용을 불러오는 중이에요…',
      auth: s.authError || '비밀번호를 입력해 로그인해 주세요.',
      slow: s.authError || '저장한 내용을 아직 불러오지 못했어요. 인터넷 연결을 확인해 주세요.',
      off: '저장 공간을 열 수 없어요. 새로고침하거나 로그인 상태를 확인해 주세요.',
      ready: readyNote
    }[s.status] ?? readyNote;
    const auth = $('authbar');
    if (auth) {
      if (s.mode == 'api' && s.user) {
        auth.hidden = false;
        auth.replaceChildren(
          el('span', { className: 'auth-u', textContent: 'PC·모바일 자동 동기화' }),
          btn('동기화', async () => { await store.refresh(); if (M.S.pickleApi == 'on') await M.pollPickle(false); say('최신 데이터를 동기화했어요.'); }),
          btn('로그아웃', () => store.signOut())
        );
      } else {
        auth.hidden = true;
        auth.replaceChildren();
      }
    }
  }
  store.on(name => { if (name == 'status' || name == 'saving') { header(); if (name == 'saving' && store.S.saving == 'failed') say('저장하지 못했어요.', '다시 시도', store.retry); } if (S.memo != null && name == 'home' && store.can('home') && document.activeElement?.id != 'memo') saveMemo(); if (sheet.open && (name == 'status' || live?.deps.includes(name))) live.draw(); });
  const badge = () => { const n = J.waiting(), b = $('go-work'); if (!b) return; let e = b.querySelector('.badge'); if (!n) return e?.remove(); if (!e) b.append(e = el('span', { className: 'badge' })); e.textContent = n; e.ariaLabel = `확인할 보고 ${n}개`; };
  J.on((why, job) => {
    if (why == 'came') { if (!(sheet.open && S.tab == 'jobs' && (!S.view || S.view == job.id))) say(M.NAME[job.who] + '의 보고가 왔어요.', '보고 보기', () => { open('jobs'); S.view = job.id; live.draw(); }); return; }
    if (why != 'text') badge(); if (sheet.open && S.tab == 'jobs') live.draw(why);
  });
  store.on(name => { if (name == 'jobs') badge(); });
  G.on((why, x) => { if (why == 'came') { if (!(sheet.open && S.tab == 'team' && S.view == x.id)) say('함께 만든 결과물이 나왔어요.', '결과 보기', () => { open('team'); S.view = x.id; live.draw(); }); return; } if (sheet.open && S.tab == 'team') live.draw(why); });
  M.on((why, x) => { if (why == 'pickle_done') say(`피클 결과 ${x?.count || 1}건을 오피스에 반영했어요.`); if (why == 'minutes_saved') say(`노션 하위 페이지 "${x?.title || 'AI 회의록'}"로 저장했어요.`, x?.url ? '열기' : '', x?.url || ''); if (why != 'text') header(); if (sheet.open && live?.deps.includes('meeting')) live.draw(why); });
  const close = () => { saveMemo(); sheet.close(); }; $('close').onclick = close; sheet.addEventListener('close', () => { saveMemo(); document.body.append(toast, bell, $('guard')); $('guard').hidden = true; }); sheet.onclick = e => { if (e.target == sheet && e.clientY < sheet.getBoundingClientRect().top) close(); };
  for (const [k, [name, color, tabs, svg]] of Object.entries(ROOMS)) if (svg) { const b = el('button', { type: 'button', id: 'go-' + k, innerHTML: svg }); b.append(name); b.style.setProperty('--b', color); b.onclick = () => window.office?.visit(tabs[0]) ?? open(tabs[0]); $('nav').append(b); }
  // money that runs out is told by a small mark on the AI 회의 button, not by a sign in the picture
  const alarm = () => { const n = window.care.news(), b = $('go-meet'); if (!b) return; let e = b.querySelector('.badge'); if (!n) return e?.remove(); if (!e) b.append(e = el('span', { className: 'badge', textContent: '!' })); e.ariaLabel = e.title = n.text; }; alarm(); store.on(n => { if (['home', 'meetings', 'jobs', 'team', 'status'].includes(n)) alarm(); }); setInterval(alarm, 6e5);
  let appMeta = { version: 'v2027-24', cacheName: 'jjining-office-v2027-24', updatedAtKst: '' }, appMetaLoaded = false;
  function applyAppVer() {
    const badge = $('app-ver');
    if (badge && appMeta.version) badge.textContent = appMeta.version;
  }
  async function loadAppMeta() {
    if (appMetaLoaded) return appMeta;
    try {
      const res = await fetch('./version.json', { cache: 'no-cache' });
      if (res.ok) {
        const d = await res.json();
        if (d && typeof d == 'object') {
          appMeta = { ...appMeta, ...d };
          appMetaLoaded = true;
          applyAppVer();
        }
      }
    } catch {}
    return appMeta;
  }
  $('keep').onclick = () => open('backup');
  const guideBtn = $('guide-open');
  if (guideBtn) guideBtn.onclick = () => open('guide');
  loadAppMeta();
  const qForm = $('quick-search'), qInput = $('quick-q');
  if (qForm && qInput) {
    qForm.onsubmit = e => { e.preventDefault(); S.q = qInput.value.trim(); S.sCat = 'all'; open('search'); };
  }
  window.panels = { open(tab) { if (tab == 'plan') S.day = S.month = S.whose = ''; open(tab); }, test: { turnOf, stateOf, date } }; header(); tick(); ring(); if (T[S.tab]) open(S.tab);
}
