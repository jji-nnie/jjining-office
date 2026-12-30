// What stays on this device. The names and numbers for 업무보고 and the words 찌닝 does not want to send are kept in this browser only :
// never in the database, never in anything an AI, Notion or the relay server gets. scan() and mask() look at what is about to be sent.
window.shield = (() => {
  const KEY = 'office-mine', G = '[-.\\s‐–)]{0,3}', ears = [];
  const get = () => { try { const v = JSON.parse(localStorage.getItem(KEY) ?? '{}'); return { people: Array.isArray(v.people) ? v.people : [], words: typeof v.words == 'string' ? v.words : '' }; } catch { return { people: [], words: '' }; } };
  const set = part => { try { localStorage.setItem(KEY, JSON.stringify({ ...get(), ...part })); ears.forEach(f => f()); return true; } catch { return false; } };
  const clear = () => { try { localStorage.removeItem(KEY); } catch { /* nothing was kept */ } ears.forEach(f => f()); };
  const FIXED = [
    ['주민번호', new RegExp(`(?<!\\d)\\d{2}(?:0[1-9]|1[0-2])(?:0[1-9]|[12]\\d|3[01])[-\\s‐–]{0,3}[1-8][\\d*]{6}(?!\\d)`, 'g')],
    ['사업자번호', /(?<!\d)\d{3}[-\s‐–]\d{2}[-\s‐–]\d{5}(?!\d)/g],
    ['이메일', /[\w.+-]+\s?@\s?[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+/g],
    ['전화번호', new RegExp(`(?<![\\d.,])\\(?(?:\\+82${G}0?|0)(?:1[016789]|2|[3-6]\\d|70|80)${G}\\d{3,4}${G}\\d{4}(?!\\d)`, 'g')],
    ['전화번호', /(?<![\d-])(?!(?:19|20)\d\d-(?:(?:19|20)\d\d|(?:0[1-9]|1[0-2])[0-3]\d)(?!\d))\d{4}-\d{4}(?![\d-])/g], // a number inside the office, or 1588-0000. Not two years, not a year and a day
    ['계좌번호', /(?<![\d-])(?:\d{2,6}-\d{2,6}-\d{2,7}(?:-\d{1,4})?|(?:(?:계좌(?:번호)?|(?:국민|신한|우리|하나|농협|기업|카카오뱅크|토스뱅크|케이뱅크|우체국|새마을|수협|신협|부산|대구|광주|전북|제주|경남|SC제일|씨티|IBK|KB|NH)(?:은행)?)\s*[:：]?\s*)\d[\d-]{9,18}\d)(?!\d)/g],
    ['도로명주소', /(?:[가-힣]{2,10}(?:특별시|광역시|특별자치시|도|특별자치도)\s+)?(?:[가-힣]{1,8}(?:시|군|구)\s+)?(?:[가-힣]{1,8}(?:읍|면)\s+)?[가-힣0-9]{2,12}(?:대로|\d*번길|(?<![\s(])길|(?<!으)로)\s+\d{1,5}(?:-\d{1,4})?(?:\s*(?:지하\s*)?\d{1,4}(?:층|호|동))?/g],
    ['지번주소', /(?:[가-힣]{2,10}(?:특별시|광역시|특별자치시|도|특별자치도)\s+)?(?:[가-힣]{1,8}(?:시|군|구)\s+)?[가-힣]{1,8}(?:읍|면|동|리|가)\s+(?:산\s*)?\d{1,4}(?:-\d{1,4})+(?:번지)?|(?:[가-힣]{1,8}(?:시|군|구)\s+)[가-힣]{1,8}(?:읍|면|동|리|가)\s+(?:산\s*)?\d{1,4}(?:-\d{1,4})?(?:번지)?/g],
    ['보안 문구', /(?:비\s*공\s*개|대\s*외\s*비(?!용)|내\s*부\s*결\s*재)/g]
  ];
  const loose = (w, gap) => new RegExp([...w.replace(/\s+/g, '')].map(c => c.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join(gap), 'gi');
  function rules() {
    const { people, words } = get(), list = words.split(/[,\n]/).map(w => w.trim()).filter(w => w.replace(/\s/g, '').length > 1), out = [...FIXED];
    for (const p of (Array.isArray(people) ? people : [])) { const n = String(p?.name ?? '').trim(), t = String(p?.tel ?? '').replace(/\D/g, ''); if (n.replace(/\s/g, '').length > 1) out.push(['이름', loose(n, '\\s*')]); if (t.length > 5) out.push(['전화번호', loose(t, '[-.\\s]*')]); }
    for (const w of list.sort((a, b) => b.length - a.length)) out.push(['내부 키워드', loose(w, '\\s*')]); return out;
  }
  function maskValue(kind, raw) {
    const s = String(raw ?? '').trim();
    if (kind == '주민번호') return '******-*******';
    if (kind == '사업자번호') { const d = s.replace(/\D/g, ''); return d.length == 10 ? `${d.slice(0, 3)}-**-*****` : '[사업자번호]'; }
    if (kind == '전화번호') {
      const d = s.replace(/\D/g, '');
      if (/^82/.test(d) && d.length >= 11) { const loc = '0' + d.slice(2); return `${loc.slice(0, 3)}-****-${loc.slice(-4)}`; }
      if (d.length >= 10) { const p = d.startsWith('02') ? 2 : 3; return `${d.slice(0, p)}-${'*'.repeat(Math.max(3, d.length - p - 4))}-${d.slice(-4)}`; }
      if (d.length == 9 && d.startsWith('02')) return `02-***-${d.slice(-4)}`;
      if (d.length == 8) return `****-${d.slice(-4)}`;
      return s.replace(/\d(?=\d{4})/g, '*');
    }
    if (kind == '이메일') {
      const [id, dom] = s.replace(/\s+/g, '').split('@');
      if (!dom) return '***@***';
      const head = id.length > 2 ? id.slice(0, 2) : id.slice(0, 1);
      const dParts = dom.split('.'), tld = dParts.length > 1 ? '.' + dParts.slice(1).join('.') : '';
      return `${head}***@***${tld}`;
    }
    if (kind == '계좌번호') {
      let keep = 4;
      const chars = [...s];
      for (let i = chars.length - 1; i >= 0; i--) {
        if (/\d/.test(chars[i])) { if (keep > 0) keep--; else chars[i] = '*'; }
      }
      return chars.join('');
    }
    if (kind == '이름') {
      const c = [...s.replace(/\s+/g, '')];
      if (c.length <= 1) return '*';
      if (c.length == 2) return c[0] + '*';
      return c[0] + '*'.repeat(c.length - 2) + c.at(-1);
    }
    if (kind == '도로명주소' || kind == '지번주소') return '[주소 마스킹]';
    if (kind == '보안 문구') return '[보안문구]';
    return '[가린 말]';
  }
  function isRealMatch(kind, raw) {
    if (kind == '계좌번호') {
      const digits = raw.replace(/\D/g, '');
      if (digits.length < 10 || digits.length > 16) return false;
      if (/^(?:19|20)\d{2}-(?:0[1-9]|1[0-2])-(?:0[1-9]|[12]\d|3[01])$/.test(raw.trim())) return false;
    }
    if (kind == '도로명주소') {
      // avoid ordinary Korean particles like "앞으로 3", "다음으로 2"
      if (/^(?:앞|뒤|옆|위|아래|안|밖|속|다음|처음|끝|서로|따로|바로|새로|홀로|절로|주로|실로|별도로|추가로|임시로|무료로|유료로|최대로|최소로|평균로|길)\s+\d/.test(raw.trim())) return false;
    }
    return true;
  }
  function look(text) {
    const found = []; let t = String(text ?? '').replace(/[０-９]/g, c => String.fromCharCode(c.charCodeAt(0) - 0xfee0)).replace(/＠/g, '@'); // full-width figures count too
    const parts = [t]; for (const [kind, re] of rules()) for (let i = 0; i < parts.length; i += 2) { // what is already hidden is not looked at again
      let last = 0; const p = parts[i], cut = []; for (const m of p.matchAll(re)) { const hit = m[0].trim(); if (!isRealMatch(kind, hit)) continue; const rep = maskValue(kind, hit); found.push({ kind, text: hit, masked: rep }); cut.push(p.slice(last, m.index), rep); last = m.index + m[0].length; } if (cut.length) { parts.splice(i, 1, ...cut, p.slice(last)); i += cut.length; }
    }
    return { found: found.filter((f, i) => found.findIndex(x => x.kind == f.kind && x.text == f.text) == i), masked: parts.join('') };
  }
  // words that keep the whole text in the office, whatever 찌닝 presses. Everyday words (연극비, 공기밀도, 특징계산, 상징계, 대외비용, 극비용) are let through
  const SECRET = ['대외비', '극비', '기밀', '비밀문서', '보안문서', '비공개문서', '인사기록', '징계', '감찰'], NOT = { 대외비: ['', '(?!용)'], 극비: ['(?<!연)', '(?!용)'], 기밀: ['(?<!공)', ''], 징계: ['(?<![특상])', ''] }, KINDS = SECRET.map(w => [w, new RegExp((NOT[w]?.[0] ?? '') + (w.length > 3 ? w.replace(/(문서|기록)$/, '\\s*$1') : w) + (NOT[w]?.[1] ?? '') + (w.length < 4 ? `|(?<![가-힣])${[...w].join('\\s+')}(?![가-힣]{2})` : ''))]);
  const secret = text => KINDS.filter(([, re]) => re.test(String(text ?? ''))).map(([w]) => w), stop = (text, ok) => secret(text).length > 0 || !ok && scan(text).length > 0;
  const noGo = text => { const w = secret(text); return w.length ? `'${w.join("', '")}' : 이 말이 있어서 AI에 보내지 않았어요.` : ''; };
  const scan = text => look(text).found, mask = text => { const r = look(text); return r.found.length ? r.masked : text; };

  // ---- 표기 점검 : how a public document writes dates, times, money, 붙임 and 끝, and words that have an easier one.
  // Plain rules, on this device only : nothing is sent anywhere and nothing is changed. Each rule names where it comes from (SRC).
  const SRC = {
    영: ['행정업무의 운영 및 혁신에 관한 규정 제7조', 'https://www.law.go.kr/법령/행정업무의운영및혁신에관한규정/제7조'],
    규칙2: ['같은 규정 시행규칙 제2조', 'https://www.law.go.kr/법령/행정업무의운영및혁신에관한규정시행규칙/제2조'],
    규칙4: ['같은 규정 시행규칙 제4조', 'https://www.law.go.kr/법령/행정업무의운영및혁신에관한규정시행규칙/제4조'],
    교육청: ['경기도교육청 공문서 작성법 (행정안전부 편람 인용)', 'https://www.goe.go.kr/resource/old/BBSMSTR_000000000028/BBS_202412020400149880.pdf'],
    민원: ['민원 처리에 관한 법률 제27조', 'https://www.law.go.kr/법령/민원처리에관한법률/제27조'],
    국어원: ['국립국어원 쉬운 공공언어 쓰기 길잡이', 'https://korean.go.kr/common/download.do?c_file_name=901b4032-ae19-4457-87b7-e0f61c04378e.pdf&file_path=etcData&o_file_name=guide.pdf'],
    순화어: ['경기도교육청 자료 (국립국어원 2022년 순화어 인용)', 'https://www.goe.go.kr/resource/old/BBSMSTR_000000030111/BBS_202405091259178100.pdf'],
    행안부: ['행정안전부 2019년 한자어 바꾸기 (뉴스 보도)', 'https://www.newsquest.co.kr/news/articleView.html?idxno=70921'],
    달력: ['달력 계산', '']
  };
  const L = '(?<![가-힣])', WORDS = [
    ['순화어', [[L + '금번', '이번'], [L + '익일', '다음 날'], [L + '익월', '다음 달'], [L + '익년', '다음 해'], [L + '차년도', '다음 연도'], [L + '당해(?= |연도|년도|기관|사업)', '그, 해당'], [L + '동법(?![가-힣])', '같은 법'], ['불입', '납입, 납부'], ['적의 ?조치', '적절한 조치'], [L + '지득', '알게 됨'], ['거래선', '거래처'], [L + '견습', '수습'], ['잔고', '잔액'], [L + '가불', '선지급'], ['행선지', '목적지'], [L + '가료', '치료'], ['거버넌스', '민관 협력, 협치'], [L + '니즈', '필요, 수요'], ['제로화', '없애기'], ['킥오프', '첫 회의'], ['태스크포스|(?<![A-Za-z])TF(?![A-Za-z])', '전담팀'], ['리스크', '위험'], ['바우처', '이용권'], ['아카이브', '자료 보관소'], ['액션 ?플랜', '실행 계획'], ['라운드 ?테이블', '원탁회의'], ['롤모델', '본보기'], ['브로슈어', '안내서, 소책자'], ['(?<![A-Za-z])MOU(?![A-Za-z])', '업무 협약'], ['스타트업', '새싹 기업']]],
    ['행안부', [[L + '공여', '제공'], ['(?<![시국실장도옥])내역(?!사)', '내용'], [L + '잔여', '남은, 나머지'], ['(?<!유산 |유산에 |유네스코 |목록 |목록에 )(?<![가-힣])등재', '적다'], [L + '부착', '붙이다'], [L + '소명(?=하|했|할|해|한|자료| 자료)', '밝히다'], [L + '용이', '쉽다'], [L + '감(?:하여|하고|한다|함(?![가-힣]))', '줄이다'], ['[을를] 요(?:하|함|한)', '필요하다'], [L + '제반', '모든, 여러 가지'], [L + '순차로', '차례로']]],
    ['국어원', [[L + '필히', '반드시'], ['(?:제출|이용|조치|협조|참석|회신) ?(?:바람|요망)(?![가-힣])', '…해 주시기 바랍니다'], ['에 있어서', '에서'], ['모니터링', '점검'], ['글로벌', '국제, 세계'], ['키노트 ?스피치', '기조연설'], ['R&D', '연구개발'], ['계약시(?![가-힣])', '계약할 때'], ['(?:승인|계약|체결|완료|종료)후(?![가-힣])', '띄어 쓰기 (예 : 승인 후)'], ['기한내(?![가-힣])', '기한 내']]]
  ].flatMap(([src, list]) => list.map(([re, to]) => [new RegExp(re, 'g'), to, src]));
  const D = '일이삼사오육칠팔구', DAY = '일월화수목금토', okDay = (y, m, d) => { const x = new Date(y, m - 1, d); return x.getMonth() == m - 1 && x.getDate() == d ? DAY[x.getDay()] : ''; };
  const han = n => { let out = ''; for (let i = 4; i >= 0; i--) { const part = Math.floor(n / 1e4 ** i) % 1e4; if (part) out += [3, 2, 1, 0].map(k => { const x = Math.floor(part / 10 ** k) % 10; return x ? D[x - 1] + ['', '십', '백', '천'][k] : ''; }).join('') + ['', '만', '억', '조', '경'][i]; } return out; };
  const same = (a, b) => { const f = t => t.replace(/[\s,금원정]/g, '').replace(/일(?=[십백천])/g, '').replace(/^일만/, '만'); return f(a) == f(b); };
  const UNIT = { 십: 10, 백: 100, 천: 1e3, 만: 1e4, 억: 1e8, 조: 1e12 };
  function amount(t) { // '1억 2,000만' : 120000000. null when it can be read in two ways
    let sum = 0, was = Infinity; for (const m of t.matchAll(/([\d,]+(?:\.\d+)?)\s?([십백천만억조]*)/g)) { const u = [...m[2]].reduce((a, c) => a * UNIT[c], 1), n = +m[1].replace(/,/g, ''); if (!(n >= 0) || u >= was) return null; sum += n * u; was = u; } return sum > 0 && sum < 1e16 && Math.abs(sum - Math.round(sum)) < 1e-6 ? Math.round(sum) : null;
  }
  function polish(text, form = '') {
    const out = [], news = form == '보도자료', draft = form == '기안문·협조전', letter = draft || form == '민원 답변', add = (kind, text, to, why, src) => { if (!out.some(o => o.text == text && o.why == why)) out.push({ kind, text: text.trim(), to, why, src }); };
    const lines = String(text ?? '').replace(/https?:\/\/\S+/g, ' ').split('\n').map(l => l.replace(/\*\*/g, '').trimEnd()).filter(l => l.trim()), p2 = n => String(n).padStart(2, '0');
    for (const l of lines) {
      const row = /^\s*\|/.test(l), wday = (y, m, d, w, t) => { const real = okDay(y, m, d); if (!real) add('날짜', t, '', '달력에 없는 날짜예요', '달력'); else if (w && w != real) add('날짜', t, `(${real})`, '요일이 달력과 달라요', '달력'); };
      for (const m of l.matchAll(/(?:(\d{4})년\s*)?(?<!\d)(\d{1,2})월\s*(\d{1,2})일(?!간)(?:\s?\(([일월화수목금토])(?:요일)?\))?/g)) { const [t, y, mo, d, w] = m; if (+mo > 12 || +d > 31) { add('날짜', t, '', '달력에 없는 날짜예요', '달력'); continue; } const wrong = y && w && okDay(+y, +mo, +d) && okDay(+y, +mo, +d) != w; if (y && (news || !wrong)) wday(+y, +mo, +d, w, t); if (!news) add('날짜', t, `${y ? y + '. ' : ''}${+mo}. ${+d}.${w ? `(${y ? okDay(+y, +mo, +d) || w : w})` : ''}`, '연, 월, 일 글자 대신 온점을 찍어요' + (wrong ? '. 요일도 달력과 달라요' : ''), '영'); }
      for (const m of l.matchAll(/(?<![\d.\-\/가-힣]|제)((?:19|20)\d\d)\s*([.\-\/])\s*(\d{1,2})\s*\2\s*(\d{1,2})(?!\d)(\.?)(?:\s?\(([일월화수목금토])\))?/g)) {
        const [t, y, sep, mo, d, dot, w] = m; if (+mo > 12 || !+mo || +d > 31 || !+d || sep != '.' && l[m.index + t.length] == '-') continue; wday(+y, +mo, +d, w, t); const good = `${y}. ${+mo}. ${+d}.`, now = t.replace(/\s?\([^)]*\)$/, ''); if (now != good) add('날짜', t, good + (w ? `(${okDay(+y, +mo, +d) || w})` : ''), sep != '.' ? '온점을 찍고 한 칸씩 띄워요' : !dot ? '일 다음에도 온점을 찍어요' : /^0/.test(mo) || /^0/.test(d) ? '한 자리 월, 일 앞에 0을 쓰지 않아요' : '온점 다음에 한 칸씩 띄워요', sep != '.' ? '영' : '교육청');
      }
      if (!news) for (const m of l.matchAll(/(?:(오전|오후|새벽|아침|낮|저녁|밤|AM|PM)\s?)?(?<![\d:.])(\d{1,2})(?:시(?![간군도민장설세])(?:\s?(\d{1,2})분|\s?(반))?|:(\d\d))/gi)) {
        const [t, part, h0, min, half, colon] = m; if (colon && !part || +h0 > 24) continue; let h = +h0; const P = part?.toUpperCase(); if (/^(오후|저녁|PM)$/.test(P) && h < 12) h += 12; if (/^(오전|AM|새벽)$/.test(P) && h == 12) h = 0; if (P == '낮' && h < 6) h += 12; add('시간', t, P == '밤' || !P && h && h < 7 ? '' : `${p2(h)}:${half ? '30' : p2(min ?? colon ?? 0)}`, '24시각제로 쓰고 쌍점을 찍어요', '영');
      }
      for (const m of l.matchAll(/(금\s?)?(?<![\d.,])(\d[\d,]*(?:\.\d+)?(?:\s?[십백천만억조]+(?:\s?\d[\d,]*\s?[십백천만]*)*)?)\s?원(?![장고격칙인래산점])(\s?\(([^)]*)\))?/g)) {
        const [t, gold, raw, , inside] = m, n = amount(raw); if (n == null) continue; const digits = n.toLocaleString('en-US'), full = `금${digits}원(금${han(n)}원)`, words = inside && /^[\s금일이삼사오육칠팔구십백천만억조원정]+$/.test(inside) ? inside : '';
        if (words && !same(words, han(n))) add('금액', t, full, '숫자와 한글 금액이 서로 달라요', '규칙2'); else if (letter && !row && (!words || !gold)) add('금액', t.replace(/\s?\([^)]*\)$/, words ? '$&' : ''), full, '숫자로 쓰고 괄호 안에 한글로 한 번 더 적어요', '규칙2'); else if (/\d{4,}/.test(raw.replace(/\.\d+/, '')) && !raw.includes(',')) add('금액', t, digits + '원', '천 단위마다 쉼표를 찍어요', '규칙2');
      }
      for (const [re, to, src] of WORDS) for (const m of l.matchAll(re)) add('쉬운 말', m[0].replace(/^[을를] /, ''), to, '더 쉬운 말이 있어요', src);
    }
    if (draft && lines.length) {
      const last = lines.at(-1), at = lines.findIndex(l => /^\s*붙\s*임(?=\s|:|$)/.test(l)), ends = /(?:^|\s)끝\.?\s*$/.test(last), item = l => l.replace(/^\s*붙\s*임\s*:?\s*/, '').replace(/\s*끝\.?\s*$/, '').trim();
      if (!ends) add('끝 표시', /끝\.?\s*$/.test(last) ? last.trim().slice(-14) : '맨 끝', /^\s*\|/.test(last) ? '표 아래 줄에 "끝."' : '한 글자 띄우고 "끝."', /[^\s]끝\.\s*$/.test(last) ? '"끝." 앞을 한 글자 띄워요' : '본문이나 붙임의 마지막에 "끝."을 적어요', '규칙4');
      else if (!/(?:^|\s\s)끝\.?\s*$/.test(last)) add('끝 표시', last.trim().slice(-14), '두 칸 띄우고 "끝."', '"끝." 앞은 한 글자(빈칸 두 번) 띄워요', '교육청');
      lines.slice(0, -1).forEach(l => { if (/\s끝\.\s*$/.test(l)) add('끝 표시', l.trim().slice(-14), '맨 마지막으로 옮기기', '"끝." 다음에 글이 더 있어요', '규칙4'); });
      if (at < 0) { const m = lines.map(l => /별첨|첨부|붙임/.exec(l)).find(Boolean); if (m) add('붙임', m[0], '붙임  이름 1부.', '붙일 것을 말했는데 "붙임" 줄이 없어요', '규칙4'); }
      else {
        if (/^\s*붙\s*임\s*:/.test(lines[at])) add('붙임', '붙임 :', '붙임  이름 1부.', '"붙임" 다음에는 쌍점 없이 두 칸을 띄워요', '교육청');
        const items = lines.slice(at).map(item).filter(Boolean); if (!items.length) add('붙임', '붙임', '붙임  이름 1부.', '첨부물의 이름과 수량을 적어요', '규칙4');
        for (const t of items) if (!/\d+\s?(부|매|장|건|개|권|쪽|통|점|식)\.?(\s|$)/.test(t)) add('붙임', t.slice(0, 30), t.replace(/\.$/, '').slice(0, 30) + ' 1부.', '첨부물의 수량이 없어요', '규칙4'); if (items.length > 1 && items.some(t => !/^\d+\./.test(t))) add('붙임', `붙임 ${items.length}개`, '1. … 2. …', '두 가지 이상이면 번호를 붙여요', '규칙4');
      }
    }
    if (form == '민원 답변') { const all = lines.join(' '), no = /불가(?:능|합니다|함)|기(?:가|는|에는)? (?:어렵|어려|곤란)|할 수 없(?:습니다|음|어)|거부|반려/.exec(all); if (no && !/이의신청|이의 신청|행정심판|행정소송|구제/.test(all)) add('민원 답변', no[0], '거부하는 이유와 구제절차 (예 : 이의신청)', '민원을 들어주지 않을 때는 함께 알려야 해요', '민원'); }
    return out;
  }
  return { get, set, clear, scan, secret, stop, noGo, SECRET, mask, polish, han, SRC, on: f => ears.push(f) };
})();
