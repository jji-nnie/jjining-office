// Pixel office scene. Everything is drawn on a 376 x 356 canvas, one art pixel per canvas pixel, kept at double size so the two mascots can have finer dots.
{
  const W = 376, H = 356, LADDER = { x: 104, top: 142, bottom: 246 };
  const FLOORS = { 2: { lane: 147, from: 58, to: 318, y0: 14, y1: 172 }, 1: { lane: 307, from: 58, to: 318, y0: 176, y1: 334 } };
  const FRIENDS = [['claude', '클로드', '#ff8a4c'], ['gemini', '제미나이', '#4c9bff'], ['gpt', '챗GPT', '#25b48c'], ['bird', '버드', '#ffbb2e'], ['pickle', '피클', '#6fb52e']];
  const FILES = ['room', 'tig', 'red', 'table', 'ladder', 'jjining', 'jjining-step1', 'jjining-step2', 'jjining-climb1', 'jjining-climb2', ...FRIENDS.map(f => f[0])];
  const map = document.getElementById('map'), stage = document.getElementById('stage'), canvas = document.getElementById('c'), still = matchMedia('(prefers-reduced-motion:reduce)').matches;
  const art = document.createElement('canvas'); art.width = W * 2; art.height = H * 2; const g = art.getContext('2d'), img = {};
  // things that open a panel : art-pixel box, floor, where the heart floats
  const THINGS = [['book', 20, 30, 74, 84, 2, 47, 27], ['study', 78, 44, 136, 106, 2, 106, 42], ['goal', 142, 36, 184, 92, 2, 163, 30], ['base', 216, 20, 273, 62, 2, 324, 21], ['hoop', 274, 20, 332, 62, 2], ['base', 192, 62, 242, 116, 2], ['base', 222, 90, 256, 136, 2], ['hoop', 293, 95, 331, 135, 2], ['hoop', 306, 62, 352, 107, 2], ['hoop', 318, 107, 352, 114, 2], ['todo', 28, 186, 86, 209, 1, 74, 187], ['memo', 28, 210, 88, 236, 1, 57, 202], ['plan', 114, 190, 142, 222, 1, 128, 189], ['plan', 288, 184, 343, 211, 1, 341, 188], ['meet', 150, 222, 340, 300, 1, 322, 214]];
  const put = (cls, text, x, y, c) => { const e = document.createElement(cls == 'floor' ? 'button' : 'span'); e.className = cls; e.textContent = text; if (c) e.style.setProperty('--c', c); stage.append(e); const move = (a, b) => { e.style.left = a / W * 100 + '%'; e.style.top = b / H * 100 + '%'; }; move(x, y); return Object.assign(e, { move }); };
  const signs = [[2, put('floor', '2층', 24, 17)], [1, put('floor', '1층', 24, 179)]];
  put('room', '자기개발', 154, 165, '#1f8a64'); put('room', '취미생활', 262, 165, '#b9560f'); put('room', '업무', 75, 329, '#c93068'); put('room', 'AI 회의실', 248, 329, '#6350d0');
  const tags = FRIENDS.map(([, n, c], i) => put('tag', n, 176 + i * 36, 288, c)), me = put('tag', '찌닝', 80, 312, '#e2336f');
  // each assistant is a link to its own app or site. The table below them still opens the meeting
  FRIENDS.forEach(([k, n], i) => { const a = document.createElement('a'); Object.assign(a, { className: 'home', href: window.facts.HOMES[k], target: '_blank', rel: 'noopener', title: n + ' 열기', ariaLabel: n + ' 열기', draggable: false }); a.style.cssText = `left:${(158 + i * 36) / W * 100}%;top:${232 / H * 100}%;width:${36 / W * 100}%;height:${37 / H * 100}%`; a.onclick = e => { e.stopPropagation(); if (moved) e.preventDefault(); }; stage.append(a); });
  put('board', '회의 주제', 248, 201.5);
  const bubble = { claude: put('say', '', 180, 221), gemini: put('say', '', 206, 221), gpt: put('say', '', 228, 221), bird: put('say', '', 288, 221), pickle: put('say', '', 296, 221) }; for (const e of Object.values(bubble)) e.hidden = true;
  // what the meeting room shows right now : called by meeting.js
  window.scene = { say(who, text) { bubble[who].textContent = text; bubble[who].hidden = !text; }, board(text) { stage.querySelector('.board').textContent = text || '회의 주제'; } };

  // where the girl is, and the list of things she still has to do
  const girl = { x: 82, y: FLOORS[1].lane, floor: 1, pose: 'stand' }; let todo = [], step = 0;
  function go(x, floor) {
    const at = girl.pose == 'climb' ? null : girl.floor; todo = [];
    if (at == null) { todo.push({ climb: floor }); } // already on the ladder: carry on, or turn back
    else if (at != floor) {
      const foot = at == 1 ? LADDER.bottom - 2 : FLOORS[2].lane;
      todo.push({ x: LADDER.x, y: FLOORS[at].lane }); if (at == 1) todo.push({ x: LADDER.x, y: foot }); todo.push({ climb: floor });
    }
    if (at != floor && floor == 1) todo.push({ x: LADDER.x, y: FLOORS[1].lane });
    todo.push({ x: Math.max(FLOORS[floor].from, Math.min(FLOORS[floor].to, x)), y: FLOORS[floor].lane });
  }
  // view : both floors, or one floor at double size that follows the girl and can be dragged sideways
  const view = { floor: 0, x: 0 }; let drag = null, moved = false;
  function look() {
    const z = view.floor ? 2 : 1; view.x = z == 1 ? 0 : Math.max(0, Math.min(W / 2, view.x)); const y = view.floor == 1 ? 170 : view.floor == 2 ? 4 : 0;
    stage.style.transform = `scale(${z}) translate(${-view.x / W * 100}%,${-y / H * 100}%)`; stage.style.setProperty('--k', z == 1 ? 1 : .68);
    for (const [f, e] of signs) { e.style.visibility = view.floor && view.floor != f ? 'hidden' : ''; e.textContent = view.floor == f ? '전체 보기' : f + '층'; e.setAttribute('aria-label', view.floor == f ? '전체 보기' : f + '층 크게 보기'); e.move((view.floor == f ? view.x + 27 : 24), f == 2 ? 17 : 179); }
    tags.forEach((e, i) => e.move(176 + i * 36, map.clientWidth < 560 && z == 1 && i % 2 ? 301 : 288));
  }
  let easing = 0; const glide = () => { stage.classList.add('ease'); easing = performance.now() + 340; look(); };
  const zoom = f => { view.floor = view.floor == f ? 0 : f; view.x = girl.floor == f ? girl.x - W / 4 : 0; glide(); };
  signs.forEach(([f, e]) => e.addEventListener('click', ev => { ev.stopPropagation(); if (!moved) zoom(f); }));
  function visit(tab, i = THINGS.findIndex(t => t[0] == tab)) { const [, x0, , x1, , f] = THINGS[i]; go(tab == 'meet' || tab == 'plan' ? 128 : (x0 + x1) / 2, f); if (view.floor && view.floor != f) { view.floor = f; glide(); } window.panels.open(tab); return true; }
  map.addEventListener('pointerdown', e => { drag = [e.clientX, view.x]; moved = false; });
  addEventListener('pointermove', e => { if (!drag) return; const d = e.clientX - drag[0]; if (Math.abs(d) > 8) moved = true; if (moved && view.floor) { view.x = drag[1] - d / map.clientWidth * W / 2; look(); } });
  for (const n of ['pointerup', 'pointercancel']) addEventListener(n, () => { drag = null; });
  map.addEventListener('click', e => {
    if (moved) return; const b = canvas.getBoundingClientRect(), x = (e.clientX - b.x) / b.width * W, y = (e.clientY - b.y) / b.height * H;
    const i = THINGS.findIndex(([, a, c, d, f]) => x >= a && x <= d && y >= c && y <= f); if (i >= 0) visit(THINGS[i][0], i); else go(x, y < 174 ? 2 : 1);
  });
  function act(dt) {
    const t = todo[0]; if (!t) { girl.pose = 'stand'; return; }
    if (t.climb) {
      const end = t.climb == 2 ? 157 : LADDER.bottom - 2, v = Math.sign(end - girl.y); girl.pose = 'climb'; girl.x = LADDER.x; girl.y += v * 24 * dt; step += dt * 4;
      if (!v || (end - girl.y) * v <= 0) { girl.floor = t.climb; girl.pose = 'stand'; girl.y = t.climb == 2 ? FLOORS[2].lane : end; todo.shift(); }
      return;
    }
    const dx = t.x - girl.x, dy = t.y - girl.y, l = Math.hypot(dx, dy), s = 62 * dt; girl.pose = 'walk'; step += dt * 7;
    if (l <= s) { girl.x = t.x; girl.y = t.y; todo.shift(); } else { girl.x += dx / l * s; girl.y += dy / l * s; }
  }
  function sky() {
    ['#aee2ff', '#bfe9ff', '#d2f0ff', '#e6f5ff', '#fdeef6', '#ffe3ee'].forEach((c, i) => { g.fillStyle = c; g.fillRect(0, i * 58, W, 66); });
    g.fillStyle = '#fff'; for (const [x, y] of [[80, 3], [226, 5], [330, 1]]) { g.fillRect(x, y + 3, 26, 4); g.fillRect(x + 4, y + 1, 9, 3); g.fillRect(x + 12, y - 1, 9, 5); }
    g.fillStyle = '#7fd67a'; g.fillRect(0, 330, W, 26); g.fillStyle = '#a5ea94'; g.fillRect(0, 330, W, 2); g.fillStyle = '#5fbb63'; for (let i = 0; i < 60; i++) g.fillRect(i * 53 % W, 336 + i * 7 % 17, 1, 3);
  }
  // wall clocks : the office shows this device's own time
  const SEG = ['1110111', '0010010', '1011101', '1011011', '0111010', '1101011', '1101111', '1010010', '1111111', '1111011'], BARS = [[1, 0, 5, 2], [0, 1, 2, 5], [5, 1, 2, 5], [1, 5, 5, 2], [0, 6, 2, 5], [5, 6, 2, 5], [1, 10, 5, 2]];
  function clocks() {
    const now = new Date(), h = now.getHours(), m = now.getMinutes(), box = (c, x, y, w, k) => { g.fillStyle = c; g.fillRect(x, y, w, k); }, X = 291, Y = 187;
    box('#5c1c42', X, Y, 49, 22); box('#ff86b2', X + 1, Y + 1, 47, 20); box('#ffc2d8', X + 1, Y + 1, 47, 1); box('#4a1636', X + 3, Y + 3, 43, 16);
    [h / 10 | 0, h % 10, m / 10 | 0, m % 10].forEach((n, i) => { const x = X + 5 + i * 9 + (i > 1 ? 5 : 0); BARS.forEach(([a, b, w, k], j) => { if (SEG[n][j] == '1') box('#ffe37a', x + a, Y + 5 + b, w, k); }); });
    if (still || now.getMilliseconds() < 600) { box('#ffe37a', X + 24, Y + 8, 2, 2); box('#ffe37a', X + 24, Y + 13, 2, 2); }
    g.strokeStyle = '#5c1c42'; for (const [turn, l] of [[(h % 12 + m / 60) / 12, 3], [m / 60, 4.4]]) { const a = turn * Math.PI * 2; for (let q = 0; q <= l; q += .5) box('#5c1c42', Math.round(125 + Math.sin(a) * q), Math.round(200 - Math.cos(a) * q), 1, 1); }
    const label = `${h}시 ${m}분`; if (canvas.dataset.time != label) canvas.dataset.time = label;
  }
  // days left until the baseball season opens, written on the baseball half of the wall board. After opening day the little calendar shows again
  const GLYPH = { '0': '.####. ##..## ##..## ##..## ##..## ##..## ##..## ##..## .####.', '1': '### .## .## .## .## .## .## .## .##', '2': '#####. ....## ....## ....## .####. ##.... ##.... ##.... ######', '3': '#####. ....## ....## ....## .####. ....## ....## ....## #####.', '4': '##..##. ##..##. ##..##. ##..##. ##..##. .###### ....##. ....##. ....##.', '5': '###### ##.... ##.... ##.... #####. ....## ....## ....## #####.', '6': '.####. ##.... ##.... ##.... #####. ##..## ##..## ##..## .####.', '7': '###### ....## ....## ...##. ..##.. ..##.. ..##.. ..##.. ..##..', '8': '.####. ##..## ##..## ##..## .####. ##..## ##..## ##..## .####.', '9': '.####. ##..## ##..## ##..## .##### ....## ....## ....## .####.', D: '#####. ##..## ##..## ##..## ##..## ##..## ##..## ##..## #####.', '-': '.... .... .... .... #### .... .... .... ....', A: '..##.. ..##.. .####. .####. .####. ###### ##..## ##..## ##..##', Y: '##..## ##..## .####. .####. ..##.. ..##.. ..##.. ..##.. ..##..', 개막: '#####.#.#.#####..#. ....#.#.#.#...#..#. ....#.#.#.#...#..## ....#.#.#.#...#..#. ...#..###.#####..#. ...#..#.#.......... ..#...#.#..#######. ##....#.#........#. ......#.#........#.' };
  function opening() {
    const text = window.facts.dday(); if (canvas.dataset.dday != text) canvas.dataset.dday = text; if (!text) return; g.fillStyle = '#fff'; g.fillRect(238, 37, 35, 21);
    const write = (parts, y, c) => { let x = 238 + Math.floor((35 - parts.reduce((n, p) => n + p[0].length + 1, -1)) / 2); g.fillStyle = c; for (const p of parts) { p.forEach((row, j) => [...row].forEach((v, i) => { if (v == '#') g.fillRect(x + i, y + j, 1, 1); })); x += p[0].length + 1; } };
    write([GLYPH.개막.split(' ')], 38, '#5c1c42'); write([...text].map(c => GLYPH[c].split(' ')), 49, '#d6203f');
  }
  // lovely facade decor : pixel heart garlands on roof & floor divider, mini animals perched on roof, right-edge ribbons, and garden flowers (all clear of labels & boards)
  function decor(t) {
    const px = (x, y, w, h, c) => { g.fillStyle = c; g.fillRect(x, y, w, h); };
    const sprite = (x0, y0, rows, pal) => rows.forEach((r, j) => { for (let i = 0; i < r.length; i++) { const c = pal[r[i]]; if (c) { g.fillStyle = c; g.fillRect(x0 + i, y0 + j, 1, 1); } } });
    const miniHeart = (x, y, c, hi = '#fff') => {
      px(x, y, 2, 1, c); px(x + 3, y, 2, 1, c);
      px(x, y + 1, 5, 1, c); px(x + 1, y + 2, 3, 1, c); px(x + 2, y + 3, 1, 1, c);
      px(x + 1, y + 1, 1, 1, hi);
    };
    const miniBow = (x, y) => sprite(x, y, [
      '.oo...oo.',
      'opPo.oPpo',
      'oPpoooPpo',
      '.ooPpooo.',
      '..op.po..'
    ], { o: '#5c1c42', p: '#ff4f7d', P: '#ffc2d8' });

    // 1. Top roof pixel heart garland (x=54..344, y=14..19 — strictly inside roof beam, clear of 2층 & 스포츠 경기 일정)
    const HCOL = [['#ff4f7d', '#ffd0dc'], ['#fff7fa', '#ffffff'], ['#ffe28a', '#fff9d6'], ['#a8dcff', '#e4f5ff'], ['#b6f0d8', '#e8fff5']];
    for (let seg = 0; seg < 6; seg++) {
      const sx = 56 + seg * 48;
      // gentle curved pixel swag string inside y=14..17
      for (let i = 0; i < 48; i += 2) {
        const dy = Math.round(Math.sin(i / 48 * Math.PI) * 2);
        px(sx + i, 14 + dy, 2, 1, '#b54678');
      }
      // pearl beads + center heart in each swag
      px(sx + 10, 16, 2, 2, '#fff5fa');
      px(sx + 36, 16, 2, 2, '#fff5fa');
      const [c, hi] = HCOL[seg % HCOL.length];
      px(sx + 20, 15, 7, 4, '#5c1c42');
      px(sx + 21, 19, 5, 1, '#5c1c42');
      miniHeart(sx + 21, 15, c, hi);
    }

    // 2. Floor divider pixel heart garland (x=56..344, y=177..182 — strictly inside 1층 top pink beam, clear of 1층/자기개발/취미생활/19:03)
    for (let seg = 0; seg < 6; seg++) {
      const sx = 56 + seg * 48;
      for (let i = 0; i < 48; i += 2) {
        const dy = Math.round(Math.sin(i / 48 * Math.PI) * 1.6);
        px(sx + i, 177 + dy, 2, 1, '#b54678');
      }
      px(sx + 11, 179, 2, 1, '#fff5fa');
      px(sx + 35, 179, 2, 1, '#fff5fa');
      const [c, hi] = HCOL[(seg + 2) % HCOL.length];
      px(sx + 20, 178, 7, 4, '#5c1c42');
      px(sx + 21, 182, 5, 1, '#5c1c42');
      miniHeart(sx + 21, 178, c, hi);
    }

    // 3. Right-edge cute ribbon badges balancing 2층 & 1층 buttons on the left
    miniBow(352, 14);
    miniBow(352, 177);

    // 4. Mini pixel animals perched on the 2층 roof (y=1..13, in the open sky above roof!)
    const bob = i => still ? 0 : (Math.sin(t * 2.2 + i * 1.7) > .75 ? 1 : 0);
    // Mini Teddy Bear (x=76)
    sprite(74, 2 - bob(0), [
      '.oo.....oo.',
      'oBbo...obBo',
      'oBboooooBbo',
      '.oBBBBBBBo.',
      'oBBbBBBbBBo',
      'oBkBcccBkBo',
      'oBpBckcBpBo',
      '.oBBcccBBo.',
      '.oBBBBBBBo.',
      'oBBbBBBbBBo',
      '.oo.ooo.oo.'
    ], { o: '#5c1c42', B: '#d69058', b: '#f2be8c', c: '#fff0dc', k: '#4a1c36', p: '#ff8fb8' });
    // Mini White Bunny (x=162)
    sprite(160, 1 - bob(1), [
      '..oo...oo..',
      '.oWpo.opWo.',
      '.oWpo.opWo.',
      '.oWpo.opWo.',
      '..oWWWWWoo.',
      '.oWWWWWWWWo',
      '.oWkWWWWkWo',
      '.oWpWppWpWo',
      '..oWWWWWWo.',
      '.oWWsWWsWWo',
      '..ooWWWWoo.',
      '...oo..oo..'
    ], { o: '#5c1c42', W: '#ffffff', p: '#ff9ec0', k: '#4a1c36', s: '#f0dbe6' });
    // Mini Hamster (x=248)
    sprite(246, 3 - bob(2), [
      '.oo.....oo.',
      'oHhooooohHo',
      'oHHHHHHHHHo',
      'oHkHHHHHkHo',
      'oHpHwwwHpHo',
      'oHHwwwwwHHo',
      'oHwwwwwwwHo',
      '.oHwssswwHo',
      '.oHwwwwwwHo',
      '..oo...oo..'
    ], { o: '#5c1c42', H: '#f7be72', h: '#ffe0a8', w: '#fff8ea', k: '#4a1c36', p: '#ff8fb8', s: '#d99a5b' });
    // Mini Bluebird (x=322)
    sprite(322, 4 - bob(3), [
      '....ooo....',
      '..ooSSSoo..',
      '.oSSsSSSSo.',
      'oSSkSSSSSyo',
      'oSSpSSSSyyo',
      '.oSSwwwSSo.',
      '.ooSwSSSoo.',
      '...oSoSo...',
      '..oo...oo..'
    ], { o: '#5c1c42', S: '#74c8ff', s: '#c2e8ff', w: '#ffffff', k: '#4a1c36', p: '#ff9ec0', y: '#ffbb2e' });

    // 5. Bottom garden flowers & tiny hearts (y=338..348, well below 업무 & AI 회의실)
    const flower = (x, y, c) => {
      px(x + 1, y, 2, 1, c); px(x, y + 1, 4, 2, c); px(x + 1, y + 3, 2, 1, c);
      px(x + 1, y + 1, 2, 2, '#ffe28a');
      px(x + 1, y + 4, 2, 2, '#4aa858');
    };
    flower(20, 340, '#fff'); flower(34, 343, '#ff9ec0'); flower(146, 341, '#fff');
    flower(164, 343, '#ffd0e2'); flower(328, 342, '#fff'); flower(344, 340, '#ff9ec0');
  }
  function draw(t) {
    sky(); g.setTransform(2, 0, 0, 2, 0, 0); g.imageSmoothingEnabled = false; g.drawImage(img.room, 0, 0); for (const [k, x, y] of [['tig', 222, 90], ['red', 294, 92]]) g.drawImage(img[k], x, y, img[k].width / 2, img[k].height / 2); clocks(); opening(); decor(t);
    FRIENDS.forEach(([k], i) => { const hop = still ? 0 : (i == 0 || i == 4) ? Math.round(Math.abs(Math.sin(t * 3 + i)) * 2) : Math.round((Math.sin(t * 1.7 + i) + 1) / 2); g.drawImage(img[k], 146 + i * 36, 224 - hop); });
    g.drawImage(img.table, 0, 0);
    const x = Math.round(girl.x), y = Math.round(girl.y), climb = girl.pose == 'climb', ladder = () => g.drawImage(img.ladder, LADDER.x - 16, LADDER.top);
    const f = Math.floor(step) % 2 + 1;
    if (girl.floor == 1 || climb) ladder();
    if (climb) { const s = img['jjining-climb' + f]; g.drawImage(s, x - 37, y - s.height + 3); }
    else {
      g.fillStyle = 'rgba(110,40,70,.28)'; g.fillRect(x - 20, y - 1, 40, 3); g.fillRect(x - 15, y - 2, 30, 5);
      g.drawImage(girl.pose == 'walk' ? img['jjining-step' + f] : img.jjining, x - 37, y - 72 - (girl.pose == 'walk' && f == 1 ? 1 : 0));
    }
    if (girl.floor == 2 && !climb) ladder();
    for (const [k, , , , , , hx, hy] of THINGS) { if (!hx) continue; const h = hy + (still ? 0 : Math.round(Math.sin(t * 3 + hx) * 1.2)); g.fillStyle = '#5c1c42'; g.fillRect(hx - 4, h, 9, 4); g.fillRect(hx - 3, h - 1, 3, 7); g.fillRect(hx + 1, h - 1, 3, 7); g.fillRect(hx - 2, h + 4, 5, 3); g.fillRect(hx - 1, h + 6, 3, 2); g.fillStyle = '#ff4f7d'; g.fillRect(hx - 3, h + 1, 7, 2); g.fillRect(hx - 2, h, 2, 4); g.fillRect(hx + 1, h, 2, 4); g.fillRect(hx - 2, h + 3, 5, 1); g.fillRect(hx - 1, h + 4, 3, 1); g.fillRect(hx, h + 5, 1, 1); g.fillStyle = '#ffd0dc'; g.fillRect(hx - 2, h + 1, 1, 1); }
    if (easing && performance.now() > easing) { easing = 0; stage.classList.remove('ease'); }
    if (view.floor && !drag && !easing) {
      const f = girl.y > 195 ? 1 : 2, x = girl.x - W / 4;
      if (girl.pose == 'climb' && view.floor != f) { view.floor = f; view.x = x; glide(); } else if (girl.pose != 'stand' && girl.floor == view.floor) { view.x = x; look(); }
    }
    me.move(x, climb ? y + 9 : y + 3);
    const c = canvas.getContext('2d'); c.imageSmoothingEnabled = false; c.drawImage(art, 0, 0, canvas.width, canvas.height);
  }
  const fit = () => { const k = Math.max(1, Math.ceil(map.clientWidth * devicePixelRatio / W - .02)) * 2; if (canvas.width != W * k) { canvas.width = W * k; canvas.height = H * k; } look(); };
  Promise.all(FILES.map(n => new Promise((ok, no) => { const i = img[n] = new Image(); i.onload = ok; i.onerror = no; i.src = `./${n}.png`; }))).then(() => {
    let last = performance.now(); fit(); addEventListener('resize', fit);
    const loop = now => { const dt = Math.min(.05, (now - last) / 1000); last = now; act(dt); draw(now / 1000); window.ready = true; requestAnimationFrame(loop); }; requestAnimationFrame(loop);
    window.office = { girl, go, visit, zoom, view };
  }, () => document.getElementById('note').textContent = '그림을 불러오지 못했어요. 새로고침해 주세요.');
}
