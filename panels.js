// The four big buttons and the panels that rise from the bottom.
{
  const $ = id => document.getElementById(id), el = (t, p = {}, ...kids) => { const e = Object.assign(document.createElement(t), p); e.append(...kids); return e; };
  const btn = (text, onclick, cls = 'btn') => el('button', { type: 'button', className: cls, textContent: text, onclick });
  const { GAMES, SALES, SHOPS, KIA, day, clock, opens, left } = window.facts, sheet = $('sheet'), M = window.meeting;
  const small = (...kids) => el('p', { className: 'small' }, ...kids), link = (href, t) => el('a', { href, target: '_blank', rel: 'noopener', textContent: t });
  let live = null, S = Object.assign({ tab: '', topic: '', mine: '', part: '경기 일정', view: '', memo: null }, window.claude?.hot?.data?.S);
  window.claude?.hot?.snapshot?.(() => ({ S: { ...S, tab: sheet.open ? S.tab : '' } }));

  // ---- a short message at the bottom, with one thing to press
  let hush = 0; const toast = $('toast');
  function say(text, label, act) { clearTimeout(hush); (sheet.open ? sheet : document.body).append(toast); toast.replaceChildren(el('span', { textContent: text }), ...(label ? [btn(label, () => { toast.hidden = true; act(); })] : [])); toast.hidden = false; hush = setTimeout(() => toast.hidden = true, 8000); }
  function remove(name, row, title, undone) { const { id, ...data } = row; store.del(name, id); say(`'${title.slice(0, 14)}${title.length > 14 ? '…' : ''}' 지웠어요`, '되돌리기', () => { store.set(name, id, data); undone?.(); }); }

  // ---- lists : rows stay in place, only what changed is redrawn
  const sync = (box, rows, make) => { const old = new Map([...box.children].map(e => [e.key, e])); rows.forEach((r, i) => { let e = old.get(r.id); if (!e) { e = make(r); e.key = r.id; } else old.delete(r.id); e.fill(r); if (box.children[i] != e) box.insertBefore(e, box.children[i] ?? null); }); for (const e of old.values()) e.remove(); };
  const waitText = name => store.can(name) ? '' : store.S.status == 'off' ? '이 브라우저의 저장소를 열 수 없어요. 시크릿 창이 아닌지 확인해 주세요.' : store.S.status == 'slow' ? '아직 불러오지 못했어요. 인터넷 연결을 확인해 주세요.' : '불러오는 중이에요…';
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
  function turnOf(r, now = new Date()) { // the day this turn began, and the day of the next one
    const t = shift(now, 0);
    if (r.repeat == '매일') return [t, shift(t, 1)];
    if (r.repeat == '매주') { const s = shift(t, -((t.getDay() - r.day + 7) % 7)); return [s, shift(s, 7)]; }
    const s = monthDay(t.getFullYear(), t.getMonth(), r.day), k = s > t ? -1 : 0; return [monthDay(t.getFullYear(), t.getMonth() + k, r.day), monthDay(t.getFullYear(), t.getMonth() + k + 1, r.day)];
  }
  function stateOf(r) { if (!r.repeat) return { done: !!r.done, rest: false, next: '' }; const [s, n] = turnOf(r), early = date(s) < (r.from ?? ''), done = !early && (r.last ?? '') >= date(s); return { done, early, rest: early || done && r.last < date(), next: r.repeat != '매일' && (early || done) ? `다음 ${day(n)}` : '' }; }
  const when = r => !r.repeat ? '한 번' : r.repeat == '매일' ? '매일' : r.repeat == '매주' ? `매주 ${DOW[r.day]}` : `매월 ${r.day}일`;
  const choose = (names, now, label, act) => { const s = el('select', { ariaLabel: label }, ...names.map(([v, t]) => el('option', { value: v, textContent: t }))); s.value = String(now); s.onchange = () => act(s.value); return s; };
  function picker(v, change) { // the row that sets 업무 or 개인 and how often
    const box = el('div', { className: 'pick' }), draw = () => box.replaceChildren(...['업무', '개인'].map(n => { const b = btn(n, () => { v.cat = n; draw(); change(); }, 'chip ' + (n == '업무' ? 'job' : 'own')); b.ariaPressed = String(v.cat == n); return b; }),
      choose([['', '한 번만'], ['매일', '매일'], ['매주', '매주'], ['매월', '매월']], v.repeat, '반복', x => { v.repeat = x; v.day = x == '매주' ? new Date().getDay() : x == '매월' ? new Date().getDate() : 0; draw(); change(); }),
      ...(v.repeat == '매주' ? [choose([1, 2, 3, 4, 5, 6, 0].map(n => [n, DOW[n] + '요일']), v.day, '요일', x => { v.day = +x; change(); })] : v.repeat == '매월' ? [choose(Array.from({ length: 31 }, (_, i) => [i + 1, i + 1 + '일']), v.day, '날짜', x => { v.day = +x; change(); })] : []));
    draw(); return box;
  }
  const fresh = { cat: '업무', repeat: '', day: 0 };
  function overtimeBox() {
    const OT = window.overtimeTracker;
    const sec = el('section', { className: 'ot' });
    if (!OT) return Object.assign(sec, { draw() { sec.hidden = true; } });
    const DAY_LABEL = { weekday: '평일', weekend: '주말', holiday: '휴일' };
    let ym = date().slice(0, 7), parsed = { rows: [], errors: [] }, previewUrl = '';
    const shiftYm = delta => { const [y, m] = ym.split('-').map(Number), d = new Date(y, m - 1 + delta, 1); ym = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; draw(); };

    const head = el('div', { className: 'ot-head' }), barWrap = el('div', { className: 'ot-bar' }), body = el('div', { className: 'ot-sec' });
    // 월 목표 + 유연 설정 (출근·퇴근·휴게시간)
    const goalIn = el('input', { type: 'number', id: 'ot-goal', min: 1, max: 300, step: 'any', inputMode: 'decimal', ariaLabel: '월 목표 시간' });
    const flexStart = el('input', { type: 'time', id: 'ot-flex-start', ariaLabel: '유연 출근' });
    const flexEnd = el('input', { type: 'time', id: 'ot-flex-end', ariaLabel: '유연 퇴근' });
    const flexBreak = el('input', { type: 'number', id: 'ot-flex-break', min: 0, max: 240, inputMode: 'numeric', ariaLabel: '유연 휴게 분' });
    const flexForm = el('form', { noValidate: true },
      el('div', { className: 'ot-two' }, el('label', {}, '월 목표(시간)', goalIn), el('label', {}, '유연 출근', flexStart), el('label', {}, '유연 퇴근', flexEnd), el('label', {}, '휴게(분)', flexBreak)),
      el('button', { className: 'btn hot wide', textContent: '목표·유연 설정 저장' }));
    flexForm.onsubmit = e => {
      e.preventDefault();
      const g = +goalIn.value, start = flexStart.value, end = flexEnd.value, breakMin = +flexBreak.value;
      const cur = OT.get();
      OT.save({ ...cur, ...(Number.isFinite(g) && g > 0 ? { goalHours: g } : {}), flex: { start, end, breakMin } });
      say('초과·유연 설정을 저장했어요.'); draw();
    };

    // 이미지 드래그 앤 드롭(dragover/drop) 및 붙여넣기(paste) 미리보기
    const fileIn = el('input', { type: 'file', id: 'ot-file', accept: 'image/*', hidden: true, ariaLabel: '근무표 이미지' });
    const dropLabel = el('span', { textContent: '이미지 드래그·드롭 / 붙여넣기 / 클릭' });
    const imgEl = el('img', { className: 'ot-preview', alt: '이미지 미리보기', hidden: true });
    const imgClear = btn('이미지 지우기', e => { e.stopPropagation(); if (previewUrl) URL.revokeObjectURL(previewUrl); previewUrl = ''; imgEl.src = ''; imgEl.hidden = true; imgClear.hidden = true; }, 'btn');
    imgClear.hidden = true; imgClear.style.marginTop = '8px';
    const showImage = file => {
      if (!file || !String(file.type ?? '').startsWith('image/')) return;
      if (previewUrl) URL.revokeObjectURL(previewUrl);
      previewUrl = URL.createObjectURL(file);
      imgEl.src = previewUrl; imgEl.hidden = false; imgClear.hidden = false;
    };
    const dropZone = el('div', { className: 'ot-drop', id: 'ot-drop', tabIndex: 0, role: 'button', ariaLabel: '이미지 드롭 또는 붙여넣기 영역' }, dropLabel, imgEl, el('div', {}, imgClear), fileIn);
    dropZone.onclick = e => { if (e.target != imgClear && e.target != fileIn) fileIn.click(); };
    fileIn.onchange = () => { if (fileIn.files?.[0]) showImage(fileIn.files[0]); fileIn.value = ''; };
    dropZone.addEventListener('dragover', e => { e.preventDefault(); dropZone.classList.add('over'); });
    dropZone.addEventListener('dragleave', () => dropZone.classList.remove('over'));
    dropZone.addEventListener('drop', e => { e.preventDefault(); dropZone.classList.remove('over'); const f = e.dataTransfer?.files?.[0]; if (f) showImage(f); });
    const onPaste = e => {
      const items = [...(e.clipboardData?.items ?? [])];
      const imgItem = items.find(it => it.type?.startsWith('image/'));
      if (imgItem) { const f = imgItem.getAsFile(); if (f) showImage(f); }
    };
    dropZone.addEventListener('paste', onPaste);

    // 줄바꿈 텍스트 입력란 -> 미리보기 표 -> skip / overwrite 반영
    const txtIn = el('textarea', { id: 'ot-text', className: 'ot-txt', placeholder: 'YYYY-MM-DD HH:MM~HH:MM 휴게분\n2026-12-29 18:00~21:00 0\n2026-12-27 09:00~14:00 60', ariaLabel: '초과근무 줄바꿈 입력', value: S.otText ?? '' });
    txtIn.addEventListener('paste', onPaste);
    const previewWrap = el('div', { className: 'grid' }), importActs = el('div', { className: 'row wrap' }), logUl = el('ul');
    const doParse = () => { S.otText = txtIn.value; parsed = OT.parseScheduleText(txtIn.value); drawPreview(); };
    txtIn.oninput = doParse;
    const applyImport = mode => {
      if (!parsed.rows.length) return;
      const res = OT.importScheduleRows(parsed.rows, { mode });
      say(`반영 ${res.total}건 (추가 ${res.added}, 덮어쓰기 ${res.overwritten}, 건너뜀 ${res.skipped})`);
      txtIn.value = S.otText = ''; parsed = { rows: [], errors: [] }; draw();
    };
    const drawPreview = () => {
      if (!parsed.rows.length && !parsed.errors.length) { previewWrap.replaceChildren(); importActs.replaceChildren(); return; }
      const tbl = parsed.rows.length ? el('table', {},
        el('thead', {}, el('tr', {}, ...['날짜', '구분', '시간', '휴게', '인정', '상태'].map(h => el('th', { textContent: h })))),
        el('tbody', {}, ...parsed.rows.map(r => el('tr', {},
          el('td', { textContent: r.date }),
          el('td', { textContent: DAY_LABEL[r.dayType] ?? r.dayType }),
          el('td', { textContent: `${r.start}~${r.end}` }),
          el('td', { className: 'n', textContent: r.dayType == 'weekday' ? '공제60분' : `${r.breakMin}분` }),
          el('td', { className: 'n', textContent: OT.formatMinutes(r.otMin) }),
          el('td', {}, el('span', { className: 'ot-tag' + (r.exists ? ' dup' : ''), textContent: r.exists ? '중복' : '신규' })))))) : null;
      previewWrap.replaceChildren(...(tbl ? [tbl] : []), ...(parsed.errors.length ? [el('p', { className: 'small', textContent: `형식 오류 ${parsed.errors.length}줄 (${parsed.errors.map(e => e.lineNo + '행').join(', ')})` })] : []));
      importActs.replaceChildren(...(parsed.rows.length ? [btn('건너뛰기 반영 (skip)', () => applyImport('skip'), 'btn hot'), btn('덮어쓰기 반영 (overwrite)', () => applyImport('overwrite'), 'btn')] : []));
    };

    body.append(flexForm, el('div', { className: 'ot-sec' }, dropZone, txtIn, previewWrap, importActs), el('div', { className: 'ot-sec' }, logUl));
    sec.append(head, barWrap, body);

    function draw() {
      const sum = OT.monthSummary(ym), opened = !!S.otOpen;
      const [y, m] = sum.ym.split('-').map(Number);
      head.replaceChildren(
        el('div', { style: 'display:flex;align-items:center;gap:6px' },
          Object.assign(btn('◀', () => shiftYm(-1)), { ariaLabel: '이전 달', style: 'min-height:36px;padding:2px 8px' }),
          el('b', { textContent: `${y}년 ${m}월 초과근무` }),
          Object.assign(btn('▶', () => shiftYm(1)), { ariaLabel: '다음 달', style: 'min-height:36px;padding:2px 8px' })),
        el('div', { style: 'display:flex;align-items:center;gap:8px' },
          el('span', { textContent: `${OT.formatMinutes(sum.totalMin)} / ${sum.goalHours}시간 (${sum.pct}%)` }),
          Object.assign(btn(opened ? '접기' : '펼치기', () => { S.otOpen = !S.otOpen; draw(); }), { style: 'min-height:36px;padding:2px 10px' })));
      barWrap.replaceChildren(bar(sum.pct));
      body.hidden = !opened;
      if (opened) {
        if (document.activeElement != goalIn) goalIn.value = sum.goalHours;
        if (document.activeElement != flexStart) flexStart.value = sum.flex.start;
        if (document.activeElement != flexEnd) flexEnd.value = sum.flex.end;
        if (document.activeElement != flexBreak) flexBreak.value = sum.flex.breakMin;
        if (txtIn.value.trim()) parsed = OT.parseScheduleText(txtIn.value);
        drawPreview();
        logUl.replaceChildren(...sum.items.map(r => el('li', { className: 'item' },
          el('div', { style: 'flex:1;min-width:0;padding:6px 0' },
            el('b', { textContent: `${r.date} (${DAY_LABEL[r.dayType] ?? r.dayType}) ${r.start}~${r.end}` }),
            el('small', { textContent: `인정 ${OT.formatMinutes(r.otMin)}` + (r.dayType == 'weekday' ? ' · 공제 60분' : ` · 휴게 ${r.breakMin}분`) })),
          cross(`${r.date} 초과근무 지우기`, () => { OT.removeLog(r.date); draw(); }))));
      }
    }
    return Object.assign(sec, { draw });
  }
  function todos(box) {
    const ot = overtimeBox();
    const i = el('input', { type: 'text', id: 'todo-new', placeholder: '새 할 일', ariaLabel: '새 할 일', maxLength: 200, autocomplete: 'off' }), f = el('form', { className: 'row' }, i, el('button', { className: 'btn hot', textContent: '추가' })), info = el('p', { className: 'empty', role: 'status' });
    f.onsubmit = e => { e.preventDefault(); const text = i.value.trim(); if (text && store.add('todo', { text, done: false, ...fresh, from: date() })) i.value = ''; };
    const parts = ['업무', '개인'].map(n => { const h = el('h3', { className: n == '업무' ? 'job' : 'own' }), ul = el('ul'); return [n, h, ul]; });
    const make = r0 => {
      const now = () => store.get('todo', r0.id), c = el('input', { type: 'checkbox' }), t = el('span'), tag = btn('', () => { const v = now(); if (edit.firstChild) return edit.replaceChildren(); const n = { cat: v.cat ?? '업무', repeat: v.repeat ?? '', day: v.day ?? 0 }; edit.replaceChildren(picker(n, () => { const o = now(); if (!o) return; const same = o.repeat == n.repeat && o.day == n.day; store.edit('todo', r0.id, same ? { cat: n.cat } : { ...n, done: false, last: '', from: date() }); })); }, 'tag2'), l = el('label', {}, c, t), x = cross('', () => remove('todo', { id: r0.id, ...now() }, now().text)), edit = el('div');
      c.onchange = () => store.edit('todo', r0.id, now().repeat ? { last: c.checked ? date() : '' } : { done: c.checked });
      return Object.assign(el('li', { className: 'todo' }, l, tag, x, edit), { fill(r) { const s = stateOf(r); c.checked = s.done; c.disabled = s.early || !store.can('todo'); t.textContent = r.text; l.className = s.done ? 'done' : s.early ? 'later' : ''; tag.textContent = when(r) + (s.next ? `, ${s.next}` : ''); tag.ariaLabel = `${r.text}, ${tag.textContent}, 분류와 반복 바꾸기`; x.ariaLabel = r.text + ' 지우기'; tag.disabled = x.disabled = !store.can('todo'); } });
    };
    box.append(ot, f, picker(fresh, () => {}), info, ...parts.flatMap(([, h, ul]) => [h, ul]));
    return () => {
      ot.draw();
      const rows = store.all('todo').map(r => [r, stateOf(r)]).sort((a, b) => a[1].rest - b[1].rest).map(r => r[0]); lock('todo', f); info.textContent = waitText('todo') || (rows.length ? '' : '아직 할 일이 없어요. 위에 적고 추가를 눌러 보세요.');
      for (const [n, h, ul] of parts) { const mine = rows.filter(r => (r.cat ?? '업무') == n), open = mine.filter(r => { const s = stateOf(r); return !s.done && !s.early; }).length; h.hidden = !mine.length; h.textContent = `${n} : ${open ? open + '개 남음' : '모두 끝!'}`; sync(ul, mine, make); }
    };
  }
  // ---- 일정 : one month at a time. Whose it is decides the colour; the names of the people are kept with 찌닝's own data, not here
  const ymd = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
  const onDay = (r, d) => d >= r.from && d <= (r.to || (r.repeat ? '9999' : r.from)) && (!r.repeat || ymd(d).getDay() == ymd(r.from).getDay()) && !r.skip?.includes(d);
  function planner(box) {
    const WHO = ['me', 'mate', 'us'], names = () => ({ me: '나', mate: '가족', us: '같이', ...store.get('home', 'people') });
    const nav = el('div', { className: 'month' }), legend = el('div'), grid = el('div', { className: 'cal' }), add = btn('일정 추가', () => write(null), 'btn hot wide'), pen = el('div'), head = el('div', { className: 'month' }), info = el('p', { className: 'empty', role: 'status' }), ul = el('ul');
    box.append(nav, legend, grid, add, pen, head, info, ul);
    const go = n => { const m = S.month ? ymd(S.month) : new Date(); S.month = n ? date(new Date(m.getFullYear(), m.getMonth() + n, 1)) : ''; S.day = ''; live.draw(); };
    function write(r, d) { // the form for a new event, or for changing one; d is the day that was pressed
      const v = { text: r?.text ?? '', from: r?.from ?? (S.day || (S.month > date() ? S.month : date())), to: r?.to ?? '', who: r?.who ?? 'me', repeat: r?.repeat ?? '' }, close = () => pen.replaceChildren();
      const t = el('input', { type: 'text', id: 'plan-text', placeholder: '무슨 일정인가요?', ariaLabel: '일정 이름', maxLength: 100, autocomplete: 'off', value: v.text }), a = el('input', { type: 'date', id: 'plan-from', required: true, value: v.from }), z = el('input', { type: 'date', id: 'plan-to', value: v.to }), w = el('input', { type: 'checkbox', checked: !!v.repeat }), who = el('div'), bad = el('p', { className: 'small', role: 'alert' });
      const draw = () => who.replaceChildren(el('div', { className: 'chips' }, ...WHO.map(k => { const b = btn(names()[k], () => { v.who = k; draw(); }, 'chip ' + k); b.ariaPressed = String(k == v.who); return b; }))); draw();
      const f = el('form', { className: 'plan' }, el('h3', { textContent: r ? '일정 고치기' : '새 일정' }), t, who, el('div', { className: 'dates' }, el('label', {}, '시작하는 날', a), el('label', {}, '끝나는 날 (없으면 비워 두기)', z)), el('label', { className: 'week' }, w, '매주 같은 요일에 반복'), bad,
        el('div', { className: 'row wrap' }, el('button', { className: 'btn hot', textContent: r ? '고치기' : '추가' }), btn('그만두기', close), ...(r?.repeat ? [btn(`${day(ymd(d))} 하루만 지우기`, () => { store.edit('plan', r.id, { skip: [...(store.get('plan', r.id)?.skip ?? []), d] }); close(); })] : []), ...(r ? [btn(r.repeat ? '반복 모두 지우기' : '지우기', () => { remove('plan', { id: r.id, ...store.get('plan', r.id) }, r.text); close(); })] : [])));
      f.onsubmit = e => {
        e.preventDefault(); const text = t.value.trim(); if (!text) { bad.textContent = '일정 이름을 적어 주세요.'; return t.focus(); } if (z.value && z.value < a.value) { bad.textContent = '끝나는 날이 시작하는 날보다 빨라요.'; return z.focus(); }
        const data = { text, from: a.value, to: z.value, who: v.who, repeat: w.checked ? '매주' : '' }; if (!data.repeat && data.to == data.from) data.to = '';
        if (r ? store.edit('plan', r.id, { ...data, cut: r.cut && text == r.text }) : store.add('plan', data)) { S.month = ''; if (data.from.slice(0, 7) != date().slice(0, 7)) S.month = (d ?? data.from).slice(0, 8) + '01'; close(); live.draw(); }
      };
      pen.replaceChildren(f); f.scrollIntoView({ block: 'nearest' }); if (!r) t.focus({ preventScroll: true });
    }
    return () => {
      const can = store.can('plan'), n = names(), today = date(), base = S.month ? ymd(S.month) : new Date(), y = base.getFullYear(), m = base.getMonth(), last = new Date(y, m + 1, 0).getDate(), all = store.all('plan').filter(r => !S.whose || r.who == S.whose), long = r => !r.repeat && r.to ? 0 : 1;
      const at = d => all.filter(r => onDay(r, d)).sort((a, b) => long(a) - long(b) || a.from.localeCompare(b.from) || a.at - b.at), key = k => date(new Date(y, m, k)); add.disabled = !can;
      nav.replaceChildren(Object.assign(btn('◀', () => go(-1)), { ariaLabel: '지난달' }), el('h3', { textContent: `${y}년 ${m + 1}월` }), Object.assign(btn('▶', () => go(1)), { ariaLabel: '다음 달' }));
      legend.replaceChildren(el('div', { className: 'chips' }, ...['', ...WHO].map(k => { const b = btn(k ? n[k] : '모두', () => { S.whose = k; live.draw(); }, 'chip ' + k); b.ariaPressed = String(k == (S.whose ?? '')); return b; })));
      grid.replaceChildren(...[...DOW].map(d => el('b', { textContent: d })), ...Array.from({ length: new Date(y, m, 1).getDay() }, () => el('i')), ...Array.from({ length: last }, (_, i) => {
        const d = key(i + 1), rows = at(d), w = ymd(d).getDay(), b = btn('', () => { S.day = S.day == d ? '' : d; live.draw(); }, 'day' + (d == today ? ' now' : '') + (d == S.day ? ' on' : '') + (w ? w == 6 ? ' sat' : '' : ' sun'));
        b.ariaLabel = `${m + 1}월 ${i + 1}일, 일정 ${rows.length}개`; b.ariaPressed = String(d == S.day);
        b.append(el('span', { textContent: i + 1 }), ...rows.slice(0, rows.length > 3 ? 2 : 3).map(r => el('em', { className: r.who, textContent: long(r) || d == r.from || !w || !i ? r.text : '\u00a0' })), ...(rows.length > 3 ? [el('small', { textContent: `+${rows.length - 2}` })] : [])); return b;
      }));
      const now = today.slice(0, 7) == key(1).slice(0, 7), first = S.day || (now && !S.past ? today : key(1)), end = S.day || key(last), out = [];
      for (let d = ymd(first); date(d) <= end; d = shift(d, 1)) for (const r of at(date(d))) if (long(r) || S.day || date(d) == r.from || date(d) == first) out.push([date(d), r]);
      head.replaceChildren(el('h3', { textContent: S.day ? day(ymd(S.day)) + ' 일정' : now && !S.past ? '오늘부터 이달 말까지' : `${m + 1}월 일정` }), ...(S.day ? [btn('한 달 보기', () => { S.day = ''; live.draw(); })] : now ? [btn(S.past ? '오늘부터 보기' : '지난 일정도', () => { S.past = !S.past; live.draw(); })] : []));
      info.textContent = waitText('plan') || (out.length ? '' : '적힌 일정이 없어요.');
      ul.replaceChildren(...out.map(([d, r]) => { const b = btn('', () => write(r, d), 'ev'); b.append(el('span', { textContent: long(r) || !r.to ? day(ymd(d)) : `${day(ymd(r.from))} ~ ${day(ymd(r.to))}` }), el('b', { textContent: r.text + (r.cut ? '…' : '') }), el('i', { className: r.who, textContent: n[r.who] ?? '' })); b.ariaLabel = `${b.textContent}, 고치기`; b.disabled = !can; return el('li', {}, b); }));
    };
  }
  // ---- 맡긴 일 : give work to one AI, read the report, send it back or approve it
  const J = window.jobs, WORD = { work: '일하는 중', report: '보고 왔어요', stuck: '멈춰 있어요', ok: '승인했어요' }, at = t => { const d = new Date(t); return `${d.getMonth() + 1}/${d.getDate()} ${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`; };
  const area = (id, hint, key) => { const t = el('textarea', { id, className: 'short', placeholder: hint, ariaLabel: hint, maxLength: 5000, value: S[key] ?? '' }); t.oninput = () => S[key] = t.value; return t; };
  function desk(box) {
    let was = null, draw; return why => { const j = S.view && store.can('jobs') ? store.get('jobs', S.view) : null; if (S.view && store.can('jobs') && !j) S.view = ''; if (was !== S.view) { was = S.view; box.replaceChildren(); $('body').scrollTop = 0; draw = S.view ? oneJob(box, S.view) : deskList(box); } draw(why); };
  }
  function deskList(box) {
    const t = area('job-new', '맡길 일', 'order'), who = el('div'), kind = el('div'), go = btn('맡기기', () => { const text = t.value.trim(); if (!text) return t.focus(); if (J.give(text, S.who, S.form)) { t.value = S.order = ''; } else if (J.errors.get('__guard__')) say(J.errors.get('__guard__')); }, 'btn hot wide'), info = el('p', { className: 'empty', role: 'status' }), list = el('div');
    box.append(el('h3', { textContent: '무엇을 맡길까요?' }), kind, t, who, go, info, list);
    return why => {
      if (why == 'text') return; const can = J.WHO.filter(J.ready); if (!can.includes(S.who)) S.who = can[0]; who.replaceChildren(el('div', { className: 'chips' }, ...can.map(w => { const c = btn(M.NAME[w], () => { S.who = w; live.draw(); }, 'chip'); c.ariaPressed = String(w == S.who); return c; })));
      S.form ??= '글'; kind.replaceChildren(chips(J.FORMS, S.form, f => { S.form = f; live.draw(); })); t.placeholder = { 글: '예 : 팀 점심 모임 안내문을 짧게 써 줘', 표: '예 : 다과비 정산표. 과자 3개 2,000원씩, 음료 10개 1,500원씩', 업무보고: '예 : 신년 팀 행사 추진 계획. 1월 8일, 예산은 18만 원' }[S.form];
      t.disabled = !store.can('jobs'); go.disabled = t.disabled || !S.who; go.textContent = S.who ? M.NAME[S.who] + '에게 맡기기' : '맡기기'; const rows = J.all(); info.textContent = waitText('jobs') || (rows.length ? '' : '맡기면 비서가 결과를 보고해요. 고칠 점을 적어 다시 시키거나 승인하면 돼요.');
      const line = j => { const s = J.state(j); return el('li', {}, el('button', { type: 'button', className: 'note job', onclick: () => { S.view = j.id; live.draw(); } }, el('img', { src: `./${j.who}.png`, alt: '' }), el('b', { textContent: j.text }), el('small', {}, `${M.NAME[j.who]}, ${j.form && j.form != '글' ? j.form + ', ' : ''}`, el('span', { className: 'st ' + s, textContent: WORD[s] }), J.reports(j) > 1 ? `, 보고 ${J.reports(j)}번` : ''))); };
      list.replaceChildren(...[['확인할 보고', ['report']], ['일하는 중', ['work', 'stuck']], ['승인한 일', ['ok']]].flatMap(([n, ss]) => { const mine = rows.filter(j => ss.includes(J.state(j))); return mine.length ? [el('h3', { textContent: `${n} ${mine.length}개` }), el('ul', {}, ...mine.map(line))] : []; }));
    };
  }
  const P = window.papers, report = (l, form) => { const [body, ask] = P.split(l.text); return [form && form != '글' || P.hasTable(body) ? P.view(body, form) : el('p', { textContent: body }), ...(ask ? [el('small', { className: 'ask', textContent: ask })] : []), ...(l.fixed ? [el('small', { className: 'ask', textContent: '표의 합계가 틀려서 오피스가 다시 계산했어요.' })] : [])]; };
  function oneJob(box, id) {
    const files = ['엑셀', 'PDF', '한글'].map(k => { const b = btn(k, async () => { const j = store.get('jobs', id); for (const x of files) x.disabled = true; told.textContent = k == '엑셀' ? '' : k + ' 파일을 만드는 중이에요…'; told.textContent = await P.save(k, J.last(j).text, j.text, j.form); for (const x of files) x.disabled = false; }); return b; }), told = small(), take = el('div', { className: 'take' }, el('b', { textContent: '파일로 받기' }), el('div', { className: 'row' }, ...files), told); told.role = 'status';
    const title = el('h3'), ul = el('ul'), info = el('p', { className: 'empty', role: 'status' }), stamp = el('p', { className: 'stamp', textContent: '승인' }), yes = btn('승인하기', () => { J.approve(id, true); }, 'btn hot'), undo = btn('승인 취소', () => J.approve(id, false)), copy = btn('결과 복사하기', async () => { const text = P.split(J.last(store.get('jobs', id)).text)[0]; try { await navigator.clipboard.writeText(text); copy.textContent = '복사했어요'; } catch { getSelection().selectAllChildren(ul.lastChild.querySelector('.words').firstChild); copy.textContent = '글을 길게 눌러 복사해 주세요'; } });
    if (S.fixing != id) { S.fixing = id; S.fix = ''; } const fix = area('job-fix', '고칠 점을 적어 주세요', 'fix'), back = btn('다시 시키기', () => { const text = fix.value.trim(); if (!text) return fix.focus(); if (J.again(id, text)) fix.value = S.fix = ''; }), form = el('div', { className: 'fix' }, fix, back), more = btn('이어서 시키기', () => J.again(id), 'btn hot'), tools = el('div', { className: 'row wrap' }, yes, undo, copy, more), gone = btn('이 일 지우기', () => { const j = store.get('jobs', id); J.run.get(id)?.stop(); S.view = ''; remove('jobs', { id, ...j }, j.text); live.draw(); });
    box.append(btn('‹ 목록으로', () => { S.view = ''; live.draw(); }), title, ul, info, stamp, tools, take, form, el('div', { className: 'row wrap' }, gone)); let seen = 0;
    return why => {
      const j = store.get('jobs', id), now = J.run.get(id); if (!j) return; if (why == 'text') { if (now && ul.lastChild) ul.lastChild.querySelector('p').textContent = now.text || '일하는 중이에요…'; return; }
      const s = J.state({ id, ...j }); let n = 0; title.textContent = M.NAME[j.who] + '에게 맡긴 일';
      ul.replaceChildren(row('me', j.text, at(j.at)), ...j.log.map(l => l.by == 'me' ? row('me', l.text, `고칠 점, ${at(l.at)}`) : row(l.by, null, `${++n}번째 보고, ${at(l.at)}`, ...report(l, j.form))), ...(now ? [row(j.who, now.text || '일하는 중이에요…', '', btn('멈추기', () => now.stop()))] : []));
      info.textContent = J.errors.get(id) ?? (now ? '끝날 때까지 이 화면을 열어 두세요. 다른 방에 다녀와도 괜찮아요.' : s == 'stuck' ? '오피스가 닫혀서 일이 멈췄어요. 이어서 시켜 주세요.' : ''); stamp.hidden = undo.hidden = s != 'ok'; yes.hidden = form.hidden = s != 'report'; copy.hidden = !['report', 'ok'].includes(s); take.hidden = copy.hidden || !P.canSave(); if (!take.hidden) files[0].hidden = !P.hasTable(J.last(j).text); more.hidden = s != 'stuck'; for (const b of [yes, undo, gone, back]) b.disabled = !store.can('jobs'); back.disabled ||= !J.ready(j.who); more.disabled = !J.ready(j.who); if (j.log.length != seen) { told.textContent = ''; copy.textContent = '결과 복사하기'; if (j.log.length > 1) setTimeout(() => ul.lastChild?.scrollIntoView({ block: 'start' })); seen = j.log.length; }
    };
  }
  // ---- 함께 만들기 : split one piece of work between the AIs, get one report back
  const G = window.team, STEP = { law: '법령 도구가 되는지 먼저 확인하는 중이에요.', parts: '각자 맡은 부분을 쓰는 중이에요.', draft: '클로드가 하나로 합치는 중이에요.', review: '초안을 검토하는 중이에요.', final: '클로드가 검토 의견을 반영하는 중이에요.', fix: '클로드가 고치는 중이에요.' }, TWORD = { work: '만드는 중', report: '다 됐어요', stuck: '멈춰 있어요', ok: '승인했어요' };
  function crew(box) {
    let was = null, draw; return why => { if (S.view && store.can('team') && !store.get('team', S.view)) S.view = ''; if (was !== S.view) { was = S.view; box.replaceChildren(); $('body').scrollTop = 0; draw = S.view ? oneTeam(box, S.view) : teamList(box); } draw(why); };
  }
  function teamList(box) {
    const t = area('team-new', '함께 만들 일', 'plan'), go = btn('함께 만들기', () => { const text = t.value.trim(); if (!text) return t.focus(); const id = G.give(text); if (id) { t.value = S.plan = ''; S.view = id; live.draw(); } else if (G.errors.get('__guard__')) say(G.errors.get('__guard__')); }, 'btn hot wide'), info = el('p', { className: 'empty', role: 'status' }), list = el('div'), who = el('div'), fold = el('details', { className: 'roles', open: !!S.roles }, el('summary', { textContent: '누가 무엇을 맡을까요?' }), who); fold.ontoggle = () => S.roles = fold.open; t.placeholder = '예 : 3월에 주민 200명쯤 오는 야외 청렴 행사를 하려고 해. 예산은 300만 원';
    box.append(el('h3', { textContent: '무엇을 함께 만들까요?' }), t, fold, go, small('비서들이 서로의 답을 보지 않고 맡은 부분만 쓴 다음, 클로드가 업무보고 하나로 합쳐요. 내부 자료나 개인 정보는 넣지 마세요.'), info, list); let drawn = '', filling = false; // taking a box away while it is being typed in saves it, which asks for another drawing
    const people = () => {
      const r = G.roles(), save = () => G.setRoles(r), lines = r.list.map((x, i) => { const n = el('input', { type: 'text', value: x.part, ariaLabel: `${i + 1}번째 맡을 부분`, placeholder: '맡을 부분', maxLength: 60 }); n.onchange = () => { x.part = n.value.trim(); save(); }; return el('div', { className: 'role' }, n, Object.assign(choose(G.WHO.map(w => [w, M.NAME[w]]), G.kind(x.part) == 'law' ? 'claude' : x.who, `${x.part || i + 1 + '번째 부분'} 맡을 비서`, v => { x.who = v; save(); }), { disabled: G.kind(x.part) == 'law' }), cross(`${x.part} 빼기`, () => { r.list.splice(i, 1); save(); })); });
      const p = el('input', { type: 'checkbox', checked: r.pickle }); p.onchange = () => { r.pickle = p.checked; save(); };
      who.replaceChildren(...lines, el('div', { className: 'row wrap' }, Object.assign(btn('+ 부분 추가', () => { r.list.push({ part: '새 부분', who: 'claude' }); save(); }), { disabled: r.list.length > 7 }), btn('처음 역할로', () => { G.setRoles({ list: G.ROLES.map(x => ({ ...x })), pickle: true }); })), el('label', { className: 'pk' }, p, el('span', { textContent: '피클에게 날짜 챙기기 맡기기 (노션으로)' })), small('합치기는 클로드, 검토는 챗GPT가 해요. 이름에 "법"이나 "규정"이 있으면 꼭 클로드가 맡고, 시작하기 전에 법령 도구부터 확인해요. "사례"가 있고 클로드가 맡으면 웹을 찾아보고 써요.'));
    };
    return why => {
      if (why == 'text') return; if (filling) return; let r; while ((r = JSON.stringify([G.roles(), store.can('home')])) != drawn) { drawn = r; filling = true; people(); filling = false; for (const e of who.querySelectorAll('input,select,button')) if (!store.can('home')) e.disabled = true; }
      t.disabled = !store.can('team'); go.disabled = !G.can() || !store.can('home'); const rows = G.all(); info.textContent = waitText('team') || (M.S.claude == 'no' ? '클로드가 있어야 만들 수 있어요. claude.ai 안에서 열어 주세요.' : ''); const line = j => { const s = G.state(j); return el('li', {}, el('button', { type: 'button', className: 'note', onclick: () => { S.view = j.id; live.draw(); } }, el('b', { textContent: j.text.slice(0, 80) }), el('small', {}, at(j.at) + ', ', el('span', { className: 'st ' + s, textContent: TWORD[s] })))); };
      list.replaceChildren(...(rows.length ? [el('h3', { textContent: `만든 것 ${rows.length}개` }), el('ul', {}, ...rows.map(line))] : []));
    };
  }
  function oneTeam(box, id) {
    const files = ['한글', 'PDF', '엑셀'].map(k => btn(k, async () => { const j = store.get('team', id); for (const x of files) x.disabled = true; told.textContent = k == '엑셀' ? '' : k + ' 파일을 만드는 중이에요…'; told.textContent = await P.save(k, G.full(j), j.text, '업무보고'); for (const x of files) x.disabled = false; })), told = small(), take = el('div', { className: 'take' }, el('b', { textContent: '파일로 받기' }), el('div', { className: 'row' }, ...files), told); told.role = 'status';
    const mine = el('ul'), steps = el('ul', { className: 'steps' }), info = el('p', { className: 'empty', role: 'status' }), halt = btn('멈추기', () => G.run.get(id)?.stop()), go = btn('이어서 하기', () => G.again(id), 'btn hot'), out = el('div'), stamp = el('p', { className: 'stamp', textContent: '승인' }), yes = btn('승인하기', () => G.approve(id, true), 'btn hot'), undo = btn('승인 취소', () => G.approve(id, false)), write = btn('노션에 적기', () => G.note(id)), dates = el('ul'), use = btn('피클 의견을 결과에 넣기', () => G.again(id, `피클이 적은 날짜와 준비할 일을 일정과 체크리스트에 넣어 줘. 피클의 의견 : ${store.get('team', id).dates}`));
    if (S.fixing != id) { S.fixing = id; S.fix = ''; } const fix = area('team-fix', '고칠 점을 적어 주세요', 'fix'), back = btn('고쳐 달라고 하기', () => { const text = fix.value.trim(); if (!text) return fix.focus(); if (G.again(id, text)) fix.value = S.fix = ''; }), form = el('div', { className: 'fix' }, fix, back), gone = btn('지우기', () => { const j = store.get('team', id); G.run.get(id)?.stop(); S.view = ''; remove('team', { id, ...j }, j.text); live.draw(); }), raw = el('div');
    box.append(btn('‹ 목록으로', () => { S.view = ''; live.draw(); }), mine, steps, info, el('div', { className: 'row wrap' }, halt, go), out, stamp, el('div', { className: 'row wrap' }, yes, undo, write), take, dates, use, form, raw, el('div', { className: 'row wrap' }, gone)); let shown = '', older = '';
    return why => {
      const j = store.get('team', id), now = G.run.get(id); if (!j) return; if (why == 'text') { const n = Object.values(now?.text ?? {}).reduce((a, t) => a + t.length, 0); if (now && n) info.textContent = `${STEP[now.step]} 지금까지 ${n.toLocaleString()}자`; return; }
      const s = G.state({ id, ...j }), l = G.last(j), lost = G.lost(j), mark = (text, st) => el('li', { className: st }, el('b', { textContent: { done: '✓', now: '✱', no: '○' }[st] }), el('span', { textContent: text })), ended = !!l;
      mine.replaceChildren(row('me', j.text, at(j.at)));
      const order = ['law', 'parts', 'draft', 'review', 'final'], here = now ? order.indexOf(now.step) : -1, after = (k, had) => now && now.step == k ? 'now' : had && !(now && here >= 0 && here < order.indexOf(k)) ? 'done' : 'no'; steps.hidden = s == 'ok' || s == 'report' && !lost.length;
      steps.replaceChildren(...(j.roles.some(r => G.kind(r.part) == 'law') ? [mark('법령 도구 확인', now?.step == 'law' ? 'now' : j.lawAt ? 'done' : 'no')] : []), ...j.roles.map((r, i) => mark(`${r.part} : ${M.NAME[r.who]}`, j.got[i] ? 'done' : now?.on.has(i) ? 'now' : 'no')), mark('하나로 합치기 : 클로드', after('draft', j.draft)), mark('빠진 점 검토 : ' + M.NAME[j.review?.who ?? now?.who ?? 'gpt'], after('review', j.review)), mark('마무리 : 클로드', now?.step == 'fix' ? 'now' : after('final', ended)));
      info.textContent = now ? (now.stopped ? '멈추는 중이에요.' : STEP[now.step] + ' 끝날 때까지 이 화면을 열어 두세요.') : G.errors.get(id) ?? (s == 'stuck' && j.lawNo ? j.lawNo + ' 그래서 비서들은 아직 시작하지 않았어요.' : s == 'stuck' ? '오피스가 닫혀서 멈췄어요. 이어서 하면 남은 부분부터 해요.' : lost.length ? '빠진 부분이 있어요. 이어서 하면 채워서 다시 합쳐요.' : M.S.note && !j.noted ? M.S.note : '');
      halt.hidden = !now; halt.disabled = !!now?.stopped; go.hidden = !!now || !(s == 'stuck' || lost.length && s == 'report'); go.disabled = !G.can(); const free = ended && !now;
      const key = JSON.stringify([l?.at, j.got && Object.keys(j.got)]); if (key != shown) { shown = key; told.textContent = ''; out.replaceChildren(...(ended ? [el('h3', { textContent: G.count(j) > 1 ? `결과물 (${G.count(j)}번째)` : '결과물' }), ...report({ text: G.full(j), fixed: l.fixed }, '업무보고'), ...(j.roles.some((r, i) => G.kind(r.part) == 'law' && j.got[i] && !j.got[i].laws?.length) ? [small('이번에는 법령 도구로 읽은 원문이 없어요. 법 부분은 그대로 쓰지 마세요.')] : []), small('법과 예산은 틀릴 수 있어요. 쓰기 전에 꼭 확인해 주세요.')] : [])); }
      stamp.hidden = undo.hidden = s != 'ok'; yes.hidden = s != 'report'; form.hidden = !free || s == 'ok'; take.hidden = !free || !P.canSave(); if (!take.hidden) files[2].hidden = !P.hasTable(l.text); write.hidden = !free || j.noted == G.count(j) || M.S.notion != 'on' || M.isWriting(); for (const b of [yes, undo, gone, back, use]) b.disabled = !store.can('team'); back.disabled ||= !G.can(); use.disabled ||= !G.can();
      dates.replaceChildren(...(j.noted ? [el('li', { className: 'seen' }, small(link(M.urlOf(j), '노션에서 보기')))] : []), ...(j.dates ? [row('pickle', j.dates, '노션에 쓴 진짜 의견')] : j.asked && ended ? [row('pickle', '피클이 노션에서 날짜를 챙기면 여기에 저절로 떠요.', '')] : [])); use.hidden = !j.dates || !free || s == 'ok' || j.log.some(x => x.by == 'me' && x.text.includes(j.dates));
      const old = JSON.stringify([j.got, j.review, j.log.length]); if (old != older) { older = old; const fixes = j.log.filter(x => x.by == 'me'); raw.replaceChildren(...j.roles.flatMap((r, i) => { const g = j.got[i]; return g ? [el('details', {}, el('summary', { textContent: `${r.part} (${M.NAME[r.who]})` }), P.view(g.text), ...(g.laws?.length ? [small('원문을 읽은 조문 : ' + g.laws.join(', '))] : []), ...(g.sources?.length ? [small('찾아본 곳 : ', ...g.sources.flatMap((x, k) => [k ? ', ' : '', link(x.url, x.title)]))] : []))] : []; }), ...(j.review ? [el('details', {}, el('summary', { textContent: `검토 의견 (${M.NAME[j.review.who]})` }), P.view(j.review.text))] : []), ...(fixes.length ? [el('details', {}, el('summary', { textContent: `내가 적은 고칠 점 ${fixes.length}개` }), el('ul', {}, ...fixes.map(x => row('me', x.text, at(x.at)))))] : [])); }
    };
  }
  const bar = p => { const i = el('i'); i.style.width = Math.max(0, Math.min(100, p)) + '%'; return el('div', { className: 'bar' }, i); };
  const chips = (names, now, pick) => el('div', { className: 'chips' }, ...names.map(n => { const b = btn(n, () => pick(n), 'chip'); b.ariaPressed = String(n == now); return b; }));
  const pill = home => el('span', { className: home ? 'pill ours' : 'pill', textContent: home ? '홈' : '원정' });

  // ---- memo : saved a moment after typing stops
  let memoWait = 0; const saveMemo = () => { clearTimeout(memoWait); const text = S.memo; if (text == null || !store.can('home')) return; S.memo = null; store.set('home', 'memo', { text }); };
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
  function words(m, ul, pen) {
    const out = m.turns.map(t => row(t.who, t.text, t.who == 'pickle' ? '노션에 쓴 진짜 의견' : '', ...(t.who == 'me' && t.text ? [btn('내 말 고치기', () => pen.open(m, 'm' + t.round))] : []))); if (M.waiting(m)) out.push(row('pickle', '아직 피클이 노션에 답을 쓰지 않았어요. 피클이 쓰면 저절로 여기에 떠요. 급하면 아래의 피클 부르기를 눌러 주세요.', '', Object.assign(btn(M.S.looking ? '보는 중…' : '노션 다시 읽기', M.look), { disabled: M.S.looking || M.S.notion != 'on' })));
    if (M.outside(m)) out.push(row('bird', '버드 부르기를 눌러 버드를 불러 주세요. 버드가 의견을 적으면 여기에 저절로 나타나요.', '')); ul.replaceChildren(...out);
  }
  const summary = m => { const k = Object.keys(m.sums ?? {}).sort((a, b) => a.slice(1) - b.slice(1)).at(-1); return k ? [el('h3', { textContent: '회의 정리' }), el('p', { className: 'sumup', textContent: m.sums[k] })] : []; };
  // a line that grows with what is typed. The Enter key only starts a new line : on a phone it used to send words that were still being written
  const line = (id, hint, key, max) => Object.assign(area(id, hint, key), { className: 'line', rows: 1, maxLength: max });
  function editor() { // corrects the topic or 찌닝's own words
    let id = '', key = ''; const q = el('b'), t = el('textarea', { className: 'line', id: 'pen', ariaLabel: '고칠 글' }), shut = () => { box.hidden = true; }, ok = btn('고친 대로 저장', () => { const v = t.value.trim(); if (!v) return t.focus(); if (M.revise(id, key, v)) shut(); }, 'btn hot');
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
  const birdCall = m => { const d = M.doorOf(m); return copyThis(`${d.home ?? d.url}\n지금 이 링크를 열어서 회의 내용을 읽고, "버드 의견" 칸에 네 의견을 3문장에서 5문장으로 적은 다음 "의견 보내기"를 눌러줘. 로그인은 필요 없어.`, '이 문장을 버드에게 보내 주세요.' + (d.home ? ' 주소는 늘 같아요.' : ''), small('링크를 가진 사람은 회의 내용을 볼 수 있으니 버드에게만 보내세요.')); };
  const call = m => copyThis(`노션 "찌닝 오피스 AI 회의록" 페이지${m.pageName ? ` 안에 있는 "${m.pageName}" 페이지` : ''}에서 "피클 의견 ${M.mark(m, M.rounds(m))}" 제목 아래에 네 의견을 적어줘.`, '피클이 스스로 답하지 않으면 이 문장을 피클에게 보내 주세요.', small(link(M.urlOf(m), '노션 회의록 열기')));

  // ---- 내 스킬 : a card for each Claude skill 찌닝 has made. The page cannot read claude.ai's own list, so cards are written here, by 찌닝 or by Claude when asked
  const SKILL = [['name', '스킬 이름', '예 : 주간업무계획 만들기', 60], ['group', '묶음', '예 : 주간업무', 20], ['when', '언제 쓰나요', '예 : 매주 금요일', 200], ['need', '준비할 것', '예 : 서식 파일, 지난주 파일', 500], ['out', '나오는 것', '예 : 주간업무계획(한글)', 500], ['say', '부르는 말', '예 : 주간업무계획 만들어 줘', 500], ['note', '메모', '알아 둘 점', 1000]];
  const groupOf = r => r.group?.trim() || '그 밖';
  function shelf(box) {
    let was = null, draw; return () => { if (S.view && S.view != 'new' && store.can('skills') && !store.get('skills', S.view)) S.view = ''; const now = S.view + (S.card ? '+' : ''); if (was !== now) { was = now; box.replaceChildren(); $('body').scrollTop = 0; draw = !S.view ? skillList(box) : S.card ? skillForm(box) : oneSkill(box, S.view); } draw(); };
  }
  const goSkill = (view, card = null) => { S.view = view; S.card = card; live.draw(); };
  function skillList(box) {
    const q = el('input', { type: 'text', id: 'skill-find', placeholder: '스킬 찾기', ariaLabel: '스킬 찾기', maxLength: 60, autocomplete: 'off', value: S.find ?? '' }), plus = btn('추가', () => goSkill('new', {}), 'btn hot'), info = el('p', { className: 'empty', role: 'status' }), out = el('div'); q.oninput = () => { S.find = q.value; live.draw(); };
    box.append(el('div', { className: 'row' }, q, plus), info, out);
    return () => {
      const all = store.all('skills'), key = q.value.trim().toLowerCase().split(/\s+/), rows = all.filter(r => { const t = SKILL.map(([k]) => r[k] ?? '').join(' ').toLowerCase(); return key.every(k => t.includes(k)); }), groups = [...new Set(all.map(groupOf))]; plus.disabled = !store.can('skills');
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
  function sport(box, games, tickets) { const w = el('div'), top = el('div'); box.append(top, w); return () => { top.replaceChildren(chips(['경기 일정', '예매'], S.part, k => { S.part = k; live.draw(); $('body').scrollTop = 0; })); w.replaceChildren(); (S.part == '예매' ? tickets : games)(w); }; }

  const T = {
    todo: ['할 일', ['todo', 'home'], todos],
    plan: ['일정', ['plan', 'home'], planner],
    jobs: ['맡긴 일', ['jobs', 'meeting'], desk],
    skill: ['내 스킬', ['skills'], shelf],
    memo: ['메모', ['home', 'saving'], box => {
      const t = el('textarea', { id: 'memo', ariaLabel: '메모', maxLength: 50000, placeholder: '여기에 생각나는 것을 적어요.' }), info = small(); info.role = 'status';
      t.oninput = () => { S.memo = t.value; info.textContent = '적는 중…'; clearTimeout(memoWait); memoWait = setTimeout(saveMemo, 900); }; t.onblur = saveMemo; box.append(t, info);
      return () => { t.disabled = !store.can('home'); const v = S.memo ?? store.get('home', 'memo')?.text ?? ''; if (t.value != v) t.value = v; info.textContent = waitText('home') || (S.memo != null ? '적는 중…' : !store.get('home', 'memo') ? '적으면 저절로 저장돼요.' : { busy: '저장하는 중…', failed: '아직 저장하지 못했어요.', saved: '저장했어요.' }[store.S.saving] ?? '적으면 저절로 저장돼요.'); };
    }],
    timer: ['타이머', [], box => {
      const n = el('p', { className: 'big' }), b = btn('', () => { if (mem.end) { mem.left = Math.max(1, secs()); mem.end = 0; } else mem.end = Date.now() + mem.left * 1000; keep(); tick(); }, 'btn hot'), r = btn('처음으로', () => { mem.end = 0; mem.left = mem.span * 60; keep(); tick(); });
      n.id = 'tick'; box.append(chips(['10분', '25분', '50분'], mem.span + '분', k => { mem.span = parseInt(k); mem.end = 0; mem.left = mem.span * 60; keep(); open('timer'); }), n, el('div', { className: 'row center' }, b, r), small('창을 닫아도 시간은 계속 가요. 소리는 나지 않아요.'));
      return () => { n.textContent = face(); b.textContent = mem.end ? '잠깐 멈추기' : '집중 시작'; };
    }],
    meet: ['회의', ['meetings', 'meeting'], box => {
      const i = line('topic', '오늘의 고민이나 주제', 'topic', 300), go = el('button', { className: 'btn hot', textContent: '회의 시작' }), f = el('form', { className: 'row' }, i, go), seats = el('ul', { className: 'seats' }), info = el('p', { className: 'small', role: 'status' });
      f.onsubmit = e => { e.preventDefault(); if (i.value.trim() && M.start(i.value.trim())) { S.topic = i.value = ''; i.blur(); } };
      const title = el('h3'), ul = el('ul'), flow = el('ul'), sum = el('div'), me = line('mine', '찌닝도 한마디 (비워도 돼요)', 'mine', 1000), more = el('button', { className: 'btn hot' });
      const say2 = el('form', { className: 'row' }, me, more); say2.onsubmit = e => { e.preventDefault(); const m = M.latest(); if (m && M.more(m, me.value.trim())) { S.mine = me.value = ''; me.blur(); } };
      const end = btn('정리하기', () => { const m = M.latest(); if (m) M.sum(m); }), bell = btn('피클 부르기', () => { ask.hidden = !ask.hidden; bell.ariaExpanded = String(!ask.hidden); }), ask = el('div', { hidden: true }), again = btn('노션에 다시 적기', () => { const m = M.latest(), x = m && M.missing(m); if (x) M.record(m.id, ...x, true); }); bell.id = 'call'; const fly = btn('버드 부르기', () => { const m = M.latest(); if (!m) return; nest.hidden = !!M.doorOf(m) && !nest.hidden; fly.ariaExpanded = String(!nest.hidden); M.openDoor(m); }), nest = el('div', { hidden: true });
      const tools = el('div', { className: 'row wrap' }, end, fly, bell, again); const plan = el('div'), halt = btn('회의 멈추기', () => M.S.run?.stop(), 'btn hot'); const pen = editor(), fixTopic = btn('주제 고치기', () => { const m = M.latest(); if (m) pen.open(m, 't1'); }), del = wipe(M.latest, null, fixTopic); box.append(f, plan, seats, info, halt, title, del, pen, ul, flow, say2, tools, nest, ask, sum); let last = '';
      return why => {
        const b = M.S.busy ?? M.S.run, m = M.latest(), on = M.S.claude == 'on' && store.can('meetings');
        if (why == 'text' && flow.firstChild) { flow.querySelector('p').textContent = b?.text || '생각하는 중이에요…'; return; }
        const run = M.S.run, n = M.S.plan.n; halt.hidden = !run; halt.disabled = !!run?.stopped; halt.textContent = run?.stopped ? '멈추는 중…' : '회의 멈추기';
        if (plan.dataset.k != JSON.stringify([M.S.plan, M.S.gemini, M.S.gpt, !!run])) {
          plan.dataset.k = JSON.stringify([M.S.plan, M.S.gemini, M.S.gpt, !!run]); const turns = chips(M.ROUNDS.map(x => x + '바퀴'), n + '바퀴', x => M.plan({ n: parseInt(x) }));
          const who = el('div', { className: 'chips' }, ...['gemini', 'gpt'].filter(w => ['on', 'maybe'].includes(M.S[w])).map(w => { const off = M.S.plan.off.includes(w), c = btn(M.NAME[w] + (off ? ' 쉬기' : ' 참여'), () => M.plan({ off: off ? M.S.plan.off.filter(x => x != w) : [...M.S.plan.off, w] }), 'chip'); c.ariaPressed = String(!off); return c; }));
          for (const c of [...turns.children, ...who.children]) c.disabled = !!run; plan.replaceChildren(small('비서들이 몇 바퀴 주고받을까요?'), turns, ...(who.children.length ? [who] : []));
        }
        go.disabled = !on || !!b; more.disabled = end.disabled = !on || !!b; i.disabled = me.disabled = !store.can('meetings');
        seats.replaceChildren(...[['claude', '클로드', { wait: '오는 중', on: '참석', no: '연결 안 됨' }[M.S.claude], M.S.claude == 'on'], ['gemini', '제미나이', { wait: '오는 중', on: '참석', no: '연결 예정' }[M.S.gemini], M.S.gemini == 'on'], ['gpt', '챗GPT', { wait: '오는 중', on: '참석', maybe: '초대 중', no: '연결 예정' }[M.S.gpt], M.S.gpt == 'on'], ['pickle', '피클', { wait: '오는 중', on: '노션으로 참석', no: '연결 안 됨' }[M.S.notion], M.S.notion == 'on'], ['bird', '버드', { wait: '오는 중', on: '부르면 참석', no: '자리 비움' }[M.S.gemini], M.S.gemini == 'on']].map(([k, n, s, yes]) => el('li', { className: yes ? 'on' : '' }, el('a', { href: window.facts.HOMES[k], target: '_blank', rel: 'noopener', title: n + ' 열기' }, el('img', { src: `./${k}.png`, alt: '' }), el('b', { textContent: n }), el('span', { textContent: s })))));
        info.textContent = waitText('meetings') || M.S.error || (run ? `${run.of}바퀴 중 ${run.at}바퀴째 이야기하는 중이에요. 끝날 때까지 이 화면을 열어 두세요.` : '') || M.S.note || (M.S.claude == 'no' ? '클로드는 claude.ai 안에서 열었을 때만 참석할 수 있어요.' : m ? '' : '주제를 적고 회의 시작을 누르면 비서들이 차례로 이야기하고, 노션 회의록에도 적어 둬요.');
        for (const e of [title, del, ul, say2, tools]) e.hidden = !m; del.check(m); pen.check(m); fixTopic.disabled = !store.can('meetings'); if (!m) { flow.replaceChildren(); nest.replaceChildren(); return; }
        const r = M.rounds(m), spoke = !!M.turn(m, 'claude', r); title.textContent = m.topic; words(m, ul, pen); more.textContent = spoke ? (n > 1 ? n + '바퀴 더' : '한 바퀴 더') : '클로드에게 묻기'; end.hidden = bell.hidden = !m.turns.some(t => t.who == 'claude');
        const x = M.missing(m); fly.hidden = M.S.gemini != 'on' || !!M.doorOf(m) && !M.outside(m) || !spoke || !!b; const dk = M.outside(m) ? M.doorOf(m).id : ''; if (nest.dataset.k != dk) { nest.dataset.k = dk; nest.replaceChildren(...(dk ? [birdCall(m)] : [])); } again.hidden = !x || !!b || M.isWriting() || M.S.notion != 'on'; flow.replaceChildren(...(M.S.busy?.id == m.id ? [row(b.who, b.text || '생각하는 중이에요…', b.kind == 'sum' ? '회의를 정리하는 중' : '', btn(b.who != 'claude' ? '건너뛰기' : '멈추기', () => b.who == 'claude' && M.S.run ? M.S.run.stop() : b.stop()))] : [])); sum.replaceChildren(...summary(m));
        const key = m.id + r + (m.page ?? ''); if (key != last) { last = key; ask.replaceChildren(call(m)); }
      };
    }],
    team: ['함께 만들기', ['team', 'home', 'meeting'], crew],
    log: ['회의록', ['meetings', 'meeting'], box => {
      const info = el('p', { className: 'empty', role: 'status' }), w = el('div'), seen = () => M.all().find(x => x.id == S.view), pen = editor(), wipeLog = wipe(seen, () => { S.view = ''; live.draw(); }, btn('주제 고치기', () => { const m = seen(); if (m) pen.open(m, 't1'); })); box.append(info, pen, w);
      return why => {
        if (why == 'text') return; const all = M.all(); wipeLog.check(seen()); pen.check(seen()); const m = all.find(x => x.id == S.view), who = x => [...new Set(x.turns.map(t => M.NAME[t.who]))].join(', ') || '아직 답 없음'; info.textContent = waitText('meetings') || (all.length ? '' : '아직 회의록이 없어요. 회의를 시작하면 여기에 남아요.');
        if (m) { const ul = el('ul'); words(m, ul, pen); w.replaceChildren(btn('‹ 목록으로', () => { S.view = ''; live.draw(); }), el('h3', { textContent: m.topic }), small(m.tag), wipeLog, ...summary(m), el('h3', { textContent: '대화' }), ul, small(link(M.urlOf(m), '노션에서 보기'))); return; }
        w.replaceChildren(el('ul', {}, ...all.map(x => el('li', {}, el('button', { type: 'button', className: 'note', onclick: () => { S.view = x.id; live.draw(); $('body').scrollTop = 0; } }, el('span', { textContent: x.tag }), el('b', { textContent: x.topic }), el('small', { textContent: who(x) + (Object.keys(x.sums ?? {}).length ? ', 정리함' : '') }))))), small(link(M.URL, '노션 회의록 열기')));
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
      const tree = el('div', { className: 'tree' }), spots = [[8, 6], [15, 4], [21, 8], [5, 11], [12, 10], [18, 13], [24, 12], [9, 15]]; box.append(tree);
      return list('goal', '새 목표', '목표를 적고, 이루면 눌러 주세요. 나무에 열매가 열려요.', rows => { const n = rows.filter(g => g.done).length; tree.innerHTML = `<svg viewBox="0 0 32 26" role="img" aria-label="열매 ${n}개가 열린 나무"><path fill="#a5672f" d="M14 17h4v8h-4z"/><path fill="#5c1c42" d="M9 1h14v1h4v3h3v11h-3v3H5v-3H2V5h3V2h4z"/><path fill="#5cc98a" d="M9 2h14v2h4v2h2v9h-3v3H6v-3H3V6h2V4h4z"/><path fill="#8ae5ae" d="M10 3h6v1h-6zM6 6h3v1H6zM19 5h4v1h-4zM13 12h4v1h-4z"/><path fill="#7fd67a" d="M0 25h32v1H0z"/>${spots.slice(0, n).map(([x, y]) => `<path fill="#5c1c42" d="M${x} ${y}h3v3h-3z"/><path fill="#ff3f6c" d="M${x} ${y}h3v2h-3z"/><path fill="#ffd0dc" d="M${x} ${y}h1v1h-1z"/>`).join('')}</svg>`; tree.append(el('p', { textContent: `이룬 목표 ${n}개` + (n > spots.length ? ', 나무가 가득 찼어요!' : '') })); })(box);
    }],
    base: ['야구', [], box => sport(box, w => w.append(el('h3', { textContent: 'KIA 2027 시즌 첫 경기들' }), el('ul', {}, ...KIA.map(([d, t, p]) => el('li', { className: 'game' }, el('span', { textContent: d }), el('b', { textContent: t }), el('span', { className: p == '홈' ? 'pill ours' : 'pill', textContent: p })))), small('출처 : ', link('https://www.etoday.co.kr/news/view/2662705', '이투데이 2027 일정 기사'), '. 확인한 경기만 넣었어요.')),
      w => w.append(...clubs('야구')))],
    hoop: ['농구', ['home'], box => sport(box, w => {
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
        next.length ? el('ul', {}, ...next.map(g => { const o = opens(g, tier); return el('li', { className: 'sale' }, el('b', { textContent: `${day(o)} 15시 오픈` }), el('span', { className: 'when', textContent: left(o) }), el('small', { textContent: `${day(g.at)} ${clock(g.at)} ${g.vs}전` })); })) : el('p', { className: 'empty', textContent: '남은 홈경기 예매가 없어요.' }), Object.assign(link(SHOPS.농구.정관장, '정관장 예매하러 가기'), { className: 'btn hot go' }), ...clubs('농구'));
    })]
  };
  const icon = r => `<svg viewBox="0 0 13 13" aria-hidden="true">${r.map(([x, y, w, h, c]) => `<path fill="${c}" d="M${x} ${y}h${w}v${h}h-${w}z"/>`).join('')}</svg>`, K = '#5c1c42';
  const ROOMS = {
    work: ['업무', '#ffb3cf', ['todo', 'plan', 'jobs', 'skill', 'memo', 'timer'], icon([[1, 1, 11, 8, K], [2, 2, 9, 6, '#a8e2ff'], [3, 3, 5, 1, '#fff'], [3, 5, 7, 1, '#fff'], [5, 9, 3, 2, K], [3, 11, 7, 1, K]])],
    meet: ['AI 회의', '#d0c6ff', ['meet', 'team', 'log'], icon([[1, 1, 11, 8, K], [2, 2, 9, 6, '#fff'], [4, 9, 2, 2, K], [3, 4, 1, 2, '#ff8a4c'], [6, 4, 1, 2, '#25b48c'], [9, 4, 1, 2, '#4c9bff']])],
    grow: ['자기개발', '#b6f0d8', ['study', 'book', 'goal'], icon([[1, 2, 11, 9, K], [2, 3, 4, 7, '#fff'], [7, 3, 4, 7, '#fff'], [3, 5, 2, 1, '#25b48c'], [3, 7, 2, 1, '#25b48c'], [8, 5, 2, 1, '#25b48c'], [8, 7, 2, 1, '#25b48c']])],
    play: ['취미생활', '#ffe28a', ['base', 'hoop'], icon([[3, 1, 7, 11, K], [1, 3, 11, 7, K], [2, 2, 9, 9, K], [3, 2, 7, 9, '#fff'], [2, 3, 9, 7, '#fff'], [4, 3, 1, 2, '#e0203c'], [3, 5, 1, 3, '#e0203c'], [4, 8, 1, 2, '#e0203c'], [8, 3, 1, 2, '#e0203c'], [9, 5, 1, 3, '#e0203c'], [8, 8, 1, 2, '#e0203c']])]
  };
  function open(tab) {
    saveMemo(); const [name, color, tabs] = Object.values(ROOMS).find(r => r[2].includes(tab)); if (S.tab != tab) S.view = '', S.card = null; S.tab = tab; sheet.style.setProperty('--b', color); $('title').textContent = name;
    $('tabs').replaceChildren(...tabs.map(k => { const b = el('button', { type: 'button', textContent: T[k][0], role: 'tab', ariaSelected: String(k == tab) }); b.onclick = () => { open(k); $('tabs').querySelector('[aria-selected=true]').focus(); }; return b; }));
    $('body').replaceChildren(); $('body').scrollTop = 0; live = { deps: T[tab][1], draw: T[tab][2]($('body')) ?? (() => {}) }; live.draw(); if (!sheet.open) { sheet.showModal(); $('close').focus({ focusVisible: false }); if (!toast.hidden) sheet.append(toast); }
  }
  function header() {
    const here = [M.S.claude == 'on' && '클로드', M.S.gemini == 'on' && '제미나이', M.S.gpt == 'on' && '챗GPT', M.S.notion == 'on' && '피클', M.S.gemini == 'on' && '버드'].filter(Boolean); $('state').replaceChildren(el('b', { textContent: M.S.claude == 'wait' ? '출근하는 중' : here.length ? here.join(', ') + ' 참석 중' : '모두 자리 비움' }));
    const s = store.S; $('note').textContent = s.saving == 'failed' ? '아직 저장하지 못한 내용이 있어요. 이 화면을 닫지 말고 다시 시도해 주세요.' : { loading: '저장해 둔 내용을 불러오는 중이에요…', slow: '저장한 내용을 아직 불러오지 못했어요. 인터넷 연결을 확인해 주세요.', off: '이 브라우저의 저장소를 열 수 없어요. 시크릿 창이 아닌지 확인해 주세요.', ready: '하트가 뜬 물건을 누르면 기능 창이, 회의실의 비서를 누르면 그 비서의 앱이나 사이트가 열려요. 2층, 1층 표지를 누르면 그 층만 크게 보여요. 적은 내용은 저절로 저장돼요.' }[s.status];
  }
  store.on(name => { if (name == 'status' || name == 'saving') { header(); if (name == 'saving' && store.S.saving == 'failed') say('저장하지 못했어요.', '다시 시도', store.retry); } if (S.memo != null && name == 'home' && store.can('home') && document.activeElement?.id != 'memo') saveMemo(); if (sheet.open && (name == 'status' || live?.deps.includes(name))) live.draw(); });
  const badge = () => { const n = J.waiting(), b = $('go-work'); if (!b) return; let e = b.querySelector('.badge'); if (!n) return e?.remove(); if (!e) b.append(e = el('span', { className: 'badge' })); e.textContent = n; e.ariaLabel = `확인할 보고 ${n}개`; };
  J.on((why, job) => {
    if (why == 'came') { if (!(sheet.open && S.tab == 'jobs' && (!S.view || S.view == job.id))) say(M.NAME[job.who] + '의 보고가 왔어요.', '보고 보기', () => { open('jobs'); S.view = job.id; live.draw(); }); return; }
    if (why != 'text') badge(); if (sheet.open && S.tab == 'jobs') live.draw(why);
  });
  store.on(name => { if (name == 'jobs') badge(); });
  G.on((why, x) => { if (why == 'came') { if (!(sheet.open && S.tab == 'team' && S.view == x.id)) say('함께 만든 결과물이 나왔어요.', '결과 보기', () => { open('team'); S.view = x.id; live.draw(); }); return; } if (sheet.open && S.tab == 'team') live.draw(why); });
  M.on(why => { if (why != 'text') header(); if (sheet.open && live?.deps.includes('meeting')) live.draw(why); });
  const close = () => { saveMemo(); sheet.close(); }; $('close').onclick = close; sheet.addEventListener('close', () => { saveMemo(); document.body.append(toast); }); sheet.onclick = e => { if (e.target == sheet && e.clientY < sheet.getBoundingClientRect().top) close(); };
  for (const [k, [name, color, tabs, svg]] of Object.entries(ROOMS)) { const b = el('button', { type: 'button', id: 'go-' + k, innerHTML: svg }); b.append(name); b.style.setProperty('--b', color); b.onclick = () => window.office?.visit(tabs[0]) ?? open(tabs[0]); $('nav').append(b); }
  window.panels = { open, test: { turnOf, stateOf, date } }; header(); tick(); if (T[S.tab]) open(S.tab);
}
