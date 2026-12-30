// 서류 : turns what an AI reported into something to look at, and into a file (엑셀, PDF, 한글).
// The AI writes three simple shapes of line : "# 제목" and "## 절", "- 항목", and "| 칸 | 칸 |". Everything else is a plain paragraph.
window.papers = (() => {
  const clean = t => t.replace(/\*\*(.+?)\*\*/g, '$1').replace(/<br\s*\/?>/gi, ' ').trim(), cells = l => l.trim().replace(/^\||\|$/g, '').split('|').map(clean);
  const num = t => /^[-−]?\d{1,3}(,\d{3})+(\.\d+)?$|^[-−]?\d+(\.\d+)?$/.test(t) && !/^0\d/.test(t) ? +t.replace(/,/g, '').replace('−', '-') : null, show = n => n.toLocaleString('en-US', { maximumFractionDigits: 6 });
  // a table is two or more lines in a row that look like | 칸 | 칸 |. The dashed line under the first one is often forgotten by the AI, so it is not needed
  const isRow = l => /^\|.*\|$/.test(l?.trim() ?? ''), isDash = l => /^\|[\s:|-]+\|$/.test(l?.trim() ?? '') && l.includes('-'), MONEY = /금액|단가|예산|비용|\(.*원\)/;
  const TOTAL = /^(합\s*계|총\s*계|총\s*합|계)$/;
  function split(text) { // "확인할 점" is for 찌닝 : it is shown, but never goes into a file
    const all = text.replace(/^```\w*\s*$/gm, '').trim().split('\n'), i = all.findLastIndex(l => /^\W*(확인할 점\s*:|\(글이 길어서)/.test(l)); return i > 0 ? [all.slice(0, i).join('\n').trim(), all.slice(i).join('\n').trim()] : [all.join('\n'), ''];
  }
  function parse(text) {
    const out = [], ls = text.split('\n');
    for (let i = 0; i < ls.length; i++) {
      const l = ls[i], s = l.trim(); let m;
      if (isRow(s) && isRow(ls[i + 1])) { const rows = []; for (; isRow(ls[i]); i++) if (!isDash(ls[i])) rows.push(cells(ls[i])); i--; const w = rows[0].length; out.push({ t: 'table', rows: rows.map(r => Array.from({ length: w }, (_, k) => r[k] ?? '')) }); }
      else if ((m = /^(#{1,4})\s+(.+)/.exec(s))) out.push({ t: m[1].length == 1 ? 'h1' : 'h2', text: clean(m[2]) });
      else if ((m = /^(\s*)[-*•]\s+(.+)/.exec(l))) out.push({ t: 'li', deep: m[1].length > 1, text: clean(m[2]) });
      else if (s && !/^-{3,}$/.test(s)) out.push({ t: 'p', text: clean(s) });
    }
    return out;
  }
  // 업무보고 has its own four kinds of line : □ (a part), ○, - and ※ (a note). Whatever the AI wrote is sorted into these
  const NOTE = /^(※|\*(?!\*))\s*/, sort = blocks => { let first = true; return blocks.map(b => { if (b.t == 'table') return b; if (b.t == 'h1' && first) { first = false; return b; } const text = b.text.replace(/^[□○ㅇ◦∙•\-–]\s+/, ''); return b.t == 'h1' || b.t == 'h2' ? { t: 'h2', text: text.replace(/^□\s*/, '') } : NOTE.test(b.text) ? { t: 'note', text: b.text.replace(NOTE, '') } : { t: 'li', deep: !!b.deep, text }; }); };
  // 기안문, 민원 답변 and 보도자료 have their own kinds of line. The number in front (1. 가. 1) 가) (1) (가)) says how deep a line is
  const DRAFT = '기안문·협조전', LETTER = [DRAFT, '민원 답변'], PRESS = '보도자료', own3 = form => LETTER.includes(form) || form == PRESS, KA = '[가나다라마바사아자차카타파하]', STEPS = [/^(\d{1,2}\.)\s+(?!\d{1,2}\.)(.+)/, new RegExp(`^(${KA}\\.)\\s+(.+)`), /^(\d{1,2}\))\s*(.+)/, new RegExp(`^(${KA}\\))\\s*(.+)`), /^(\(\d{1,2}\))\s*(.+)/, new RegExp(`^(\\(${KA}\\))\\s*(.+)`)];
  function dress(blocks, form) {
    let tail = false; const head = { title: '', to: '' }, out = []; for (const b of blocks) {
      if (b.t == 'table') { out.push(b); continue; } if (b.t == 'h1' && !head.title) { head.title = b.text.replace(/^제목\s*:\s*/, ''); out.push({ t: 'h1', text: head.title }); continue; } let m; const s = b.text;
      if (form == PRESS) { out.push(/^(보도 일시|보도 시점|배포 일시|담당 부서|담당자|연락처|책임자)\s*:/.test(s) ? { t: 'meta', text: s } : (m = /^부제\s*:\s*(.+)/.exec(s)) ? { t: 'sub', text: m[1].replace(/^-\s*|\s*-$/g, '') } : (m = /^※\s*(.+)/.exec(s)) ? { t: 'ps', text: m[1] } : b); continue; }
      if (form == DRAFT && !head.to && (m = /^수신(?:자)?\s*:?\s*(.+)/.exec(s))) { head.to = m[1]; continue; }
      if ((m = /^붙\s*임(?=\s|:)\s*:?\s*(.*)/.exec(s))) { tail = true; out.push({ t: 'add', sign: '붙임', text: m[1] }); continue; }
      if (tail && /^\d{1,2}\.\s/.test(s)) { out.push({ t: 'add', sign: '', text: s }); continue; }
      const at = STEPS.findIndex(r => (m = r.exec(s))); out.push(at >= 0 ? { t: 'no', at, sign: m[1], text: m[2] } : b.t == 'li' ? { t: 'no', at: b.deep ? 2 : 1, sign: '-', text: s } : { t: b.t == 'p' ? 'p' : 'h2', text: s });
    }
    return { head, body: form == DRAFT ? out.filter(b => b.t != 'h1') : out };
  }
  // what goes to the clipboard : no # or | left in it, so it can be pasted into 전자결재
  function plain(text, form) {
    if (!own3(form)) return text; const { head, body } = dress(parse(text), form), line = b => b.t == 'table' ? b.rows.map(r => r.join('\t')).join('\n') : b.t == 'no' ? '  '.repeat(b.at) + b.sign + ' ' + b.text : b.t == 'add' ? (b.sign || '    ') + '  ' + b.text : b.t == 'li' ? (b.deep ? '  ○ ' : '□ ') + b.text : b.t == 'sub' ? `- ${b.text} -` : b.t == 'ps' ? '※ ' + b.text : b.text;
    return [...(form == DRAFT ? [`수신  ${head.to}`, `제목  ${head.title}`, ''] : []), ...body.map(line)].join('\n');
  }
  // which cells of a table are sums or products : { 'row,col' : { f, v } }. AI adds up badly, so the office does it again
  function sums(rows) {
    const out = {}, head = rows[0], last = rows.length - 1, A = c => (c > 25 ? String.fromCharCode(64 + c / 26 | 0) : '') + String.fromCharCode(65 + c % 26), col = r => head.findIndex(h => r.test(h.replace(/\s|\(.*\)/g, '')));
    const n = col(/^(수량|개수|인원)$/), p = col(/^단가$/), a = col(/^(금액|합계|소계)$/);
    if (n >= 0 && p >= 0 && a >= 0) for (let r = 1; r <= last; r++) { const x = num(rows[r][n]), y = num(rows[r][p]); if (x != null && y != null && num(rows[r][a]) == x * y) out[r + ',' + a] = { f: (o, q = o) => `${A(n)}${r + q}*${A(p)}${r + q}`, v: x * y }; }
    if (last > 2 && TOTAL.test(rows[last][0]) && !rows.slice(1, last).some(r => /소계|합계|총계/.test(r[0]))) head.forEach((h, c) => {
      if (!c || num(rows[last][c]) == null || /단가|율|평균|%/.test(h)) return; const part = rows.slice(1, last).map(r => r[c]), v = part.map(num); if (part.some((t, i) => t && t != '-' && v[i] == null) || v.filter(x => x != null).length < 2) return;
      out[last + ',' + c] = { f: q => `SUM(${A(c)}${1 + q}:${A(c)}${last - 1 + q})`, v: +v.reduce((s, x) => s + (x ?? 0), 0).toFixed(6) };
    });
    return out;
  }
  function check(text) { // corrects wrong totals in what the AI wrote. Gives back [text, how many were wrong]
    let wrong = 0; const ls = text.split('\n');
    for (let i = 0; i < ls.length; i++) if (isRow(ls[i]) && isRow(ls[i + 1])) {
      let j = i; while (isRow(ls[j])) j++; const rows = ls.slice(i, j).filter(l => !isDash(l)).map(cells), k = rows.length - 1, w = rows[0].length;
      if (rows.every(r => r.length == w)) {
        const s = sums(rows); rows[0].forEach((h, c) => { const x = s[k + ',' + c]; if (x && num(rows[k][c]) != x.v) { rows[k][c] = show(x.v); wrong++; } if (MONEY.test(h)) for (const r of rows.slice(1)) if (num(r[c]) != null) r[c] = show(num(r[c])); });
        const made = rows.map(r => `| ${r.join(' | ')} |`); made.splice(1, 0, `|${' --- |'.repeat(w)}`); ls.splice(i, j - i, ...made); j = i + made.length;
      }
      i = j;
    }
    return [ls.join('\n'), wrong];
  }
  const el = (t, p = {}, ...kids) => { const e = Object.assign(document.createElement(t), p); e.append(...kids); return e; };
  function view(text, form) {
    const grid = b => el('div', { className: 'grid' }, el('table', {}, ...b.rows.map((r, i) => el('tr', {}, ...r.map(c => el(i ? 'td' : 'th', { textContent: c, className: num(c) != null ? 'n' : '' }))))));
    if (own3(form)) {
      const { head, body } = dress(parse(text), form), box = el('div', { className: 'paper ' + (form == PRESS ? 'press' : 'letter') }); if (form == DRAFT) box.append(el('div', { className: 'to' }, el('b', { textContent: '수신' }), el('span', { textContent: head.to })), el('div', { className: 'to end' }, el('b', { textContent: '제목' }), el('span', { textContent: head.title })));
      for (const b of body) { if (b.t == 'table') { box.append(grid(b)); continue; } const e = 'sign' in b ? el('div', { className: b.t }, el('i', { textContent: b.sign }), el('span', { textContent: b.text })) : el('div', { className: b.t + (b.deep ? ' deep' : ''), textContent: b.text }); if (b.at) e.style.marginLeft = b.at * .9 + 'em'; box.append(e); } return box;
    }
    const own = form == '업무보고', box = el('div', { className: 'paper' + (own ? ' own' : '') }); for (const b of own ? sort(parse(text)) : parse(text)) box.append(b.t == 'table' ? grid(b) : el('div', { className: (b.t == 'note' ? 'ps' : b.t) + (b.deep ? ' deep' : ''), textContent: b.text })); return box;
  }

  // ---- files. 엑셀 is a zip of XML
  const X = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n', esc = t => String(t).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const pack = files => window.code.zip(Object.entries(files).map(([n, t]) => [n, new TextEncoder().encode(X + t)])), OFF = 'http://schemas.openxmlformats.org/', REL = OFF + 'officeDocument/2006/relationships';
  const rels = list => `<Relationships xmlns="${OFF}package/2006/relationships">${list.map(([t, to], i) => `<Relationship Id="rId${i + 1}" Type="${REL}/${t}" Target="${to}"/>`).join('')}</Relationships>`;
  const types = list => `<Types xmlns="${OFF}package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>${list.map(([p, t]) => `<Override PartName="${p}" ContentType="application/vnd.openxmlformats-officedocument.${t}+xml"/>`).join('')}</Types>`;
  const wide = t => [...t].reduce((n, c) => n + (c > '\u1100' ? 2 : 1), 0);
  function xlsx(text) { // one sheet for each table
    const blocks = parse(text), sheets = []; let name = '', title = blocks.find(b => b.t == 'h1')?.text ?? '';
    for (const b of blocks) if (b.t == 'h2' || b.t == 'h1') name = b.text; else if (b.t == 'table') { let n = (name || '표').replace(/[\\\/?*\[\]:']/g, ' ').trim().slice(0, 26) || '표', k = n; for (let i = 2; sheets.some(s => s.n == k); i++) k = `${n} ${i}`; sheets.push({ n: k, title: name || title, rows: b.rows }); }
    if (!sheets.length) return null; const A = c => (c > 25 ? String.fromCharCode(64 + c / 26 | 0) : '') + String.fromCharCode(65 + c % 26);
    const sheet = ({ title, rows }) => {
      const calc = sums(rows), last = rows.length - 1, str = (r, v, s) => `<c r="${r}" s="${s}" t="inlineStr"><is><t xml:space="preserve">${esc(v)}</t></is></c>`;
      const body = rows.map((r, i) => `<row r="${i + 3}">${r.map((v, c) => { const at = A(c) + (i + 3), x = calc[i + ',' + c], n = num(v), sum = i == last && TOTAL.test(r[0]); return !i ? str(at, v, 2) : x ? `<c r="${at}" s="${sum ? 6 : 4}"><f>${x.f(3)}</f><v>${x.v}</v></c>` : n != null ? `<c r="${at}" s="${sum ? 6 : Number.isInteger(n) ? 4 : 7}"><v>${n}</v></c>` : str(at, v, sum ? 5 : 3); }).join('')}</row>`).join('');
      return `<worksheet xmlns="${OFF}spreadsheetml/2006/main"><sheetViews><sheetView workbookViewId="0"><pane ySplit="3" topLeftCell="A4" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>${rows[0].map((_, c) => `<col min="${c + 1}" max="${c + 1}" width="${Math.min(60, Math.max(9, ...rows.map(r => wide(r[c]))) + 3)}" customWidth="1"/>`).join('')}</cols><sheetData><row r="1" ht="24" customHeight="1">${str('A1', title, 1)}</row>${body}</sheetData></worksheet>`;
    };
    const line = '<border><left style="thin"><color rgb="FF999999"/></left><right style="thin"><color rgb="FF999999"/></right><top style="thin"><color rgb="FF999999"/></top><bottom style="thin"><color rgb="FF999999"/></bottom><diagonal/></border>', font = (z, b) => `<font>${b ? '<b/>' : ''}<sz val="${z}"/><name val="맑은 고딕"/></font>`, fill = c => `<fill><patternFill patternType="solid"><fgColor rgb="${c}"/></patternFill></fill>`, xf = (n, f, l, b, h) => `<xf numFmtId="${n}" fontId="${f}" fillId="${l}" borderId="${b}" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment vertical="center"${h ? ` horizontal="${h}"` : ''}${b && !n ? ' wrapText="1"' : ''}/></xf>`;
    return pack({
      '[Content_Types].xml': types([['/xl/workbook.xml', 'spreadsheetml.sheet.main'], ['/xl/styles.xml', 'spreadsheetml.styles'], ...sheets.map((_, i) => [`/xl/worksheets/sheet${i + 1}.xml`, 'spreadsheetml.worksheet'])]), '_rels/.rels': rels([['officeDocument', 'xl/workbook.xml']]),
      'xl/workbook.xml': `<workbook xmlns="${OFF}spreadsheetml/2006/main" xmlns:r="${REL}"><sheets>${sheets.map((s, i) => `<sheet name="${esc(s.n)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets><calcPr calcId="191029" fullCalcOnLoad="1"/></workbook>`, 'xl/_rels/workbook.xml.rels': rels([...sheets.map((_, i) => ['worksheet', `worksheets/sheet${i + 1}.xml`]), ['styles', 'styles.xml']]),
      'xl/styles.xml': `<styleSheet xmlns="${OFF}spreadsheetml/2006/main"><fonts count="3">${font(11)}${font(11, 1)}${font(14, 1)}</fonts><fills count="4"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>${fill('FFFFE3EC')}${fill('FFF5F5F5')}</fills><borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border>${line}</borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="8">${xf(0, 0, 0, 0)}${xf(0, 2, 0, 0)}${xf(0, 1, 2, 1, 'center')}${xf(0, 0, 0, 1)}${xf(3, 0, 0, 1)}${xf(0, 1, 3, 1)}${xf(3, 1, 3, 1)}${xf(4, 0, 0, 1)}</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`,
      ...Object.fromEntries(sheets.map((s, i) => [`xl/worksheets/sheet${i + 1}.xml`, sheet(s)]))
    });
  }
  // PDF is drawn line by line on A4 with a Korean font inside, so it looks the same everywhere. The tool and the font (4 MB) are loaded the first time
  const got = new Map(), font = f => { if (!got.has(f)) got.set(f, (async () => { const r = await fetch('./' + f); if (!r.ok) throw new Error(f); return f.endsWith('.woff') ? unwoff(await r.arrayBuffer()) : r.arrayBuffer(); })().catch(e => { got.delete(f); throw e; })); return got.get(f).then(b => b.slice(0)); };
  const inflate = async bytes => new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate'))).arrayBuffer());
  async function unwoff(buf) { // a .woff is a packed .ttf. The PDF tool needs it unpacked
    const v = new DataView(buf), n = v.getUint16(12), out = new Uint8Array(v.getUint32(16)), o = new DataView(out.buffer), p = Math.floor(Math.log2(n)), low = 2 ** p * 16; o.setUint32(0, v.getUint32(4)); [n, low, p, n * 16 - low].forEach((x, i) => o.setUint16(4 + i * 2, x)); let at = 12 + n * 16;
    for (let i = 0; i < n; i++) { const e = 44 + i * 20, [tag, from, small, full, sum] = [0, 4, 8, 12, 16].map(k => v.getUint32(e + k)), raw = new Uint8Array(buf, from, small), data = small < full ? await inflate(raw) : raw; [tag, sum, at, full].forEach((x, k) => o.setUint32(12 + i * 16 + k * 4, x)); out.set(data, at); at += full + 3 & ~3; }
    return out.buffer;
  }
  let kit = null; const loadPdf = fonts => Promise.all([...fonts.map(font), kit ??= new Promise((ok, no) => document.head.append(el('script', { src: './pdf.js', onload: ok, onerror: () => { kit = null; no(new Error('pdf')); } })))]);
  // 지닝's own report form is kept in 지닝's own part of the database (home/report), not in these files, because anyone with the link can read the files
  // the names and numbers come from this browser (shield.js) at the moment the file is made. What is left empty stays as it is in the form
  const filled = T => { if (!T?.rows) return T; const who = Array.isArray(window.shield?.get?.()?.people) ? window.shield.get().people : []; return { ...T, blank: T.rows, rows: T.rows.map(([a, b, c], i) => [a, String(who[i]?.name ?? '').trim() || b, String(who[i]?.tel ?? '').trim() || c]) }; };
  function named(top, T) { let from = 0; T.blank?.forEach((r, i) => [1, 2].forEach(k => { const old = `<hp:t>${esc(r[k])}</hp:t>`, at = top.indexOf(old, from); if (at < 0) return; const now = `<hp:t>${esc(T.rows[i][k])}</hp:t>`; top = top.slice(0, at) + now + top.slice(at + old.length); from = at + now.length; })); return top; }
  const mine = form => form == '업무보고' && window.store.can('home') && filled(window.store.get('home', 'report')) || null, today = () => { const d = new Date(); return `${d.getFullYear()}. ${d.getMonth() + 1}. ${d.getDate()}.(${'일월화수목금토'[d.getDay()]})`; };
  async function pdf(text, name = '', form) {
    const T = mine(form), [thin, thick] = await loadPdf(T ? ['report-text.woff', 'report-title.woff'] : ['nanum.ttf', 'nanum-bold.ttf']), { PDFDocument, rgb, fontkit } = window.pdfKit, doc = await PDFDocument.create(); doc.registerFontkit(fontkit); doc.setTitle(name); doc.setLanguage('ko-KR'); doc.setCreator('찌닝 오피스');
    const F = {}, add = async (k, bytes, more) => { const f = await doc.embedFont(bytes, { subset: true }); F[k] = { f, has: new Set(f.getCharacterSet()), w: new Map(), ...more }; }; await add('n', thin); await add(T ? 't' : 'b', thick); if (T) F.b = { ...F.t, thick: .035 }; // the title font comes in one weight only, so bold is drawn with a thin outline
    if (!T && /[\p{Script=Han}①-⓿℃㎀-㏿✓✔]/u.test(text)) await add('h', await font('hanja.ttf')); // 한자 and ①, ㎡ are in a second font, loaded only when they are used
    const W = 595.28, H = 841.89, X = T ? 56.7 : 62, WIDE = W - X * 2, TOP = T ? 56.7 : 62, END = T ? 58 : 66, ink = rgb(.1, .1, .1), gray = rgb(.45, .45, .45);
    const has = c => Object.values(F).some(f => f.has.has(c.codePointAt(0))), SAME = { '−': '-', '–': '-', '∙': '·', '∼': '~', '☐': '□', '✔': '✓' }, face = (c, k) => F[k].has.has(c.codePointAt(0)) ? F[k] : Object.values(F).find(f => f.has.has(c.codePointAt(0))) ?? F[k];
    const safe = t => [...t.normalize('NFC').replace(/\t/g, ' ').replace(/[\ufe0e\ufe0f\u200b-\u200d\u2060\ufeff]/g, '')].flatMap(c => has(c) ? c : SAME[c] ? SAME[c] : [...c.normalize('NFKC')].every(has) ? [...c.normalize('NFKC')] : /\p{Extended_Pictographic}/u.test(c) ? '' : /\s/.test(c) ? ' ' : '□').join('');
    const long = (t, k, z) => { let n = 0; for (const c of t) { const f = face(c, k); if (!f.w.has(c)) f.w.set(c, f.f.widthOfTextAtSize(c, 1000)); n += f.w.get(c); } return n * z / 1000; };
    function fold(t, k, z, room) { // lines break between words, and inside a word only when the word alone is too long
      const out = []; let line = ''; for (let word of safe(t).split(/(?<= )/)) {
        if (long((line + word).trimEnd(), k, z) <= room) { line += word; continue; } if (line.trim()) out.push(line.trimEnd()); line = '';
        for (const c of word) { if (line && long((line + c).trimEnd(), k, z) > room) { out.push(line); line = ''; } line += c; }
      }
      if (line.trim() || !out.length) out.push(line.trimEnd()); return out;
    }
    let page, y; const next = () => { page = doc.addPage([W, H]); y = H - TOP; }, need = h => { if (y - h < END) next(); }, put = (t, x, base, k, z, color = ink) => { let run = '', now = null; const out = () => { if (run) { const t = run, f = now, at = x, draw = () => page.drawText(t, { x: at, y: base, size: z, font: f.f, color }); if (f.thick) window.pdfKit.bold(page, color, z * f.thick, draw); else draw(); x += long(run, k, z); } run = ''; }; for (const c of t) { const f = face(c, k); if (f != now) { out(); now = f; } run += c; } out(); }; next();
    const lines = (list, x, k, z, step, mid) => list.forEach(t => { need(step); y -= step; put(t, mid ? (W - long(t, k, z)) / 2 : x, y + (step - z) / 2 + z * .16, k, z); });
    function table(rows) {
      const Z = T ? 12 : 9.5, ZH = T ? 13 : 9.5, STEP = T ? 16.8 : 14, PAD = 5, X0 = T ? X + 12 : X, WIDE = W - X - X0, n = rows[0].length, least = Math.min(34, WIDE / n), natural = rows[0].map((_, c) => Math.max(least, ...rows.map((r, i) => long(safe(r[c]), i ? 'n' : 'b', i ? Z : ZH) + PAD * 2 + 1))), sum = natural.reduce((a, b) => a + b, 0);
      let w = natural.map(x => x + (WIDE - sum) / n); if (sum > WIDE) { // short columns keep what they need, long ones share the rest
        const open = new Set(natural.keys()); w = [...natural]; let left = WIDE; for (let go = true; go;) { go = false; for (const c of open) if (natural[c] <= left / open.size) { open.delete(c); left -= natural[c]; go = true; } } const all = [...open].reduce((s, c) => s + Math.sqrt(Math.min(natural[c], 300)), 0); for (const c of open) w[c] = left * Math.sqrt(Math.min(natural[c], 300)) / all; }
      const made = rows.map((r, i) => r.map((t, c) => fold(t, i ? 'n' : 'b', i ? Z : ZH, w[c] - PAD * 2)));
      const draw = (r, i, from, count) => { const h = count * STEP + PAD * 2; let x = X0; r.forEach((ls, c) => {
        page.drawRectangle({ x, y: y - h, width: w[c], height: h, borderColor: T ? rgb(0, 0, 0) : rgb(.5, .5, .5), borderWidth: T ? .4 : .6, ...(i ? {} : { color: T ? rgb(.902, .933, .969) : rgb(.93, .93, .93) }) }); const part = ls.slice(from, from + count), gap = (count - part.length) * STEP / 2, k = i ? 'n' : 'b', Z1 = i ? Z : ZH; if (T && !i) page.drawLine({ start: { x, y: y - h + 1.4 }, end: { x: x + w[c], y: y - h + 1.4 }, thickness: .4 });
        part.forEach((t, q) => { const lw = long(t, k, Z1); put(t, !i ? x + (w[c] - lw) / 2 : num(rows[i][c]) != null ? x + w[c] - PAD - lw : x + PAD, y - PAD - gap - q * STEP - STEP / 2 - Z1 * .36, k, Z1); }); x += w[c]; }); y -= h; };
      const tall = r => Math.max(...r.map(l => l.length)), head = tall(made[0]) * STEP + PAD * 2; if (made[1]) need(head + Math.min(tall(made[1]), 3) * STEP + PAD * 2);
      made.forEach((r, i) => { let from = 0; const all = tall(r); while (from < all) { // a row stays whole when it can. The first row is shown again on every new page
        const fits = Math.floor((y - END - PAD * 2) / STEP), whole = Math.floor((H - TOP - END - head - PAD * 2) / STEP); if (fits < Math.min(all - from, whole)) { if (all - from <= whole || fits < 3) { next(); if (i && head < H / 3) draw(made[0], 0, 0, tall(made[0])); continue; } }
        const count = Math.min(all - from, Math.max(1, fits)); draw(r, i, from, count); from += count; } }); y -= 12;
    }
    if (T) { // the head of 지닝's own report form : the picture, the words, the box for the date and the people, then the title between two lines
      const png = await doc.embedPng(Uint8Array.from(atob(T.logo), c => c.charCodeAt(0))), blocks = sort(parse(text)), black = rgb(0, 0, 0), x0 = X + 2.8, wide = 476.3, line = (a, b, c, d, thickness = .4, color = black, dash) => page.drawLine({ start: { x: a, y: b }, end: { x: c, y: d }, thickness, color, ...(dash ? { dashArray: [1.2, 1.2] } : {}) });
      page.drawImage(png, { x: x0 + 4, y: y - 56, width: 81.1, height: 53.7 }); put(T.word, x0 + 89 + (217.6 - long(T.word, 'b', 32)) / 2, y - 41, 'b', 32);
      const bx = x0 + 315.1, bw = 161.1, rh = 14.2, c1 = bx + 63.7, c2 = c1 + 38.2, day = today(); put(day, bx + (bw - long(day, 't', 11)) / 2, y - 10.8, 't', 11);
      T.rows.forEach(([a, b, c], i) => { const at = y - rh * (i + 1) - 10.8, room = 63.7 - 6, each = [...a], gap = (room - long(a, 't', 11)) / Math.max(1, each.length - 1); let x = bx + 3; for (const ch of each) { put(ch, x, at, 't', 11); x += long(ch, 't', 11) + gap; } const fit = (t, room) => Math.min(11, 11 * room / long(t, 't', 11)), zb = fit(b, 33.2), zc = fit(c, bx + bw - 5 - c2); put(b, c2 - 5 - long(b, 't', zb), at, 't', zb); put(c, bx + bw - 3 - long(c, 't', zc), at, 't', zc); if (i) line(bx, at + 10.8, bx + bw, at + 10.8, .4, black, true); });
      page.drawRectangle({ x: bx, y: y - rh * (T.rows.length + 1), width: bw, height: rh * (T.rows.length + 1), borderColor: black, borderWidth: 1.1 }); line(bx, y - rh, bx + bw, y - rh, 1.1); line(c2, y - rh, c2, y - rh * (T.rows.length + 1), .4, black, true);
      y -= Math.max(58, rh * (T.rows.length + 1)) + 7; line(x0, y, x0 + wide, y, 2.8, rgb(.157, .608, .431)); const h1 = blocks[0]?.t == 'h1' ? blocks.shift().text : name, ls = fold(h1, 'b', 26, wide - 6); y -= 5; ls.forEach(t => { y -= 29; put(t, x0 + (wide - long(t, 'b', 26)) / 2, y + 3.5, 'b', 26); }); y -= 8; line(x0, y, x0 + wide, y, 1.1, rgb(.125, .227, .482));
      const KIND = { h2: ['□', 0, 25.5, 't', 17, 12], li: ['○', 7.5, 22.5, 'n', 15, 7], deep: ['-', 22.5, 15, 'n', 15, 5], note: ['※', 30, 19.5, 't', 13, 2] };
      for (const b of blocks) if (b.t == 'table') { y -= 6; table(b.rows); } else { const [sign, left, hang, k, z, before] = KIND[b.deep && b.t == 'li' ? 'deep' : b.t], step = z * 1.5; if (y < H - TOP) y -= before; need(b.t == 'h2' ? step * 3 : step); put(sign, X + left, y - (step + z) / 2 + z * .16 + (step - z) / 2, k, z); fold(b.text, k, z, WIDE - left - hang).forEach(t => { need(step); put(t, X + left + hang, y - (step + z) / 2 + z * .16 + (step - z) / 2, k, z); y -= step; }); }
    } else if (own3(form)) {
      const { head, body } = dress(parse(text), form), Z = 12, S = 21, hang = (sign, t, x, gap, k = 'n') => { need(S); put(safe(sign), x, y - S + 5.2, k, Z); lines(fold(t, k, Z, W - X - x - gap), x + gap, k, Z, S); };
      if (form == DRAFT) { hang('수신', head.to, X, 38); hang('(경유)', '', X, 38); hang('제목', head.title, X, 38, 'b'); y -= 6; page.drawLine({ start: { x: X, y }, end: { x: W - X, y }, thickness: 1.2, color: ink }); y -= 10; }
      let meta = false; for (const b of body) {
        if (meta && b.t != 'meta') { y -= 4; page.drawLine({ start: { x: X, y }, end: { x: W - X, y }, thickness: .8, color: gray }); y -= 14; } meta = b.t == 'meta';
        if (b.t == 'table') { y -= 4; table(b.rows); } else if (b.t == 'h1') { lines(fold(b.text, 'b', 19, WIDE), X, 'b', 19, 28, true); y -= form == PRESS ? 4 : 14; } else if (b.t == 'sub') { lines(fold(`- ${b.text} -`, 'n', 14, WIDE), X, 'n', 14, 22, true); y -= 14; } else if (b.t == 'meta') lines(fold(b.text, 'n', 10.5, WIDE), X, 'n', 10.5, 16);
        else if (b.t == 'no') { const x = X + b.at * 12; hang(b.sign, b.text, x, long(safe(b.sign), 'n', Z) + 6); y -= 2; } else if (b.t == 'add') { if (b.sign) y -= 12; hang(b.sign, b.text, X, 36); } else if (b.t == 'li') { const x = X + (b.deep ? 14 : 0); hang(b.deep ? '○' : '□', b.text, x, 17); y -= 4; } else if (b.t == 'ps') { hang('※', b.text, X + 14, 17); y -= 4; } else { lines(fold(b.text, b.t == 'h2' ? 'b' : 'n', Z, WIDE), X, b.t == 'h2' ? 'b' : 'n', Z, S); y -= 6; }
      }
    } else for (const b of parse(text)) {
      if (b.t == 'table') table(b.rows);
      else if (b.t == 'h1') { lines(fold(b.text, 'b', 18, WIDE), X, 'b', 18, 27, true); y -= 14; }
      else if (b.t == 'h2') { need(80); y -= 10; lines(fold(b.text, 'b', 13, WIDE), X, 'b', 13, 21); page.drawLine({ start: { x: X, y: y - 1 }, end: { x: W - X, y: y - 1 }, thickness: .6, color: gray }); y -= 8; }
      else if (b.t == 'li') { const at = X + (b.deep ? 16 : 0); need(18); put(b.deep ? '○' : '□', at, y - 12.8, 'n', 11); lines(fold(b.text, 'n', 11, WIDE - (at - X) - 16), at + 16, 'n', 11, 18); y -= 2; }
      else { lines(fold(b.text, 'n', 11, WIDE), X, 'n', 11, 18); y -= 5; }
    }
    const all = doc.getPages(); all.forEach((p, i) => { const t = `- ${i + 1} -`; p.drawText(t, { x: (W - long(t, 'n', 9)) / 2, y: 34, size: 9, font: F.n.f, color: gray }); });
    return new Blob([await doc.save()], { type: 'application/pdf' });
  }
  // 한글 is written by KORDOC (hwpx.js, 2 MB), which is loaded the first time it is needed
  let kordoc = null; const load = () => kordoc ??= new Promise((ok, no) => { const s = el('script', { src: './hwpx.js', onload: () => window.toHwpx ? ok(window.toHwpx) : no(new Error('hwpx')), onerror: () => { kordoc = null; no(new Error('hwpx')); } }); document.head.append(s); });
  const flat = t => t.replace(/([\\`*_~<>\[\]$])/g, '\\$1');
  async function own(T, text, name) { // fills 지닝's own form. The styles and the head come from the form as they are; the numbers below are the names of its styles
    const [header, top] = await Promise.all([T.header, T.top].map(async t => new TextDecoder().decode(await inflate(Uint8Array.from(atob(t), c => c.charCodeAt(0)))))), blocks = sort(parse(text)), title = blocks[0]?.t == 'h1' ? blocks.shift().text : name;
    const par = (p, r, t) => `<hp:p id="0" paraPrIDRef="${p}" styleIDRef="0" pageBreak="0" columnBreak="0" merged="0"><hp:run charPrIDRef="${r}">${t}</hp:run></hp:p>`, KIND = { h2: ['□', 42, 12, 850], li: ['○', 44, 15, 750], deep: ['-', 45, 15, 900], note: ['※', 46, 17, 650] }; let id = 1761650001;
    const table = rows => {
      const n = rows[0].length, W = 46357, all = rows[0].map((_, c) => Math.min(44, Math.max(6, ...rows.map(r => wide(r[c]))))), sum = all.reduce((a, b) => a + b, 0), w = all.map(x => Math.round(x / sum * W)); w[n - 1] += W - w.reduce((a, b) => a + b, 0);
      const cell = (t, r, c) => `<hp:tc name="" header="${r ? 0 : 1}" hasMargin="1" protect="0" editable="0" dirty="0" borderFillIDRef="${!r ? 9 : r == 1 ? 11 : 8}"><hp:subList id="" textDirection="HORIZONTAL" lineWrap="BREAK" vertAlign="CENTER" linkListIDRef="0" linkListNextIDRef="0" textWidth="0" textHeight="0" hasTextRef="0" hasNumRef="0">${par(!r || TOTAL.test(t) ? 31 : num(t) != null ? 39 : 33, r ? 22 : 14, `<hp:t>${esc(t)}</hp:t>`)}</hp:subList><hp:cellAddr colAddr="${c}" rowAddr="${r}"/><hp:cellSpan colSpan="1" rowSpan="1"/><hp:cellSz width="${w[c]}" height="${r ? 2616 : 2715}"/><hp:cellMargin left="510" right="510" top="425" bottom="425"/></hp:tc>`;
      return par(29, 13, `<hp:tbl id="${++id}" zOrder="${id - 1761650000}" numberingType="TABLE" textWrap="TOP_AND_BOTTOM" textFlow="BOTH_SIDES" lock="0" dropcapstyle="None" pageBreak="CELL" repeatHeader="1" rowCnt="${rows.length}" colCnt="${n}" cellSpacing="0" borderFillIDRef="8" noAdjust="0"><hp:sz width="${W}" widthRelTo="ABSOLUTE" height="${2715 + 2616 * (rows.length - 1)}" heightRelTo="ABSOLUTE" protect="0"/><hp:pos treatAsChar="1" affectLSpacing="0" flowWithText="1" allowOverlap="0" holdAnchorAndSO="0" vertRelTo="PARA" horzRelTo="COLUMN" vertAlign="TOP" horzAlign="LEFT" vertOffset="0" horzOffset="0"/><hp:outMargin left="141" right="141" top="141" bottom="141"/><hp:inMargin left="510" right="510" top="141" bottom="141"/>${rows.map((r, i) => `<hp:tr>${r.map((t, c) => cell(t, i, c)).join('')}</hp:tr>`).join('')}</hp:tbl><hp:t/>`);
    };
    const body = blocks.map(b => { if (b.t == 'table') return table(b.rows); const [sign, p, r, gap] = KIND[b.deep && b.t == 'li' ? 'deep' : b.t]; return par(p, r, `<hp:t>${sign}<hp:tab width="${gap}" leader="0" type="1"/>${esc(b.text)}</hp:t>`); }).join('');
    const enc = t => new TextEncoder().encode(t), OPF = 'http://www.idpf.org/2007/opf/', HPF = 'http://www.hancom.co.kr/schema/2011/hpf';
    return window.code.zip([['mimetype', enc('application/hwp+zip')], ['version.xml', enc(X + '<hv:HCFVersion xmlns:hv="http://www.hancom.co.kr/hwpml/2011/version" tagetApplication="WORDPROCESSOR" major="5" minor="1" micro="0" buildNumber="1" os="1" xmlVersion="1.4" application="Hancom Office Hangul" appVersion="11, 0, 0, 9136 WIN32LEWindows_10"/>')],
      ['Contents/header.xml', enc(header)], ['BinData/image1.png', Uint8Array.from(atob(T.logo), c => c.charCodeAt(0))], ['Contents/section0.xml', enc(named(top, T).replace('{{제목}}', () => esc(title)).replace('{{날짜}}', today()) + body + '</hs:sec>')],
      ['Preview/PrvText.txt', enc([title, ...blocks.map(b => b.t == 'table' ? b.rows.map(r => r.join(' ')).join('\r\n') : b.text)].join('\r\n').slice(0, 1000))],
      ['Contents/content.hpf', enc(X + `<opf:package xmlns:opf="${OPF}" xmlns:hpf="${HPF}" xmlns:hh="http://www.hancom.co.kr/hwpml/2011/head" version="" unique-identifier="" id=""><opf:metadata><opf:title>${esc(title)}</opf:title><opf:language>ko</opf:language></opf:metadata><opf:manifest><opf:item id="header" href="Contents/header.xml" media-type="application/xml"/><opf:item id="image1" href="BinData/image1.png" media-type="image/png" isEmbeded="1"/><opf:item id="section0" href="Contents/section0.xml" media-type="application/xml"/></opf:manifest><opf:spine><opf:itemref idref="header" linear="yes"/><opf:itemref idref="section0" linear="yes"/></opf:spine></opf:package>`)],
      ['META-INF/container.xml', enc(X + `<ocf:container xmlns:ocf="urn:oasis:names:tc:opendocument:xmlns:container" xmlns:hpf="${HPF}"><ocf:rootfiles><ocf:rootfile full-path="Contents/content.hpf" media-type="application/hwpml-package+xml"/><ocf:rootfile full-path="Preview/PrvText.txt" media-type="text/plain"/></ocf:rootfiles></ocf:container>`)],
      ['META-INF/manifest.xml', enc(X + '<odf:manifest xmlns:odf="urn:oasis:names:tc:opendocument:xmlns:manifest:1.0"/>')]]);
  }
  async function hwpx(text, name, form) { // claude.ai does not hand over .hwpx files, so it travels inside a .zip
    const T = mine(form); if (T) return window.code.zip([[name + '.hwpx', new Uint8Array(await (await own(T, text, name)).arrayBuffer())]]);
    if (own3(form)) {
      const make = await load(), { head, body } = dress(parse(text), form); let md = ''; const grid = b => '\n\n' + b.rows.map((r, i) => `| ${r.map(flat).join(' | ')} |` + (i ? '' : `\n|${' --- |'.repeat(r.length)}`)).join('\n');
      for (const b of body) md += b.t == 'table' ? grid(b) : b.t == 'h1' ? '\n\n# ' + flat(b.text) : b.t == 'add' ? (b.sign ? '\n\n붙임  ' : '\n') + flat(b.text) : '\n\n' + (b.t == 'no' ? (b.sign == '-' ? '\\-' : b.sign) + ' ' + flat(b.text) : b.t == 'li' ? (b.deep ? '  - ' : '- ') + flat(b.text) : b.t == 'sub' ? `– ${flat(b.text)} –` : b.t == 'ps' ? '※ ' + flat(b.text) : flat(b.text)); // the number is written as it stands, so 한글 gets the same one
      return window.code.zip([[name + '.hwpx', new Uint8Array(await make(md.trim(), { gongmun: form == PRESS ? { preset: '보도자료', totalRow: 'keep' } : { preset: '기안문', endMark: false, totalRow: 'keep', ...(form == DRAFT ? { docHead: { to: head.to, title: head.title || name } } : {}) } }))]]);
    }
    const make = await load(), md = parse(text).map(b => b.t == 'table' ? '\n' + b.rows.map((r, i) => `| ${r.map(flat).join(' | ')} |` + (i ? '' : `\n|${' --- |'.repeat(r.length)}`)).join('\n') + '\n' : b.t == 'h1' ? `# ${flat(b.text)}\n` : b.t == 'h2' ? `\n## ${flat(b.text)}\n` : b.t == 'li' ? `${b.deep ? '  ' : ''}- ${flat(b.text)}` : `\n${flat(b.text)}\n`).join('\n');
    return window.code.zip([[name + '.hwpx', new Uint8Array(await make(md, form == '업무보고' ? { gongmun: { preset: '보고서', totalRow: 'keep' } } : {}))]]);
  }
  let saver = null; (async () => { saver = await window.claude?.use?.('downloads').catch(() => null) ?? null; })();
  const WHY = { host_unavailable: '이 앱에서는 파일을 받을 수 없어요. PC에서 눌러 주세요.', rate_limited: '잠시 뒤에 다시 눌러 주세요.' };
  async function save(kind, text, order, form) { // resolves with a short message, or '' when 찌닝 said no
    const [body] = split(text), name = (parse(body).find(b => b.t == 'h1')?.text ?? order).replace(/[\\\/:*?"<>|\n.]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 40).trim() || '맡긴 일';
    try { const data = kind == '엑셀' ? xlsx(body) : kind == 'PDF' ? await pdf(body, name, form) : await hwpx(body, name, form); await saver.save({ filename: name + { 엑셀: '.xlsx', PDF: '.pdf', 한글: '.zip' }[kind], data }); return kind == '한글' ? '받았어요. 압축을 풀면 한글 파일이 있어요.' : '받았어요.'; }
    catch (e) { return e?.code == 'declined' ? '' : WHY[e?.code] ?? '파일을 만들지 못했어요. 다시 눌러 주세요.'; }
  }
  return { split, plain, own3, parse, sums, check, view, xlsx, pdf, hwpx, save, canSave: () => !!saver, hasTable: t => parse(t).some(b => b.t == 'table') };
})();
