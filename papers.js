// 서류 : turns what an AI reported into something to look at, and into a file (엑셀, PDF, 한글).
// Supports Paperlogy (9 weights) & 경기천년 서체 switching/fallback, and 3 official form templates (업무보고, 보도자료, 기안문·협조전).
window.papers = (() => {
  const clean = t => t.replace(/\*\*(.+?)\*\*/g, '$1').replace(/<br\s*\/?>/gi, ' ').trim(), cells = l => l.trim().replace(/^\||\|$/g, '').split('|').map(clean);
  const num = t => /^[-−]?\d{1,3}(,\d{3})+(\.\d+)?$|^[-−]?\d+(\.\d+)?$/.test(t) && !/^0\d/.test(t) ? +t.replace(/,/g, '').replace('−', '-') : null, show = n => n.toLocaleString('en-US', { maximumFractionDigits: 6 });
  const isRow = l => /^\|.*\|$/.test(l?.trim() ?? ''), isDash = l => /^\|[\s:|-]+\|$/.test(l?.trim() ?? '') && l.includes('-'), MONEY = /금액|단가|예산|비용|\(.*원\)/;
  const TOTAL = /^(합\s*계|총\s*계|총\s*합|계)$/;

  // ---- Font preference (Paperlogy default, 경기천년 fallback/switch)
  const FONT_KEY = 'office-doc-font', TPL_PREFIX = 'office-tpl-';
  const FONTS = { paperlogy: 'Paperlogy (기본)', gyeonggi: '경기천년 서체 (원본)' };
  const TPL_KEY = { 업무보고: 'report', 보도자료: 'press', '기안문·협조전': 'draft' };
  const TPL_DEFAULT_URL = { 업무보고: './templates/report-standard.hwpx', 보도자료: './templates/press-standard.hwpx' };
  const fontEars = [];
  const getFont = () => { try { const v = localStorage.getItem(FONT_KEY); return v && FONTS[v] ? v : 'paperlogy'; } catch { return 'paperlogy'; } };
  const setFont = key => { if (!FONTS[key]) return; try { localStorage.setItem(FONT_KEY, key); } catch { /* ignore */ } fontEars.forEach(f => f(key)); };
  const onFont = fn => { fontEars.push(fn); return () => { const i = fontEars.indexOf(fn); if (i >= 0) fontEars.splice(i, 1); }; };

  const SAMPLES = {
    업무보고: `# 2027년 상반기 주요 업무 추진 계획\n\n## 현황\n- 부서 주요 과제 3건의 상반기 추진 일정과 세부 실행계획을 점검함\n  - 기존 절차를 간소화하고 도민 체감 성과를 높이는 방향으로 개편 추진\n  - 관련 예산 및 인력 배분 현황을 사전 점검함\n* 기준일 : 2027년 1월 기준 (세부 수치는 집행 과정에서 일부 조정 가능)\n\n## 주요 내용\n- 핵심 과제별 추진 일정 및 담당 체계 정비\n  - 1분기 기본계획 수립 및 관계 부서 협의 완료\n  - 2분기 현장 점검 및 중간 성과 공유회 개최\n※ 관련 법령 및 내부 지침 준수 여부를 사전 확인함\n\n≪ 참고사항 : 추진 시 유의사항 ≫\n∙ 관계 기관 의견 수렴 결과를 반영하여 세부 일정 확정\n  - 현장 수요를 우선 반영하되 예산 범위 내에서 탄력 운영\n  * 세부 실행지침은 별도 통보 예정\n\n| 연번 | 구 분 | 세 부 내 용 | 비 고 |\n| --- | --- | --- | --- |\n| 1 | 계획 수립 | 세부 추진계획 확정 및 부서 공유 | 1월 |\n| 2 | 현장 운영 | 시범 운영 및 만족도 조사 | 2~4월 |\n| 3 | 성과 점검 | 추진 실적 분석 및 개선안 도출 | 6월 |\n\n## 결론/향후계획 등\n- 부서 간 협업 체계를 바탕으로 상반기 내 핵심 과제를 차질 없이 완료할 예정임\n  - 월 1회 추진 상황 점검 회의 정례화\n※ 추진 과정에서 주요 변동사항 발생 시 즉시 보고 예정`,
    보도자료: `보도 일시 : 배포 즉시\n담당 부서 : 담당 부서명 (팀명)\n담당자 : 담당자명 (031-0000-0000)\n\n# 도민과 함께하는 2027년 스마트 행정 서비스 본격 추진\n부제 : 현장 중심 맞춤형 지원으로 생활 속 행정 편의 크게 높인다\n\n○ 핵심 요약 : 2027년 1월부터 도민 생활과 밀접한 주요 행정 절차를 간소화하고 맞춤형 안내 서비스를 확대 운영한다.\n  - 온라인·현장 연계 창구를 정비해 민원 처리 기간을 단축하고 안내 정확도를 높였다.\n\n## 추진 배경\n- 현장 민원 수요가 꾸준히 늘어남에 따라 알기 쉽고 빠른 행정 지원 체계 마련이 필요했다.\n  - 기존 분산 안내 방식을 통합해 누구나 한눈에 절차를 확인할 수 있도록 개선했다.\n\n## 주요 내용\n- 생활 밀착형 안내 서비스 개편\n  - 자주 묻는 절차와 제출 서류를 알기 쉽게 정리해 제공한다.\n  - 고령층과 디지털 취약계층을 위한 현장 상담 지원도 병행한다.\n\n※ 첨부 : 사업 안내 리플릿 1부(별도 제공)\n문의처 : 담당 부서명 (031-0000-0000)`,
    '기안문·협조전': `1. 관련근거 : 2027년 주요 업무계획 수립 안내(2027. 1. 4.)\n2. 주요내용\n  가. 부서별 상반기 중점 추진 과제 일정 확정\n  나. 관계 부서 협업 사항 및 현장 점검 계획 공유\n3. 협조요청\n  가. 제출기한 : 2027. 1. 15.(금) 18:00까지\n  나. 제출방법 : 온나라 내부메일 또는 업무관리시스템 제출\n  다. 협조사항 : 부서별 담당자 지정 및 세부 일정 회신\n\n붙임  1. 상반기 추진계획(안) 1부.\n2. 부서별 작성 서식 1부.  끝.`
  };

  function split(text) { // "확인할 점" is for 찌닝 : it is shown, but never goes into a file
    const all = text.replace(/^```\w*\s*$/gm, '').trim().split('\n'), i = all.findLastIndex(l => /^\W*(확인할 점\s*:|\(글이 길어서)/.test(l)); return i > 0 ? [all.slice(0, i).join('\n').trim(), all.slice(i).join('\n').trim()] : [all.join('\n'), ''];
  }
  function parse(text) {
    const out = [], ls = text.split('\n');
    for (let i = 0; i < ls.length; i++) {
      const l = ls[i], s = l.trim(); let m;
      if (isRow(s) && isRow(ls[i + 1])) { const rows = []; for (; isRow(ls[i]); i++) if (!isDash(ls[i])) rows.push(cells(ls[i])); i--; const w = rows[0].length; out.push({ t: 'table', rows: rows.map(r => Array.from({ length: w }, (_, k) => r[k] ?? '')) }); }
      else if ((m = /^≪\s*(.+?)\s*≫$/.exec(s))) out.push({ t: 'refhead', text: clean(m[1]) });
      else if ((m = /^(#{1,4})\s+(.+)/.exec(s))) out.push({ t: m[1].length == 1 ? 'h1' : 'h2', text: clean(m[2]) });
      else if ((m = /^(\s*)∙\s+(.+)/.exec(l))) out.push({ t: 'rli', deep: m[1].length > 1, text: clean(m[2]) });
      else if ((m = /^(\s*)[-*•]\s+(.+)/.exec(l))) out.push({ t: 'li', deep: m[1].length > 1, text: clean(m[2]), star: s.startsWith('* ') });
      else if (s && !/^-{3,}$/.test(s)) out.push({ t: 'p', text: clean(s) });
    }
    return out;
  }

  // 업무보고 has □ (대제목 17pt Medium), ○ (중항목 15pt Regular), - (세부 15pt Regular), * / ※ (주석/참고 13pt Light), and ≪ 참고사항 박스 ≫ (∙ 13pt, - 13pt, */※ 11pt)
  const NOTE = /^(※|\*(?!\*))\s*/;
  function sort(blocks) {
    let first = true, ref = null;
    const out = [];
    const flushRef = () => { if (ref) { out.push(ref); ref = null; } };
    for (const b of blocks) {
      if (b.t == 'table') { flushRef(); out.push(b); continue; }
      if (b.t == 'refhead') { flushRef(); ref = { t: 'refbox', title: b.text, items: [] }; continue; }
      if (ref) {
        if (b.t == 'h1' || b.t == 'h2' || /^□\s+/.test(b.text)) { flushRef(); }
        else {
          const isStar = b.star || /^\*(?!\*)\s+/.test(b.text), isNote = isStar || /^※\s*/.test(b.text);
          const txt = b.text.replace(/^[∙•\-–※*]\s+/, '');
          if (isNote) ref.items.push({ t: 'rnote', sign: isStar ? '*' : '※', text: txt });
          else if (b.t == 'rli' || (!b.deep && b.t == 'p')) ref.items.push({ t: 'rli', text: txt });
          else ref.items.push({ t: 'rdeep', text: txt });
          continue;
        }
      }
      if (b.t == 'h1' && first) { first = false; out.push(b); continue; }
      const raw = b.text, isStar = b.star || /^\*(?!\*)\s+/.test(raw);
      const isSquare = /^□\s+/.test(raw), isCircle = /^[○ㅇ◦]\s+/.test(raw), isDashLine = /^[-–]\s+/.test(raw);
      const text = raw.replace(/^[□○ㅇ◦∙•\-–]\s+/, '');
      if (b.t == 'h1' || b.t == 'h2' || isSquare) out.push({ t: 'h2', text: text.replace(/^□\s*/, '') });
      else if (isStar || NOTE.test(raw)) out.push({ t: 'note', sign: isStar ? '*' : '※', text: raw.replace(NOTE, '') });
      else if (isCircle) out.push({ t: 'li', deep: false, text });
      else if (isDashLine) out.push({ t: 'li', deep: true, text });
      else out.push({ t: 'li', deep: !!b.deep, text });
    }
    flushRef();
    return out;
  }

  // 기안문·협조전 (온나라 본문 전용), 민원 답변, 보도자료
  const DRAFT = '기안문·협조전', LETTER = [DRAFT, '민원 답변'], PRESS = '보도자료', own3 = form => LETTER.includes(form) || form == PRESS;
  const KA = '[가나다라마바사아자차카타파하]', STEPS = [/^(\d{1,2}\.)\s+(?!\d{1,2}\.)(.+)/, new RegExp(`^(${KA}\\.)\\s+(.+)`), /^(\d{1,2}\))\s*(.+)/, new RegExp(`^(${KA}\\))\\s*(.+)`), /^(\(\d{1,2}\))\s*(.+)/, new RegExp(`^(\\(${KA}\\))\\s*(.+)`)];
  function dress(blocks, form) {
    let tail = false; const head = { title: '', to: '', meta: [], lead: [] }, out = [];
    for (const b of blocks) {
      if (b.t == 'table') { out.push(b); continue; }
      if (b.t == 'h1' && !head.title) { head.title = b.text.replace(/^제목\s*:\s*/, ''); if (form != DRAFT) out.push({ t: 'h1', text: head.title }); continue; }
      let m; const s = b.text;
      if (form == PRESS) {
        if (/^(보도 일시|보도일시|보도 시점|배포 일시|담당 부서|담당부서|담당자|연락처|책임자|문의처|문의|첨부)\s*:/.test(s)) { head.meta.push(s); out.push({ t: 'meta', text: s }); continue; }
        if ((m = /^부제\s*:\s*(.+)/.exec(s))) { out.push({ t: 'sub', text: m[1].replace(/^-\s*|\s*-$/g, '') }); continue; }
        if ((m = /^(?:○\s*)?(?:핵심\s*요약|리드문?)\s*:\s*(.+)/.exec(s)) || (!out.some(x => x.t == 'h2' || x.t == 'p') && /^○\s+/.test(s))) {
          const t = m ? m[1] : s.replace(/^○\s+/, ''); head.lead.push({ deep: false, text: t }); out.push({ t: 'lead', deep: false, text: t }); continue;
        }
        if (out.at(-1)?.t == 'lead' && b.t == 'li' && b.deep) { head.lead.push({ deep: true, text: s }); out.push({ t: 'lead', deep: true, text: s }); continue; }
        if ((m = /^(?:※|\*)\s*(.+)/.exec(s))) { out.push({ t: 'ps', text: m[1] }); continue; }
        if (b.t == 'h2' || /^□\s+/.test(s)) { out.push({ t: 'h2', text: s.replace(/^□\s+/, '') }); continue; }
        out.push(b); continue;
      }
      if (form == DRAFT) {
        // 결재선·문서번호·시행일자·공개구분은 온나라 자동 입력이므로 제외, 수신/제목 메타도 본문 외 영역으로 분리
        if (/^(결재선|문서번호|시행일자|시행|접수|공개구분|기안자|결재)\s*:/.test(s)) continue;
        if (!head.to && (m = /^수신(?:자)?\s*:?\s*(.+)/.exec(s))) { head.to = m[1]; continue; }
      }
      if ((m = /^붙\s*임(?=\s|:)\s*:?\s*(.*)/.exec(s))) { tail = true; out.push({ t: 'add', sign: '붙임', text: m[1] }); continue; }
      if (tail && /^\d{1,2}\.\s/.test(s)) { out.push({ t: 'add', sign: '', text: s }); continue; }
      const at = STEPS.findIndex(r => (m = r.exec(s)));
      out.push(at >= 0 ? { t: 'no', at, sign: m[1], text: m[2] } : b.t == 'li' ? { t: 'no', at: b.deep ? 2 : 1, sign: '-', text: s } : { t: b.t == 'p' ? 'p' : 'h2', text: s });
    }
    return { head, body: out };
  }

  // what goes to the clipboard : no # or | left in it, so it can be pasted straight into 온나라 전자결재
  function plain(text, form) {
    if (form == '업무보고') {
      const lines = [];
      for (const b of sort(parse(text))) {
        if (b.t == 'table') lines.push(b.rows.map(r => r.join('\t')).join('\n'));
        else if (b.t == 'h1') lines.push(b.text, '');
        else if (b.t == 'h2') lines.push(`□ ${b.text}`);
        else if (b.t == 'li') lines.push(b.deep ? `   - ${b.text}` : ` ○ ${b.text}`);
        else if (b.t == 'note') lines.push(`   ${b.sign || '※'} ${b.text}`);
        else if (b.t == 'refbox') {
          lines.push(`≪ ${b.title} ≫`);
          for (const it of b.items) lines.push(it.t == 'rli' ? `∙ ${it.text}` : it.t == 'rdeep' ? ` - ${it.text}` : `   ${it.sign} ${it.text}`);
        }
      }
      return lines.join('\n').trim();
    }
    if (!own3(form)) return text;
    const { body } = dress(parse(text), form);
    const line = b => b.t == 'table' ? b.rows.map(r => r.join('\t')).join('\n')
      : b.t == 'no' ? '  '.repeat(b.at) + b.sign + ' ' + b.text
      : b.t == 'add' ? (b.sign || '    ') + '  ' + b.text
      : b.t == 'lead' ? (b.deep ? '  - ' : '○ ') + b.text
      : b.t == 'h2' ? (form == PRESS ? '□ ' + b.text : b.text)
      : b.t == 'li' ? (b.deep ? '  - ' : '○ ') + b.text
      : b.t == 'sub' ? `- ${b.text} -`
      : b.t == 'ps' ? '※ ' + b.text : b.text;
    // 기안문·협조전: 온나라 본문 바로 붙여넣기용 (결재선·문서번호·수신 헤더 제외)
    return body.map(line).join('\n').trim();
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
  function check(text) {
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
  const today = () => { const d = new Date(); return `${d.getFullYear()}. ${d.getMonth() + 1}. ${d.getDate()}.(${'일월화수목금토'[d.getDay()]})`; };

  function view(text, form) {
    const fontCls = 'font-' + getFont();
    const grid = b => el('div', { className: 'grid' }, el('table', {}, ...b.rows.map((r, i) => el('tr', {}, ...r.map(c => el(i ? 'td' : 'th', { textContent: c, className: num(c) != null ? 'n' : '' }))))));
    if (own3(form)) {
      const { body } = dress(parse(text), form), box = el('div', { className: `paper ${fontCls} ${form == PRESS ? 'press' : 'letter'}` });
      if (form == PRESS) box.append(el('div', { className: 'dochead' }, el('span', { className: 'dochead-word', textContent: '보 도 자 료' }), el('span', { className: 'dochead-date', textContent: today() })));
      let leadBox = null;
      const flushLead = () => { if (leadBox) { box.append(leadBox); leadBox = null; } };
      for (const b of body) {
        if (b.t == 'lead') {
          if (!leadBox) leadBox = el('div', { className: 'lead' });
          leadBox.append(el('div', { className: b.deep ? 'l-sub' : 'l-item', textContent: b.text }));
          continue;
        }
        flushLead();
        if (b.t == 'table') { box.append(grid(b)); continue; }
        if (form == PRESS && b.t == 'h2') { box.append(el('div', { className: 'h2', textContent: '□ ' + b.text })); continue; }
        if (form == PRESS && b.t == 'li') { box.append(el('div', { className: b.deep ? 'li deep' : 'li', textContent: b.text })); continue; }
        const e = 'sign' in b ? el('div', { className: b.t }, el('i', { textContent: b.sign }), el('span', { textContent: b.text })) : el('div', { className: b.t + (b.deep ? ' deep' : ''), textContent: b.text });
        if (b.at) e.style.marginLeft = b.at * .9 + 'em';
        box.append(e);
      }
      flushLead();
      return box;
    }
    const own = form == '업무보고', box = el('div', { className: `paper ${fontCls}` + (own ? ' own' : '') });
    if (own) box.append(el('div', { className: 'dochead' }, el('span', { className: 'dochead-word', textContent: '업 무 보 고' }), el('span', { className: 'dochead-date', textContent: today() })));
    for (const b of own ? sort(parse(text)) : parse(text)) {
      if (b.t == 'table') { box.append(grid(b)); continue; }
      if (b.t == 'refbox') {
        box.append(el('div', { className: 'refbox' },
          el('div', { className: 'ref-title', textContent: `≪ ${b.title} ≫` }),
          ...b.items.map(it => el('div', { className: it.t == 'rli' ? 'r-li' : it.t == 'rdeep' ? 'r-deep' : 'r-note', textContent: it.t == 'rnote' ? `${it.sign} ${it.text}` : it.text }))));
        continue;
      }
      const cls = b.t == 'note' ? (b.sign == '*' ? 'ps star' : 'ps') : b.t + (b.deep ? ' deep' : '');
      box.append(el('div', { className: cls, textContent: b.text }));
    }
    return box;
  }

  // ---- Minimal ZIP reader (for .hwpx templates: stored=0 and deflate-raw=8)
  const inflateRaw = async bytes => new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer());
  async function unzip(buf) {
    const u8 = new Uint8Array(buf), dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
    let eocd = -1;
    for (let i = u8.length - 22; i >= Math.max(0, u8.length - 65558); i--) {
      if (dv.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
    }
    if (eocd < 0) throw new Error('invalid_zip');
    const count = dv.getUint16(eocd + 10, true); let off = dv.getUint32(eocd + 16, true);
    const out = new Map(), dec = new TextDecoder();
    for (let i = 0; i < count; i++) {
      if (dv.getUint32(off, true) !== 0x02014b50) break;
      const method = dv.getUint16(off + 10, true), cSize = dv.getUint32(off + 20, true);
      const nLen = dv.getUint16(off + 28, true), eLen = dv.getUint16(off + 30, true), cmLen = dv.getUint16(off + 32, true);
      const lOff = dv.getUint32(off + 42, true), name = dec.decode(u8.subarray(off + 46, off + 46 + nLen));
      off += 46 + nLen + eLen + cmLen;
      const lNLen = dv.getUint16(lOff + 26, true), lELen = dv.getUint16(lOff + 28, true);
      const dataOff = lOff + 30 + lNLen + lELen, raw = u8.subarray(dataOff, dataOff + cSize);
      out.set(name, method === 0 ? raw.slice() : method === 8 ? await inflateRaw(raw) : raw.slice());
    }
    return out;
  }
  const u8ToB64 = u8 => { let s = ''; for (let i = 0; i < u8.length; i += 8192) s += String.fromCharCode(...u8.subarray(i, i + 8192)); return btoa(s); };
  const b64ToU8 = b64 => Uint8Array.from(atob(b64), c => c.charCodeAt(0));

  // ---- Template storage & loader (3 forms: 업무보고, 보도자료, 기안문·협조전)
  const tplCache = new Map();
  function customTemplate(form) {
    const k = TPL_KEY[form]; if (!k) return null;
    try { const raw = localStorage.getItem(TPL_PREFIX + k); return raw ? JSON.parse(raw) : null; } catch { return null; }
  }
  function templateInfo(form) {
    const c = customTemplate(form);
    if (c?.name) return { kind: 'custom', label: `사용자 서식 : ${c.name}` };
    if (form == '업무보고') return { kind: 'default', label: '표준 서식 (업무보고 대표상징물)' };
    if (form == '보도자료') return { kind: 'default', label: '표준 서식 (보도자료)' };
    return { kind: 'body', label: '온나라 본문 전용 (결재선·문서번호 제외)' };
  }
  async function parseHwpxTemplate(buf, form, filename = '') {
    const files = await unzip(buf), dec = new TextDecoder();
    const header = dec.decode(files.get('Contents/header.xml') || new Uint8Array());
    const section = dec.decode(files.get('Contents/section0.xml') || new Uint8Array());
    if (!header || !section) throw new Error('not_hwpx');
    const imgEntry = [...files.entries()].find(([k]) => /^BinData\/image1\./i.test(k));
    const logoPath = imgEntry ? imgEntry[0] : '', logo = imgEntry ? u8ToB64(imgEntry[1]) : '';
    let top = section;
    if (form == '업무보고') {
      const idx = section.indexOf('□ ');
      const cut = idx > 0 ? section.lastIndexOf('<hp:p ', idx) : section.lastIndexOf('</hs:sec>');
      top = cut > 0 ? section.slice(0, cut) : section.replace(/<\/hs:sec>\s*$/, '');
    } else if (form == '보도자료') {
      const idx = section.indexOf('예시)');
      const cut = idx > 0 ? section.lastIndexOf('<hp:p ', idx) : section.indexOf('</hp:p>') + 7;
      top = cut > 0 ? section.slice(0, cut) : section.replace(/<\/hs:sec>\s*$/, '');
    } else {
      const cut = section.lastIndexOf('</hs:sec>');
      top = cut > 0 ? section.slice(0, cut) : section;
    }
    return { form, name: filename, header, top, logo, logoPath, contentHpf: dec.decode(files.get('Contents/content.hpf') || new Uint8Array()) };
  }
  async function loadTemplate(form) {
    const custom = customTemplate(form);
    if (custom?.header && custom?.top) return custom;
    const url = TPL_DEFAULT_URL[form]; if (!url) return null;
    if (!tplCache.has(url)) {
      tplCache.set(url, fetch(url).then(r => { if (!r.ok) throw new Error(url); return r.arrayBuffer(); }).then(buf => parseHwpxTemplate(buf, form, url.split('/').pop())).catch(() => { tplCache.delete(url); return null; }));
    }
    return tplCache.get(url);
  }
  async function uploadTemplate(form, file) {
    const k = TPL_KEY[form]; if (!k || !file) throw new Error('bad_form');
    const buf = await file.arrayBuffer();
    const parsed = await parseHwpxTemplate(buf, form, file.name);
    localStorage.setItem(TPL_PREFIX + k, JSON.stringify(parsed));
    return parsed;
  }
  function clearTemplate(form) {
    const k = TPL_KEY[form]; if (!k) return;
    try { localStorage.removeItem(TPL_PREFIX + k); } catch { /* ignore */ }
  }

  // ---- files. 엑셀 is a zip of XML
  const X = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n', esc = t => String(t).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const pack = files => window.code.zip(Object.entries(files).map(([n, t]) => [n, new TextEncoder().encode(X + t)])), OFF = 'http://schemas.openxmlformats.org/', REL = OFF + 'officeDocument/2006/relationships';
  const rels = list => `<Relationships xmlns="${OFF}package/2006/relationships">${list.map(([t, to], i) => `<Relationship Id="rId${i + 1}" Type="${REL}/${t}" Target="${to}"/>`).join('')}</Relationships>`;
  const types = list => `<Types xmlns="${OFF}package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>${list.map(([p, t]) => `<Override PartName="${p}" ContentType="application/vnd.openxmlformats-officedocument.${t}+xml"/>`).join('')}</Types>`;
  const wide = t => [...t].reduce((n, c) => n + (c > '\u1100' ? 2 : 1), 0);
  function xlsx(text) {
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

  // ---- PDF generation (supports Paperlogy weights + 경기천년 fallback with graceful font fallback)
  const got = new Map(), font = f => { if (!got.has(f)) got.set(f, (async () => { const r = await fetch('./' + f); if (!r.ok) throw new Error(f); return f.endsWith('.woff') ? unwoff(await r.arrayBuffer()) : r.arrayBuffer(); })().catch(e => { got.delete(f); throw e; })); return got.get(f).then(b => b.slice(0)); };
  const fontAny = async candidates => { for (const f of candidates) { try { return await font(f); } catch { /* fallback to next */ } } throw new Error('font_missing'); };
  const inflate = async bytes => new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate'))).arrayBuffer());
  async function unwoff(buf) {
    const v = new DataView(buf), n = v.getUint16(12), out = new Uint8Array(v.getUint32(16)), o = new DataView(out.buffer), p = Math.floor(Math.log2(n)), low = 2 ** p * 16; o.setUint32(0, v.getUint32(4)); [n, low, p, n * 16 - low].forEach((x, i) => o.setUint16(4 + i * 2, x)); let at = 12 + n * 16;
    for (let i = 0; i < n; i++) { const e = 44 + i * 20, [tag, from, small, full, sum] = [0, 4, 8, 12, 16].map(k => v.getUint32(e + k)), raw = new Uint8Array(buf, from, small), data = small < full ? await inflate(raw) : raw; [tag, sum, at, full].forEach((x, k) => o.setUint32(12 + i * 16 + k * 4, x)); out.set(data, at); at += full + 3 & ~3; }
    return out.buffer;
  }
  let kit = null;
  const loadPdfKit = () => kit ??= new Promise((ok, no) => document.head.append(el('script', { src: './pdf.js', onload: ok, onerror: () => { kit = null; no(new Error('pdf')); } })));
  const filled = T => { if (!T?.rows) return T; const who = Array.isArray(window.shield?.get?.()?.people) ? window.shield.get().people : []; return { ...T, blank: T.rows, rows: T.rows.map(([a, b, c], i) => [a, String(who[i]?.name ?? '').trim() || b, String(who[i]?.tel ?? '').trim() || c]) }; };
  function named(top, T) { let from = 0; T.blank?.forEach((r, i) => [1, 2].forEach(k => { const old = `<hp:t>${esc(r[k])}</hp:t>`, at = top.indexOf(old, from); if (at < 0) return; const now = `<hp:t>${esc(T.rows[i][k])}</hp:t>`; top = top.slice(0, at) + now + top.slice(at + old.length); from = at + now.length; })); return top; }
  const legacyMine = form => form == '업무보고' && window.store?.can?.('home') && filled(window.store.get('home', 'report')) || null;

  async function pdf(text, name = '', form) {
    const mode = getFont(), legacy = legacyMine(form), tpl = (form == '업무보고' || form == PRESS) ? await loadTemplate(form) : null;
    await loadPdfKit();
    const wantPaper = mode == 'paperlogy';
    const [regB, medB, boldB, lightB] = await Promise.all([
      fontAny(wantPaper ? ['fonts/Paperlogy-4Regular.ttf', 'report-text.woff', 'nanum.ttf'] : ['report-text.woff', 'fonts/Paperlogy-4Regular.ttf', 'nanum.ttf']),
      fontAny(wantPaper ? ['fonts/Paperlogy-5Medium.ttf', 'report-title.woff', 'nanum-bold.ttf'] : ['report-title.woff', 'fonts/Paperlogy-5Medium.ttf', 'nanum-bold.ttf']),
      fontAny(wantPaper ? ['fonts/Paperlogy-7Bold.ttf', 'report-title.woff', 'nanum-bold.ttf'] : ['report-title.woff', 'fonts/Paperlogy-7Bold.ttf', 'nanum-bold.ttf']),
      fontAny(wantPaper ? ['fonts/Paperlogy-3Light.ttf', 'report-title.woff', 'nanum.ttf'] : ['report-title.woff', 'fonts/Paperlogy-3Light.ttf', 'nanum.ttf'])
    ]);
    const { PDFDocument, rgb, fontkit } = window.pdfKit, doc = await PDFDocument.create();
    doc.registerFontkit(fontkit); doc.setTitle(name); doc.setLanguage('ko-KR'); doc.setCreator('찌닝 오피스');
    const F = {}, add = async (k, bytes, more) => { const f = await doc.embedFont(bytes, { subset: true }); F[k] = { f, has: new Set(f.getCharacterSet()), w: new Map(), ...more }; };
    await add('n', regB); await add('t', medB); await add('b', boldB, !wantPaper ? { thick: .035 } : {}); await add('l', lightB);
    if (/[\p{Script=Han}①-⓿℃㎀-㏿✓✔≪≫∙]/u.test(text)) { try { await add('h', await font('hanja.ttf')); } catch { /* optional fallback */ } }
    const isReport = form == '업무보고', W = 595.28, H = 841.89, X = isReport ? 56.7 : 58, WIDE = W - X * 2, TOP = isReport ? 54 : 58, END = 56, ink = rgb(.1, .1, .1), gray = rgb(.45, .45, .45);
    const has = c => Object.values(F).some(f => f.has.has(c.codePointAt(0))), SAME = { '−': '-', '–': '-', '∙': '·', '∼': '~', '☐': '□', '✔': '✓', '≪': '<<', '≫': '>>' }, face = (c, k) => F[k].has.has(c.codePointAt(0)) ? F[k] : Object.values(F).find(f => f.has.has(c.codePointAt(0))) ?? F[k];
    const safe = t => [...t.normalize('NFC').replace(/\t/g, ' ').replace(/[\ufe0e\ufe0f\u200b-\u200d\u2060\ufeff]/g, '')].flatMap(c => has(c) ? c : SAME[c] ? [...SAME[c]] : [...c.normalize('NFKC')].every(has) ? [...c.normalize('NFKC')] : /\p{Extended_Pictographic}/u.test(c) ? '' : /\s/.test(c) ? ' ' : '□').join('');
    const long = (t, k, z) => { let n = 0; for (const c of t) { const f = face(c, k); if (!f.w.has(c)) f.w.set(c, f.f.widthOfTextAtSize(c, 1000)); n += f.w.get(c); } return n * z / 1000; };
    function fold(t, k, z, room) {
      const out = []; let line = ''; for (let word of safe(t).split(/(?<= )/)) {
        if (long((line + word).trimEnd(), k, z) <= room) { line += word; continue; } if (line.trim()) out.push(line.trimEnd()); line = '';
        for (const c of word) { if (line && long((line + c).trimEnd(), k, z) > room) { out.push(line); line = ''; } line += c; }
      }
      if (line.trim() || !out.length) out.push(line.trimEnd()); return out;
    }
    let page, y; const next = () => { page = doc.addPage([W, H]); y = H - TOP; }, need = h => { if (y - h < END) next(); }, put = (t, x, base, k, z, color = ink) => { let run = '', now = null; const out = () => { if (run) { const t = run, f = now, at = x, draw = () => page.drawText(t, { x: at, y: base, size: z, font: f.f, color }); if (f.thick) window.pdfKit.bold(page, color, z * f.thick, draw); else draw(); x += long(run, k, z); } run = ''; }; for (const c of t) { const f = face(c, k); if (f != now) { out(); now = f; } run += c; } out(); }; next();
    const lines = (list, x, k, z, step, mid) => list.forEach(t => { need(step); y -= step; put(t, mid ? (W - long(t, k, z)) / 2 : x, y + (step - z) / 2 + z * .16, k, z); });
    function table(rows) {
      const Z = isReport ? 11.5 : 9.5, ZH = isReport ? 12.5 : 9.5, STEP = isReport ? 16 : 14, PAD = 5, X0 = isReport ? X + 6 : X, TWIDE = W - X - X0, n = rows[0].length, least = Math.min(34, TWIDE / n), natural = rows[0].map((_, c) => Math.max(least, ...rows.map((r, i) => long(safe(r[c]), i ? 'n' : 'b', i ? Z : ZH) + PAD * 2 + 1))), sum = natural.reduce((a, b) => a + b, 0);
      let w = natural.map(x => x + (TWIDE - sum) / n); if (sum > TWIDE) {
        const open = new Set(natural.keys()); w = [...natural]; let left = TWIDE; for (let go = true; go;) { go = false; for (const c of open) if (natural[c] <= left / open.size) { open.delete(c); left -= natural[c]; go = true; } } const all = [...open].reduce((s, c) => s + Math.sqrt(Math.min(natural[c], 300)), 0); for (const c of open) w[c] = left * Math.sqrt(Math.min(natural[c], 300)) / all; }
      const made = rows.map((r, i) => r.map((t, c) => fold(t, i ? 'n' : 'b', i ? Z : ZH, w[c] - PAD * 2)));
      const draw = (r, i, from, count) => { const h = count * STEP + PAD * 2; let x = X0; r.forEach((ls, c) => {
        page.drawRectangle({ x, y: y - h, width: w[c], height: h, borderColor: isReport ? rgb(0, 0, 0) : rgb(.5, .5, .5), borderWidth: isReport ? .45 : .6, ...(i ? {} : { color: isReport ? rgb(.902, .933, .969) : rgb(.93, .93, .93) }) }); const part = ls.slice(from, from + count), gap = (count - part.length) * STEP / 2, k = i ? 'n' : 'b', Z1 = i ? Z : ZH; if (isReport && !i) page.drawLine({ start: { x, y: y - h + 1.4 }, end: { x: x + w[c], y: y - h + 1.4 }, thickness: .4 });
        part.forEach((t, q) => { const lw = long(t, k, Z1); put(t, !i ? x + (w[c] - lw) / 2 : num(rows[i][c]) != null ? x + w[c] - PAD - lw : x + PAD, y - PAD - gap - q * STEP - STEP / 2 - Z1 * .36, k, Z1); }); x += w[c]; }); y -= h; };
      const tall = r => Math.max(...r.map(l => l.length)), head = tall(made[0]) * STEP + PAD * 2; if (made[1]) need(head + Math.min(tall(made[1]), 3) * STEP + PAD * 2);
      made.forEach((r, i) => { let from = 0; const all = tall(r); while (from < all) {
        const fits = Math.floor((y - END - PAD * 2) / STEP), whole = Math.floor((H - TOP - END - head - PAD * 2) / STEP); if (fits < Math.min(all - from, whole)) { if (all - from <= whole || fits < 3) { next(); if (i && head < H / 3) draw(made[0], 0, 0, tall(made[0])); continue; } }
        const count = Math.min(all - from, Math.max(1, fits)); draw(r, i, from, count); from += count; } }); y -= 10;
    }
    if (isReport) {
      const blocks = sort(parse(text)), black = rgb(0, 0, 0), x0 = X, wide = WIDE, line = (a, b, c, d, thickness = .5, color = black, dash) => page.drawLine({ start: { x: a, y: b }, end: { x: c, y: d }, thickness, color, ...(dash ? { dashArray: [1.5, 1.5] } : {}) });
      const logoB64 = legacy?.logo || tpl?.logo || '';
      if (logoB64) { try { const png = await doc.embedPng(b64ToU8(logoB64)); page.drawImage(png, { x: x0 + 2, y: y - 54, width: 80, height: 52 }); } catch { /* skip broken logo */ } }
      const word = legacy?.word || '업 무 보 고';
      put(word, x0 + (logoB64 ? 92 : 0) + (220 - long(word, 'b', 28)) / 2, y - 38, 'b', 28);
      // Date box (실국장·부서장·담당팀장은 온나라 자동 입력이므로 빈칸/선택 유지)
      const bx = x0 + wide - 154, bw = 154, day = today();
      if (legacy?.rows?.length) {
        const rh = 14, c2 = bx + 100; put(day, bx + (bw - long(day, 't', 10.5)) / 2, y - 10.5, 't', 10.5);
        legacy.rows.forEach(([a, b, c], i) => { const at = y - rh * (i + 1) - 10.5; put(a, bx + 4, at, 't', 10); put(b, c2 - 4 - long(b, 't', 10), at, 't', 10); put(c, bx + bw - 4 - long(c, 't', 10), at, 't', 10); if (i) line(bx, at + 10.5, bx + bw, at + 10.5, .4, black, true); });
        page.drawRectangle({ x: bx, y: y - rh * (legacy.rows.length + 1), width: bw, height: rh * (legacy.rows.length + 1), borderColor: black, borderWidth: 1 }); line(bx, y - rh, bx + bw, y - rh, 1);
      } else {
        page.drawRectangle({ x: bx, y: y - 24, width: bw, height: 22, borderColor: black, borderWidth: 1 });
        put(day, bx + (bw - long(day, 't', 11)) / 2, y - 17, 't', 11);
      }
      y -= 62; line(x0, y, x0 + wide, y, 2.8, rgb(.157, .608, .431));
      const h1 = blocks[0]?.t == 'h1' ? blocks.shift().text : name, ls = fold(h1, 'b', 22, wide - 6);
      y -= 6; ls.forEach(t => { y -= 27; put(t, x0 + (wide - long(t, 'b', 22)) / 2, y + 4, 'b', 22); });
      y -= 8; line(x0, y, x0 + wide, y, 1.1, rgb(.125, .227, .482));
      const KIND = { h2: ['□', 0, 22, 't', 17, 11], li: ['○', 8, 20, 'n', 15, 6], deep: ['-', 22, 14, 'n', 15, 4], note: ['※', 30, 18, 'l', 13, 2] };
      for (const b of blocks) {
        if (b.t == 'table') { y -= 6; table(b.rows); continue; }
        if (b.t == 'refbox') {
          const inner = [];
          for (const it of b.items) {
            const z = it.t == 'rnote' ? 11 : 13, k = it.t == 'rnote' ? 'l' : 'n', pre = it.t == 'rli' ? '∙ ' : it.t == 'rdeep' ? '  - ' : `    ${it.sign} `;
            fold(pre + it.text, k, z, wide - 24).forEach(ln => inner.push([ln, k, z, z * 1.45]));
          }
          const bh = 22 + inner.reduce((s, x) => s + x[3], 0) + 12;
          need(bh + 8); y -= 8; const topY = y;
          page.drawRectangle({ x: x0, y: topY - bh, width: wide, height: bh, borderColor: gray, borderWidth: .8, borderDashArray: [2, 2], color: rgb(.985, .988, .995) });
          const rt = `≪ ${b.title} ≫`; put(rt, x0 + (wide - long(rt, 'l', 13)) / 2, topY - 17, 'l', 13);
          let ry = topY - 26;
          for (const [ln, k, z, step] of inner) { ry -= step; put(ln, x0 + 12, ry + 3, k, z); }
          y = topY - bh - 8; continue;
        }
        const key = b.deep && b.t == 'li' ? 'deep' : b.t;
        const [defSign, left, hang, k, z, before] = KIND[key], sign = b.t == 'note' && b.sign ? b.sign : defSign, step = z * 1.48;
        if (y < H - TOP) y -= before; need(b.t == 'h2' ? step * 3 : step);
        put(sign, X + left, y - (step + z) / 2 + z * .16 + (step - z) / 2, k, z);
        fold(b.text, k, z, WIDE - left - hang).forEach(t => { need(step); put(t, X + left + hang, y - (step + z) / 2 + z * .16 + (step - z) / 2, k, z); y -= step; });
      }
    } else if (own3(form)) {
      const { body } = dress(parse(text), form), Z = 12, S = 20, hang = (sign, t, x, gap, k = 'n', z = Z) => { need(S); put(safe(sign), x, y - S + 5, k, z); lines(fold(t, k, z, W - X - x - gap), x + gap, k, z, S); };
      if (form == PRESS) {
        if (tpl?.logo) { try { const png = await doc.embedPng(b64ToU8(tpl.logo)); page.drawImage(png, { x: W - X - 72, y: y - 34, width: 68, height: 34 }); } catch { /* skip */ } }
        put('보 도 자 료', X + (WIDE - long('보 도 자 료', 'b', 24)) / 2, y - 24, 'b', 24);
        y -= 40; page.drawLine({ start: { x: X, y }, end: { x: W - X, y }, thickness: 1.4, color: ink }); y -= 10;
      }
      let inLead = false;
      for (const b of body) {
        if (inLead && b.t != 'lead') { inLead = false; y -= 2; page.drawLine({ start: { x: X, y }, end: { x: W - X, y }, thickness: 2, color: rgb(.157, .608, .431) }); y -= 12; }
        if (b.t == 'lead') {
          if (!inLead) { inLead = true; y -= 4; page.drawLine({ start: { x: X, y }, end: { x: W - X, y }, thickness: 2, color: rgb(.157, .608, .431) }); y -= 6; }
          hang(b.deep ? '-' : '○', b.text, X + (b.deep ? 14 : 2), 16, 'l', 12.5); continue;
        }
        if (b.t == 'table') { y -= 4; table(b.rows); }
        else if (b.t == 'h1') { lines(fold(b.text, 'b', 19, WIDE), X, 'b', 19, 27, true); y -= 6; }
        else if (b.t == 'sub') { lines(fold(`- ${b.text} -`, 'l', 13.5, WIDE), X, 'l', 13.5, 21, true); y -= 10; }
        else if (b.t == 'meta') { lines(fold(b.text, 'n', 10.5, WIDE), X, 'n', 10.5, 16); }
        else if (b.t == 'no') { const x = X + b.at * 12; hang(b.sign, b.text, x, long(safe(b.sign), 'n', Z) + 6); y -= 2; }
        else if (b.t == 'add') { if (b.sign) y -= 10; hang(b.sign, b.text, X, 34); }
        else if (b.t == 'h2') { y -= 6; hang(form == PRESS ? '□' : '', b.text, X, form == PRESS ? 18 : 0, 't', 14); y -= 2; }
        else if (b.t == 'li') { const x = X + (b.deep ? 14 : 0); hang(b.deep ? '-' : '○', b.text, x, 16); y -= 3; }
        else if (b.t == 'ps') { hang('※', b.text, X + 12, 16, 'l', 11.5); y -= 4; }
        else { lines(fold(b.text, 'n', Z, WIDE), X, 'n', Z, S); y -= 6; }
      }
      if (inLead) { y -= 2; page.drawLine({ start: { x: X, y }, end: { x: W - X, y }, thickness: 2, color: rgb(.157, .608, .431) }); }
    } else for (const b of parse(text)) {
      if (b.t == 'table') table(b.rows);
      else if (b.t == 'h1') { lines(fold(b.text, 'b', 18, WIDE), X, 'b', 18, 27, true); y -= 12; }
      else if (b.t == 'h2') { need(72); y -= 8; lines(fold(b.text, 't', 13.5, WIDE), X, 't', 13.5, 21); page.drawLine({ start: { x: X, y: y - 1 }, end: { x: W - X, y: y - 1 }, thickness: .6, color: gray }); y -= 8; }
      else if (b.t == 'li') { const at = X + (b.deep ? 16 : 0); need(18); put(b.deep ? '-' : '○', at, y - 12.8, 'n', 11.5); lines(fold(b.text, 'n', 11.5, WIDE - (at - X) - 16), at + 16, 'n', 11.5, 18); y -= 2; }
      else { lines(fold(b.text, 'n', 11.5, WIDE), X, 'n', 11.5, 18); y -= 5; }
    }
    const all = doc.getPages(); all.forEach((p, i) => { const t = `- ${i + 1} -`; p.drawText(t, { x: (W - long(t, 'n', 9)) / 2, y: 34, size: 9, font: F.n.f, color: gray }); });
    return new Blob([await doc.save()], { type: 'application/pdf' });
  }

  // ---- 한글 (.hwpx) : uses official report/press templates with Paperlogy or 경기천년 font mapping, and hwpx.js (untouched) for general/draft
  let kordoc = null; const load = () => kordoc ??= new Promise((ok, no) => { const s = el('script', { src: './hwpx.js', onload: () => window.toHwpx ? ok(window.toHwpx) : no(new Error('hwpx')), onerror: () => { kordoc = null; no(new Error('hwpx')); } }); document.head.append(s); });
  const flat = t => t.replace(/([\\`*_~<>\[\]$])/g, '\\$1');
  function applyHwpxFont(headerXml) {
    if (getFont() != 'paperlogy') return headerXml;
    return headerXml
      .replace(/경기천년제목VOTF Bold|경기천년제목V Bold|경기천년제목 Bold/g, '페이퍼로지 7 Bold')
      .replace(/경기천년제목 Medium/g, '페이퍼로지 5 Medium')
      .replace(/경기천년제목 Light/g, '페이퍼로지 3 Light')
      .replace(/경기천년바탕 Regular/g, '페이퍼로지 4 Regular');
  }
  const makeHwpxTable = (rows, startId) => {
    let id = startId;
    const n = rows[0].length, W = 46357, all = rows[0].map((_, c) => Math.min(44, Math.max(6, ...rows.map(r => wide(r[c]))))), sum = all.reduce((a, b) => a + b, 0), w = all.map(x => Math.round(x / sum * W)); w[n - 1] += W - w.reduce((a, b) => a + b, 0);
    const par = (p, r, t) => `<hp:p id="0" paraPrIDRef="${p}" styleIDRef="0" pageBreak="0" columnBreak="0" merged="0"><hp:run charPrIDRef="${r}">${t}</hp:run></hp:p>`;
    const cell = (t, r, c) => `<hp:tc name="" header="${r ? 0 : 1}" hasMargin="1" protect="0" editable="0" dirty="0" borderFillIDRef="${!r ? 9 : r == 1 ? 11 : 8}"><hp:subList id="" textDirection="HORIZONTAL" lineWrap="BREAK" vertAlign="CENTER" linkListIDRef="0" linkListNextIDRef="0" textWidth="0" textHeight="0" hasTextRef="0" hasNumRef="0">${par(!r || TOTAL.test(t) ? 31 : num(t) != null ? 39 : 33, r ? 22 : 14, `<hp:t>${esc(t)}</hp:t>`)}</hp:subList><hp:cellAddr colAddr="${c}" rowAddr="${r}"/><hp:cellSpan colSpan="1" rowSpan="1"/><hp:cellSz width="${w[c]}" height="${r ? 2616 : 2715}"/><hp:cellMargin left="510" right="510" top="425" bottom="425"/></hp:tc>`;
    return [par(29, 13, `<hp:tbl id="${++id}" zOrder="${id - 1761650000}" numberingType="TABLE" textWrap="TOP_AND_BOTTOM" textFlow="BOTH_SIDES" lock="0" dropcapstyle="None" pageBreak="CELL" repeatHeader="1" rowCnt="${rows.length}" colCnt="${n}" cellSpacing="0" borderFillIDRef="8" noAdjust="0"><hp:sz width="${W}" widthRelTo="ABSOLUTE" height="${2715 + 2616 * (rows.length - 1)}" heightRelTo="ABSOLUTE" protect="0"/><hp:pos treatAsChar="1" affectLSpacing="0" flowWithText="1" allowOverlap="0" holdAnchorAndSO="0" vertRelTo="PARA" horzRelTo="COLUMN" vertAlign="TOP" horzAlign="LEFT" vertOffset="0" horzOffset="0"/><hp:outMargin left="141" right="141" top="141" bottom="141"/><hp:inMargin left="510" right="510" top="141" bottom="141"/>${rows.map((r, i) => `<hp:tr>${r.map((t, c) => cell(t, i, c)).join('')}</hp:tr>`).join('')}</hp:tbl><hp:t/>`), id];
  };

  async function buildFromReportTpl(T, text, name) {
    const blocks = sort(parse(text)), title = blocks[0]?.t == 'h1' ? blocks.shift().text : name;
    const par = (p, r, t) => `<hp:p id="0" paraPrIDRef="${p}" styleIDRef="0" pageBreak="0" columnBreak="0" merged="0"><hp:run charPrIDRef="${r}">${t}</hp:run></hp:p>`;
    // Style IDs matching 261027_업무보고_표준서식_변경(미래가있다_경기가잇다).hwpx
    const KIND = { h2: ['□', 28, 12], li: [' ○', 32, 15], deep: ['   -', 26, 15], note: ['     ※', 27, 17] };
    let id = 1761650001;
    const body = blocks.map(b => {
      if (b.t == 'table') { const [xml, nid] = makeHwpxTable(b.rows, id); id = nid; return xml; }
      if (b.t == 'refbox') {
        const inner = [par(34, 14, `<hp:t>≪ ${esc(b.title)} ≫</hp:t>`), ...b.items.map(it => it.t == 'rli' ? par(28, 19, `<hp:t>∙ ${esc(it.text)}</hp:t>`) : it.t == 'rdeep' ? par(40, 19, `<hp:t> - ${esc(it.text)}</hp:t>`) : par(41, 9, `<hp:t>   ${esc(it.sign)} ${esc(it.text)}</hp:t>`))].join('');
        return par(38, 23, `<hp:tbl id="${++id}" zOrder="${id - 1761650000}" numberingType="TABLE" textWrap="TOP_AND_BOTTOM" textFlow="BOTH_SIDES" lock="0" dropcapstyle="None" pageBreak="CELL" repeatHeader="0" rowCnt="1" colCnt="1" cellSpacing="0" borderFillIDRef="8" noAdjust="0"><hp:sz width="46357" widthRelTo="ABSOLUTE" height="4200" heightRelTo="ABSOLUTE" protect="0"/><hp:pos treatAsChar="1" affectLSpacing="0" flowWithText="1" allowOverlap="0" holdAnchorAndSO="0" vertRelTo="PARA" horzRelTo="COLUMN" vertAlign="TOP" horzAlign="LEFT" vertOffset="0" horzOffset="0"/><hp:outMargin left="141" right="141" top="141" bottom="141"/><hp:inMargin left="510" right="510" top="280" bottom="280"/><hp:tr><hp:tc name="" header="0" hasMargin="1" protect="0" editable="0" dirty="0" borderFillIDRef="8"><hp:subList id="" textDirection="HORIZONTAL" lineWrap="BREAK" vertAlign="CENTER" linkListIDRef="0" linkListNextIDRef="0" textWidth="0" textHeight="0" hasTextRef="0" hasNumRef="0">${inner}</hp:subList><hp:cellAddr colAddr="0" rowAddr="0"/><hp:cellSpan colSpan="1" rowSpan="1"/><hp:cellSz width="46357" height="4200"/><hp:cellMargin left="510" right="510" top="280" bottom="280"/></hp:tc></hp:tr></hp:tbl><hp:t/>`);
      }
      const key = b.deep && b.t == 'li' ? 'deep' : b.t, [defPre, p, r] = KIND[key], pre = b.t == 'note' && b.sign == '*' ? '     *' : defPre;
      return par(p, r, `<hp:t>${pre} ${esc(b.text)}</hp:t>`);
    }).join('');
    // Replace title & date, and clear placeholder OOO / -0000 cleanly (온나라 기안 시 자동 입력)
    let top = T.top
      .replace(/2026\.\s*10\.\s*0\.\(0\)|\{\{날짜\}\}/g, today())
      .replace(/제\s+목|\{\{제목\}\}/g, () => esc(title))
      .replace(/<hp:t>OOO<\/hp:t>/g, '<hp:t></hp:t>')
      .replace(/<hp:t>(?:8008-0000|-0000)<\/hp:t>/g, '<hp:t></hp:t>');
    const enc = t => new TextEncoder().encode(t), OPF = 'http://www.idpf.org/2007/opf/', HPF = 'http://www.hancom.co.kr/schema/2011/hpf';
    const imgPath = T.logoPath || 'BinData/image1.png', mediaType = /\.png$/i.test(imgPath) ? 'image/png' : 'image/jpeg';
    const files = [
      ['mimetype', enc('application/hwp+zip')],
      ['version.xml', enc(X + '<hv:HCFVersion xmlns:hv="http://www.hancom.co.kr/hwpml/2011/version" tagetApplication="WORDPROCESSOR" major="5" minor="1" micro="0" buildNumber="1" os="1" xmlVersion="1.4" application="Hancom Office Hangul" appVersion="11, 0, 0, 9136 WIN32LEWindows_10"/>')],
      ['Contents/header.xml', enc(applyHwpxFont(T.header))],
      ...(T.logo ? [[imgPath, b64ToU8(T.logo)]] : []),
      ['Contents/section0.xml', enc(top + body + '</hs:sec>')],
      ['Preview/PrvText.txt', enc(plain(text, '업무보고').slice(0, 1000))],
      ['Contents/content.hpf', enc(X + `<opf:package xmlns:opf="${OPF}" xmlns:hpf="${HPF}" xmlns:hh="http://www.hancom.co.kr/hwpml/2011/head" version="" unique-identifier="" id=""><opf:metadata><opf:title>${esc(title)}</opf:title><opf:language>ko</opf:language></opf:metadata><opf:manifest><opf:item id="header" href="Contents/header.xml" media-type="application/xml"/>${T.logo ? `<opf:item id="image1" href="${imgPath}" media-type="${mediaType}" isEmbeded="1"/>` : ''}<opf:item id="section0" href="Contents/section0.xml" media-type="application/xml"/></opf:manifest><opf:spine><opf:itemref idref="header" linear="yes"/><opf:itemref idref="section0" linear="yes"/></opf:spine></opf:package>`)],
      ['META-INF/container.xml', enc(X + `<ocf:container xmlns:ocf="urn:oasis:names:tc:opendocument:xmlns:container" xmlns:hpf="${HPF}"><ocf:rootfiles><ocf:rootfile full-path="Contents/content.hpf" media-type="application/hwpml-package+xml"/><ocf:rootfile full-path="Preview/PrvText.txt" media-type="text/plain"/></ocf:rootfiles></ocf:container>`)],
      ['META-INF/manifest.xml', enc(X + '<odf:manifest xmlns:odf="urn:oasis:names:tc:opendocument:xmlns:manifest:1.0"/>')]
    ];
    return window.code.zip(files);
  }

  async function buildFromPressTpl(T, text, name) {
    const { head, body } = dress(parse(text), PRESS), title = head.title || name;
    const metaMap = Object.fromEntries(head.meta.map(m => { const i = m.indexOf(':'); return i > 0 ? [m.slice(0, i).replace(/\s+/g, ''), m.slice(i + 1).trim()] : ['', m]; }));
    const leadMain = head.lead.filter(x => !x.deep).map(x => x.text)[0] || '';
    const leadSub = head.lead.filter(x => x.deep).map(x => x.text)[0] || '';
    let top = T.top
      .replace(/2026\.3\.13\.\(금\)\s*배포\s*즉시/, esc(metaMap['보도일시'] || metaMap['배포일시'] || `${today()} 배포 즉시`))
      .replace(/제목\s*\(경기천년제목V Bold 23pt\)/, () => esc(title))
      .replace(/○\s*\(경기천년제목 Light 14pt\)\s*/, () => esc(leadMain ? `○ ${leadMain}` : '○ '))
      .replace(/<hp:t>\s*-\s*<\/hp:t>/, () => `<hp:t>${esc(leadSub ? ` - ${leadSub}` : ' - ')}</hp:t>`);
    if (metaMap['담당부서']) top = top.replace(/부 서 명/, () => esc(metaMap['담당부서'])).replace(/\(팀 명\)/, '');
    const par = (p, r, t) => `<hp:p id="0" paraPrIDRef="${p}" styleIDRef="0" pageBreak="0" columnBreak="0" merged="0"><hp:run charPrIDRef="${r}">${t}</hp:run></hp:p>`;
    const bodyXml = body.filter(b => b.t != 'h1' && b.t != 'lead' && b.t != 'meta').map(b => {
      if (b.t == 'table') return par(2, 6, `<hp:t>${esc(b.rows.map(r => r.join(' | ')).join(' / '))}</hp:t>`);
      if (b.t == 'sub') return par(17, 14, `<hp:t>- ${esc(b.text)} -</hp:t>`);
      if (b.t == 'h2') return par(17, 13, `<hp:t>□ ${esc(b.text)}</hp:t>`);
      if (b.t == 'li') return par(17, b.deep ? 6 : 14, `<hp:t>${b.deep ? '  - ' : ' ○ '}${esc(b.text)}</hp:t>`);
      if (b.t == 'ps') return par(2, 14, `<hp:t>※ ${esc(b.text)}</hp:t>`);
      return par(2, 6, `<hp:t>${esc(b.text)}</hp:t>`);
    }).join('');
    const enc = t => new TextEncoder().encode(t), OPF = 'http://www.idpf.org/2007/opf/', HPF = 'http://www.hancom.co.kr/schema/2011/hpf';
    const imgPath = T.logoPath || 'BinData/image1.PNG', mediaType = /\.png$/i.test(imgPath) ? 'image/png' : 'image/jpeg';
    return window.code.zip([
      ['mimetype', enc('application/hwp+zip')],
      ['version.xml', enc(X + '<hv:HCFVersion xmlns:hv="http://www.hancom.co.kr/hwpml/2011/version" tagetApplication="WORDPROCESSOR" major="5" minor="1" micro="0" buildNumber="1" os="1" xmlVersion="1.4" application="Hancom Office Hangul" appVersion="11, 0, 0, 9136 WIN32LEWindows_10"/>')],
      ['Contents/header.xml', enc(applyHwpxFont(T.header))],
      ...(T.logo ? [[imgPath, b64ToU8(T.logo)]] : []),
      ['Contents/section0.xml', enc(top + bodyXml + '</hs:sec>')],
      ['Preview/PrvText.txt', enc(plain(text, PRESS).slice(0, 1000))],
      ['Contents/content.hpf', enc(X + `<opf:package xmlns:opf="${OPF}" xmlns:hpf="${HPF}" xmlns:hh="http://www.hancom.co.kr/hwpml/2011/head" version="" unique-identifier="" id=""><opf:metadata><opf:title>${esc(title)}</opf:title><opf:language>ko</opf:language></opf:metadata><opf:manifest><opf:item id="header" href="Contents/header.xml" media-type="application/xml"/>${T.logo ? `<opf:item id="image1" href="${imgPath}" media-type="${mediaType}" isEmbeded="1"/>` : ''}<opf:item id="section0" href="Contents/section0.xml" media-type="application/xml"/></opf:manifest><opf:spine><opf:itemref idref="header" linear="yes"/><opf:itemref idref="section0" linear="yes"/></opf:spine></opf:package>`)],
      ['META-INF/container.xml', enc(X + `<ocf:container xmlns:ocf="urn:oasis:names:tc:opendocument:xmlns:container" xmlns:hpf="${HPF}"><ocf:rootfiles><ocf:rootfile full-path="Contents/content.hpf" media-type="application/hwpml-package+xml"/><ocf:rootfile full-path="Preview/PrvText.txt" media-type="text/plain"/></ocf:rootfiles></ocf:container>`)],
      ['META-INF/manifest.xml', enc(X + '<odf:manifest xmlns:odf="urn:oasis:names:tc:opendocument:xmlns:manifest:1.0"/>')]
    ]);
  }

  async function ownLegacy(T, text, name) {
    const [header, top] = await Promise.all([T.header, T.top].map(async t => new TextDecoder().decode(await inflate(b64ToU8(t))))), blocks = sort(parse(text)), title = blocks[0]?.t == 'h1' ? blocks.shift().text : name;
    const par = (p, r, t) => `<hp:p id="0" paraPrIDRef="${p}" styleIDRef="0" pageBreak="0" columnBreak="0" merged="0"><hp:run charPrIDRef="${r}">${t}</hp:run></hp:p>`, KIND = { h2: ['□', 42, 12, 850], li: ['○', 44, 15, 750], deep: ['-', 45, 15, 900], note: ['※', 46, 17, 650] }; let id = 1761650001;
    const body = blocks.map(b => { if (b.t == 'table') { const [xml, nid] = makeHwpxTable(b.rows, id); id = nid; return xml; } if (b.t == 'refbox') return b.items.map(it => par(46, 17, `<hp:t>∙ ${esc(it.text)}</hp:t>`)).join(''); const [sign, p, r, gap] = KIND[b.deep && b.t == 'li' ? 'deep' : b.t]; return par(p, r, `<hp:t>${sign}<hp:tab width="${gap}" leader="0" type="1"/>${esc(b.text)}</hp:t>`); }).join('');
    const enc = t => new TextEncoder().encode(t), OPF = 'http://www.idpf.org/2007/opf/', HPF = 'http://www.hancom.co.kr/schema/2011/hpf';
    return window.code.zip([['mimetype', enc('application/hwp+zip')], ['version.xml', enc(X + '<hv:HCFVersion xmlns:hv="http://www.hancom.co.kr/hwpml/2011/version" tagetApplication="WORDPROCESSOR" major="5" minor="1" micro="0" buildNumber="1" os="1" xmlVersion="1.4" application="Hancom Office Hangul" appVersion="11, 0, 0, 9136 WIN32LEWindows_10"/>')],
      ['Contents/header.xml', enc(applyHwpxFont(header))], ['BinData/image1.png', b64ToU8(T.logo)], ['Contents/section0.xml', enc(named(top, T).replace('{{제목}}', () => esc(title)).replace('{{날짜}}', today()) + body + '</hs:sec>')],
      ['Preview/PrvText.txt', enc(plain(text, '업무보고').slice(0, 1000))],
      ['Contents/content.hpf', enc(X + `<opf:package xmlns:opf="${OPF}" xmlns:hpf="${HPF}" xmlns:hh="http://www.hancom.co.kr/hwpml/2011/head" version="" unique-identifier="" id=""><opf:metadata><opf:title>${esc(title)}</opf:title><opf:language>ko</opf:language></opf:metadata><opf:manifest><opf:item id="header" href="Contents/header.xml" media-type="application/xml"/><opf:item id="image1" href="BinData/image1.png" media-type="image/png" isEmbeded="1"/><opf:item id="section0" href="Contents/section0.xml" media-type="application/xml"/></opf:manifest><opf:spine><opf:itemref idref="header" linear="yes"/><opf:itemref idref="section0" linear="yes"/></opf:spine></opf:package>`)],
      ['META-INF/container.xml', enc(X + `<ocf:container xmlns:ocf="urn:oasis:names:tc:opendocument:xmlns:container" xmlns:hpf="${HPF}"><ocf:rootfiles><ocf:rootfile full-path="Contents/content.hpf" media-type="application/hwpml-package+xml"/><ocf:rootfile full-path="Preview/PrvText.txt" media-type="text/plain"/></ocf:rootfiles></ocf:container>`)],
      ['META-INF/manifest.xml', enc(X + '<odf:manifest xmlns:odf="urn:oasis:names:tc:opendocument:xmlns:manifest:1.0"/>')]]);
  }

  async function hwpxRaw(text, name, form) {
    if (form == '업무보고') {
      const custom = customTemplate(form);
      if (custom?.header && custom?.top) return buildFromReportTpl(custom, text, name);
      const leg = legacyMine(form);
      if (leg) return ownLegacy(leg, text, name);
      const std = await loadTemplate(form);
      if (std) return buildFromReportTpl(std, text, name);
    }
    if (form == PRESS) {
      const std = await loadTemplate(form);
      if (std) return buildFromPressTpl(std, text, name);
    }
    if (form == DRAFT) {
      const custom = customTemplate(form);
      if (custom?.header && custom?.top) {
        const bodyLines = plain(text, DRAFT).split('\n').map(l => `<hp:p id="0" paraPrIDRef="0" styleIDRef="0" pageBreak="0" columnBreak="0" merged="0"><hp:run charPrIDRef="0"><hp:t>${esc(l)}</hp:t></hp:run></hp:p>`).join('');
        const enc = t => new TextEncoder().encode(t), OPF = 'http://www.idpf.org/2007/opf/', HPF = 'http://www.hancom.co.kr/schema/2011/hpf';
        return window.code.zip([['mimetype', enc('application/hwp+zip')], ['version.xml', enc(X + '<hv:HCFVersion xmlns:hv="http://www.hancom.co.kr/hwpml/2011/version" tagetApplication="WORDPROCESSOR" major="5" minor="1" micro="0" buildNumber="1" os="1" xmlVersion="1.4" application="Hancom Office Hangul" appVersion="11, 0, 0, 9136 WIN32LEWindows_10"/>')], ['Contents/header.xml', enc(applyHwpxFont(custom.header))], ['Contents/section0.xml', enc(custom.top + bodyLines + '</hs:sec>')], ['Preview/PrvText.txt', enc(plain(text, DRAFT).slice(0, 1000))], ['Contents/content.hpf', enc(X + `<opf:package xmlns:opf="${OPF}" xmlns:hpf="${HPF}" xmlns:hh="http://www.hancom.co.kr/hwpml/2011/head" version="" unique-identifier="" id=""><opf:metadata><opf:title>${esc(name)}</opf:title><opf:language>ko</opf:language></opf:metadata><opf:manifest><opf:item id="header" href="Contents/header.xml" media-type="application/xml"/><opf:item id="section0" href="Contents/section0.xml" media-type="application/xml"/></opf:manifest><opf:spine><opf:itemref idref="header" linear="yes"/><opf:itemref idref="section0" linear="yes"/></opf:spine></opf:package>`)], ['META-INF/container.xml', enc(X + `<ocf:container xmlns:ocf="urn:oasis:names:tc:opendocument:xmlns:container" xmlns:hpf="${HPF}"><ocf:rootfiles><ocf:rootfile full-path="Contents/content.hpf" media-type="application/hwpml-package+xml"/><ocf:rootfile full-path="Preview/PrvText.txt" media-type="text/plain"/></ocf:rootfiles></ocf:container>`)], ['META-INF/manifest.xml', enc(X + '<odf:manifest xmlns:odf="urn:oasis:names:tc:opendocument:xmlns:manifest:1.0"/>')]]);
      }
    }
    const make = await load();
    if (own3(form)) {
      const { body } = dress(parse(text), form); let md = ''; const grid = b => '\n\n' + b.rows.map((r, i) => `| ${r.map(flat).join(' | ')} |` + (i ? '' : `\n|${' --- |'.repeat(r.length)}`)).join('\n');
      for (const b of body) md += b.t == 'table' ? grid(b) : b.t == 'h1' ? '\n\n# ' + flat(b.text) : b.t == 'add' ? (b.sign ? '\n\n붙임  ' : '\n') + flat(b.text) : '\n\n' + (b.t == 'no' ? (b.sign == '-' ? '\\-' : b.sign) + ' ' + flat(b.text) : b.t == 'li' ? (b.deep ? '  - ' : '- ') + flat(b.text) : b.t == 'sub' ? `– ${flat(b.text)} –` : b.t == 'ps' ? '※ ' + flat(b.text) : flat(b.text));
      return new Blob([await make(md.trim(), { gongmun: form == PRESS ? { preset: '보도자료', totalRow: 'keep' } : { preset: '기안문', endMark: false, totalRow: 'keep' } })], { type: 'application/hwp+zip' });
    }
    const md = parse(text).map(b => b.t == 'table' ? '\n' + b.rows.map((r, i) => `| ${r.map(flat).join(' | ')} |` + (i ? '' : `\n|${' --- |'.repeat(r.length)}`)).join('\n') + '\n' : b.t == 'h1' ? `# ${flat(b.text)}\n` : b.t == 'h2' ? `\n## ${flat(b.text)}\n` : b.t == 'li' ? `${b.deep ? '  ' : ''}- ${flat(b.text)}` : `\n${flat(b.text)}\n`).join('\n');
    return new Blob([await make(md, form == '업무보고' ? { gongmun: { preset: '보고서', totalRow: 'keep' } } : {})], { type: 'application/hwp+zip' });
  }
  async function hwpx(text, name, form) {
    const raw = await hwpxRaw(text, name, form);
    if (saver) return window.code.zip([[name + '.hwpx', new Uint8Array(await raw.arrayBuffer())]]);
    return raw;
  }

  let saver = null; (async () => { saver = await window.claude?.use?.('downloads').catch(() => null) ?? null; })();
  const WHY = { host_unavailable: '이 앱에서는 파일을 받을 수 없어요. PC에서 눌러 주세요.', rate_limited: '잠시 뒤에 다시 눌러 주세요.' };
  function browserSave(filename, blob) {
    const url = URL.createObjectURL(blob), a = document.createElement('a');
    a.href = url; a.download = filename; document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  }
  async function save(kind, text, order, form) {
    const [body] = split(text), name = (parse(body).find(b => b.t == 'h1')?.text ?? order).replace(/[\\\/:*?"<>|\n.]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 40).trim() || '맡긴 일';
    try {
      const data = kind == '엑셀' ? xlsx(body) : kind == 'PDF' ? await pdf(body, name, form) : await hwpx(body, name, form);
      if (!data) return '저장할 표가 없어요.';
      const ext = kind == '엑셀' ? '.xlsx' : kind == 'PDF' ? '.pdf' : saver ? '.zip' : '.hwpx';
      if (saver) {
        await saver.save({ filename: name + ext, data });
        return kind == '한글' ? '받았어요. 압축을 풀면 한글 파일이 있어요.' : '받았어요.';
      }
      browserSave(name + ext, data);
      return `${name + ext} 파일을 받았어요.`;
    }
    catch (e) { return e?.code == 'declined' ? '' : WHY[e?.code] ?? '파일을 만들지 못했어요. 다시 눌러 주세요.'; }
  }
  return {
    FONTS, SAMPLES, TPL_FORMS: ['업무보고', '보도자료', '기안문·협조전'],
    getFont, setFont, onFont, hasTemplate: form => !!TPL_KEY[form], templateInfo, uploadTemplate, clearTemplate, loadTemplate,
    split, plain, own3, parse, sort, dress, sums, check, view, xlsx, pdf, hwpx, save,
    canSave: () => true, hasTable: t => parse(t).some(b => b.t == 'table')
  };
})();
