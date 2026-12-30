// 초과근무·유연근무 계산 및 하루 다건 기록 관리
// 지방공무원 수당 등에 관한 규정 제15조 (시행 2026-10-01): 1일 4시간 상한 없음, 평일 1시간 공제(조기출근 1시간 이상 합산), 토요일·공휴일 1시간 미만 제외, 월 57시간 한도
// 유연근무(flex) 과거 기록별 work 보존, 새벽 05:00 이전 익일 처리, 여러 줄 일괄 입력(parse / parseScheduleText) 및 하루 다건 기록 통합
window.overtimeTracker = (() => {
  const KEY = 'office-overtime';
  const MONTHLY_LIMIT_HOURS = 57;
  const MONTHLY_LIMIT_MIN = MONTHLY_LIMIT_HOURS * 60;
  const TYPES = ['평일', '토요일', '공휴일'];
  const DEF = () => ({ goalHours: 40, flex: { start: '09:00', end: '18:00', breakMin: 60 }, logs: {} });
  const ears = [];
  const tell = () => ears.forEach(f => { try { f(); } catch {} });

  const pad2 = n => String(n).padStart(2, '0');
  const uid = () => 'ot_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  const parseTime = s => {
    const m = /^(\d{1,2}):([0-5]\d)$/.exec(String(s ?? '').trim());
    if (!m) return null;
    const h = +m[1], mi = +m[2];
    if (h < 0 || h > 29 || mi < 0 || mi > 59) return null;
    return h * 60 + mi;
  };
  const hhmm = n => `${pad2(Math.floor(n / 60))}:${pad2(n % 60)}`;
  const normTime = s => {
    const m = parseTime(s);
    return m == null ? '' : hhmm(m);
  };
  const formatClock = t => {
    const n = parseTime(t);
    if (n == null) return String(t ?? '');
    return n >= 1440 ? `다음 날 ${pad2(Math.floor(n / 60) - 24)}:${pad2(n % 60)}` : hhmm(n);
  };
  const normDate = s => {
    const m = /^(\d{4})[-./]\s?(\d{1,2})[-./]\s?(\d{1,2})\.?$/.exec(String(s ?? '').trim());
    if (!m) return '';
    const y = +m[1], mo = +m[2], d = +m[3], dt = new Date(y, mo - 1, d);
    if (dt.getFullYear() !== y || dt.getMonth() !== mo - 1 || dt.getDate() !== d) return '';
    return `${y}-${pad2(mo)}-${pad2(d)}`;
  };
  const normWork = w => {
    const parts = String(w ?? '').split(/[~\-–]/).map(s => normTime(s));
    if (parts.length !== 2 || !parts[0] || !parts[1]) return '';
    return parseTime(parts[1]) > parseTime(parts[0]) ? `${parts[0]}~${parts[1]}` : '';
  };

  function typeOf(day) {
    const d = normDate(day);
    if (!d) return '평일';
    const [y, mo, dd] = d.split('-').map(Number);
    const w = new Date(y, mo - 1, dd).getDay();
    return (!w || window.facts?.HOLIDAYS?.[d]) ? '공휴일' : w === 6 ? '토요일' : '평일';
  }

  function detectDayType(dateStr) {
    const ko = typeOf(dateStr);
    return ko === '공휴일' ? 'holiday' : ko === '토요일' ? 'weekend' : 'weekday';
  }

  function normDayType(val, dateStr) {
    const v = String(val ?? '').trim().toLowerCase();
    if (v === 'weekday' || v === '평일') return 'weekday';
    if (v === 'weekend' || v === '토요일' || v === '주말') return 'weekend';
    if (v === 'holiday' || v === '공휴일' || v === '휴일') return 'holiday';
    return detectDayType(dateStr);
  }

  function resolveWork(r, fallbackWork) {
    const explicit = normWork(r?.work);
    if (explicit) return explicit;
    const fb = normWork(fallbackWork);
    if (fb) return fb;
    const flex = load().flex;
    return normWork(`${flex.start}~${flex.end}`) || '09:00~18:00';
  }

  function entryRawParts(r, fallbackWork) {
    const s = parseTime(r?.start);
    let e = parseTime(r?.end);
    if (s == null || e == null) return { early: 0, late: 0, raw: 0, same: 0 };
    if (e <= s && e <= 300) e += 1440;
    if (e <= s) return { early: 0, late: 0, raw: 0, same: 0 };
    const dt = normDayType(r.dayType ?? r.type, r.date ?? r.day);
    if (dt !== 'weekday') {
      const brk = Number.isFinite(+r.breakMin) ? Math.max(0, Math.round(+r.breakMin)) : 0;
      const net = Math.max(0, (e - s) - brk);
      return { early: 0, late: net, raw: net, same: 0 };
    }
    const wk = resolveWork(r, fallbackWork);
    const [a, b] = wk.split('~').map(parseTime);
    const early = Math.max(0, Math.min(e, a) - s);
    const late = Math.max(0, e - Math.max(s, b));
    const raw = (early < 60 ? 0 : early) + late;
    return { early, late, raw, same: Math.max(0, (e - s) - early - late) };
  }

  // 단건 계산 (평일: 정규근무 제외 후 조기출근 1시간 이상 + 퇴근 후 합산 - 1시간 공제 / 주말·공휴일: 휴게분만 공제 후 전체 인정)
  function count(r, fallbackWork) {
    const s = parseTime(r?.start);
    let e = parseTime(r?.end);
    if (s == null || e == null) return { raw: 0, got: 0, same: 0, early: 0 };
    if (e <= s && e <= 300) e += 1440;
    if (e <= s) return { raw: 0, got: 0, same: 0, early: 0 };
    const dt = normDayType(r.dayType ?? r.type, r.date ?? r.day);
    if (dt !== 'weekday') {
      const brk = Number.isFinite(+r.breakMin) ? Math.max(0, Math.round(+r.breakMin)) : 0;
      const net = Math.max(0, (e - s) - brk);
      return { raw: net, same: 0, early: 0, got: net };
    }
    const p = entryRawParts({ ...r, start: hhmm(s), end: hhmm(e), dayType: dt }, fallbackWork);
    return { raw: p.raw, same: p.same, early: p.early, got: Math.max(0, p.raw - 60) };
  }

  // 단건 계산 (기존 main API 호환)
  function calcMinutes({ dayType = 'weekday', start, end, breakMin = 0, work = '' }) {
    return count({ dayType, start, end, breakMin, work }).got;
  }

  // 일자별 다건 합산:
  // - 평일: 각 기록에서 정규근무(기록별 work 또는 유연근무 flex, 기본 09:00~18:00)와 겹치는 구간을 제외하고,
  //         조기출근(합산 1시간 이상 시 인정) + 퇴근 후 시간을 합산한 뒤 하루 총합에서 1시간(60분) 1회 공제
  // - 주말·공휴일: 정규근무 제외 없이 휴게분만 빼고 전체 인정
  function calcDayMinutes(entries, fallbackWork) {
    let weekdayEarly = 0, weekdayLate = 0, offNet = 0;
    const defaultWork = normWork(fallbackWork) || (() => { const f = load().flex; return normWork(`${f.start}~${f.end}`) || '09:00~18:00'; })();
    for (const r of (Array.isArray(entries) ? entries : [])) {
      const s = parseTime(r?.start);
      let e = parseTime(r?.end);
      if (s == null || e == null) continue;
      if (e <= s && e <= 300) e += 1440;
      if (e <= s) continue;
      const dt = normDayType(r.dayType ?? r.type, r.date ?? r.day);
      if (dt !== 'weekday') {
        const brk = Number.isFinite(+r.breakMin) ? Math.max(0, Math.round(+r.breakMin)) : 0;
        offNet += Math.max(0, (e - s) - brk);
      } else {
        const wk = normWork(r.work) || defaultWork;
        const [a, b] = wk.split('~').map(parseTime);
        weekdayEarly += Math.max(0, Math.min(e, a) - s);
        weekdayLate += Math.max(0, e - Math.max(s, b));
      }
    }
    const weekdayRaw = (weekdayEarly < 60 ? 0 : weekdayEarly) + weekdayLate;
    const weekdayNet = weekdayRaw > 0 ? Math.max(0, weekdayRaw - 60) : 0;
    return weekdayNet + offNet;
  }

  function formatMinutes(min) {
    const n = Math.max(0, Math.round(min || 0));
    const h = Math.floor(n / 60), m = n % 60;
    if (h && m) return `${h}시간 ${m}분`;
    if (h) return `${h}시간`;
    return `${m}분`;
  }

  const span = n => {
    const v = Math.max(0, Math.round(n || 0)), h = Math.floor(v / 60), m = v % 60;
    return [h || !m ? h + '시간' : '', m ? m + '분' : ''].filter(Boolean).join(' ');
  };

  function normalizeEntry(v, fallbackDate, idx = 0, defaultWork = '') {
    if (!v || typeof v !== 'object') return null;
    const date = normDate(v.date || v.day || fallbackDate);
    const s = parseTime(v.start);
    let e = parseTime(v.end);
    if (!date || s == null || e == null) return null;
    if (e <= s && e <= 300) e += 1440;
    if (e <= s) return null;
    const start = hhmm(s), end = hhmm(e);
    const dayType = normDayType(v.dayType ?? v.type, date);
    const breakMin = Number.isFinite(+v.breakMin) && +v.breakMin >= 0 ? Math.round(+v.breakMin) : 0;
    const work = dayType === 'weekday' ? (normWork(v.work) || normWork(defaultWork)) : '';
    const rawMin = e - s;
    const id = typeof v.id === 'string' && v.id.trim() ? v.id.trim() : `legacy_${date}_${idx}`;
    return {
      id,
      date,
      dayType,
      start,
      end,
      breakMin,
      ...(work ? { work } : {}),
      rawMin,
      note: typeof v.note === 'string' ? v.note.trim().slice(0, 100) : ''
    };
  }

  // 기존 날짜당 1건(객체, Claude 형식 포함)과 새 하루 다건(배열) 모두 안전하게 변환
  function normalizeState(raw) {
    const base = DEF();
    if (!raw || typeof raw !== 'object') return base;
    const goalHours = Number.isFinite(+raw.goalHours) && +raw.goalHours > 0 ? Math.round(+raw.goalHours * 10) / 10 : 40;
    const rf = raw.flex && typeof raw.flex === 'object' ? raw.flex : {};
    const flex = {
      start: normTime(rf.start) || '09:00',
      end: normTime(rf.end) || '18:00',
      breakMin: Number.isFinite(+rf.breakMin) && +rf.breakMin >= 0 ? Math.round(+rf.breakMin) : 60
    };
    const logs = {};
    if (raw.logs && typeof raw.logs === 'object' && !Array.isArray(raw.logs)) {
      for (const [k, v] of Object.entries(raw.logs)) {
        const list = Array.isArray(v) ? v : (v && typeof v === 'object' ? [v] : []);
        for (let i = 0; i < list.length; i++) {
          const item = normalizeEntry(list[i], k, i, '');
          if (!item) continue;
          (logs[item.date] ??= []).push(item);
        }
      }
    }
    for (const d of Object.keys(logs)) {
      logs[d].sort((a, b) => (parseTime(a.start) ?? 0) - (parseTime(b.start) ?? 0) || (parseTime(a.end) ?? 0) - (parseTime(b.end) ?? 0));
    }
    return { goalHours, flex, logs };
  }

  function readLocal() {
    try { return JSON.parse(localStorage.getItem(KEY) ?? 'null'); } catch { return null; }
  }
  function writeLocal(data) {
    try { localStorage.setItem(KEY, JSON.stringify(data)); } catch {}
  }

  function load() {
    const st = window.store;
    if (st?.can?.('home')) {
      const remote = st.get('home', 'overtime');
      if (remote) return normalizeState(remote);
    }
    return normalizeState(readLocal());
  }

  function save(next) {
    const cur = load();
    const merged = next && typeof next === 'object' && ('logs' in next || 'flex' in next || 'goalHours' in next)
      ? { ...cur, ...next }
      : next;
    const clean = normalizeState(merged);
    writeLocal(clean);
    const st = window.store;
    if (st?.can?.('home')) st.set('home', 'overtime', clean);
    tell();
    return clean;
  }

  function setGoalHours(hours) {
    const n = Math.round(+hours * 10) / 10;
    if (!Number.isFinite(n) || n <= 0 || n > 300) return null;
    const cur = load();
    return save({ ...cur, goalHours: n });
  }

  function setFlex(part) {
    const cur = load();
    const start = normTime(part?.start) || cur.flex.start;
    const end = normTime(part?.end) || cur.flex.end;
    const brk = part?.breakMin !== undefined && Number.isFinite(+part.breakMin) && +part.breakMin >= 0
      ? Math.round(+part.breakMin) : cur.flex.breakMin;
    return save({ ...cur, flex: { start, end, breakMin: brk } });
  }

  function validateWorkOverlap(item) {
    if (!item || item.dayType !== 'weekday' || !item.work) return '';
    const [a, b] = item.work.split('~').map(parseTime);
    const s = parseTime(item.start), e = parseTime(item.end);
    if (b > a && s >= a && e <= b) {
      return `${item.work}은 원래 근무시간이에요. 유연근무를 했으면 아래에서 유연근무 시간부터 바꿔 주세요.`;
    }
    return '';
  }

  // Claude entry() 호환: 유효성 검사 + 새벽 05:00 익일 처리 + 해당 날짜 유연근무 work 스냅샷 보존
  function entry({ day, date, start, end, type, dayType, breakMin = 0, note, work }) {
    const d = normDate(date || day), s = parseTime(start);
    let e = parseTime(end);
    if (!d) return '날짜를 골라 주세요.';
    if (s == null) return '시작 시간을 골라 주세요.';
    if (e == null) return '끝난 시간을 골라 주세요.';
    if (e <= s && e <= 300) e += 1440;
    if (e <= s) return '끝난 시간이 시작 시간보다 늦어야 해요.';
    const dt = normDayType(dayType ?? type, d);
    const flex = load().flex;
    const ownWork = dt === 'weekday' ? (normWork(work) || `${flex.start}~${flex.end}`) : '';
    const item = normalizeEntry({
      id: uid(),
      date: d,
      dayType: dt,
      start: hhmm(s),
      end: hhmm(e),
      breakMin,
      work: ownWork,
      note
    }, d);
    const overlapErr = validateWorkOverlap(item);
    if (overlapErr) return overlapErr;
    return { ...item, day: item.date, type: dt === 'weekday' ? '평일' : dt === 'weekend' ? '토요일' : '공휴일' };
  }

  function addEntry(row) {
    const cur = load();
    const dt = normDayType(row?.dayType ?? row?.type, row?.date || row?.day);
    const defaultWork = dt === 'weekday' ? (normWork(row?.work) || `${cur.flex.start}~${cur.flex.end}`) : '';
    const item = normalizeEntry({ ...row, id: row?.id || uid() }, row?.date || row?.day, 0, defaultWork);
    if (!item) return null;
    const logs = { ...cur.logs, [item.date]: [...(cur.logs[item.date] ?? []), item] };
    save({ ...cur, logs });
    return item;
  }

  function updateEntry(dateStr, id, patch) {
    const oldDate = normDate(dateStr);
    if (!oldDate || !id) return null;
    const cur = load();
    const list = cur.logs[oldDate];
    if (!Array.isArray(list)) return null;
    const prev = list.find(x => x.id === id);
    if (!prev) return null;
    const nextDt = normDayType(patch?.dayType ?? prev.dayType, patch?.date || oldDate);
    const keepWork = nextDt === 'weekday' ? (normWork(patch?.work) || normWork(prev.work) || `${cur.flex.start}~${cur.flex.end}`) : '';
    const updated = normalizeEntry({ ...prev, ...patch, id, work: keepWork }, patch?.date || oldDate);
    if (!updated) return null;
    const logs = { ...cur.logs };
    if (updated.date === oldDate) {
      logs[oldDate] = list.map(x => x.id === id ? updated : x);
    } else {
      const rest = list.filter(x => x.id !== id);
      if (rest.length) logs[oldDate] = rest; else delete logs[oldDate];
      logs[updated.date] = [...(logs[updated.date] ?? []), updated];
    }
    save({ ...cur, logs });
    return updated;
  }

  function removeEntry(dateStr, id) {
    const d = normDate(dateStr);
    if (!d) return false;
    const cur = load();
    const list = cur.logs[d];
    if (!Array.isArray(list) || !list.length) return false;
    const logs = { ...cur.logs };
    if (!id) {
      delete logs[d];
    } else {
      const rest = list.filter(x => x.id !== id);
      if (rest.length === list.length) return false;
      if (rest.length) logs[d] = rest; else delete logs[d];
    }
    save({ ...cur, logs });
    return true;
  }

  // 통합 여러 줄 파서:
  // 1) "2027-01-05 18:00~21:00" / "2027-01-05(화) 08:55~21:10 (근무 09:00~18:00) 메모" / "2027-01-09 09:00~14:00 공휴일"
  // 2) "2026-10-05 18:00~20:30 0 평일 메모" (기존 main 휴게분 형식)
  // 3) 새벽 05:00 이전 종료 시각 자동 익일(+24h) 처리
  function parseScheduleText(text) {
    const cur = load();
    const rows = [], errors = [];
    const lines = String(text ?? '').split(/\r?\n/);
    const RE = /^\s*(\d{4}[-./]\s?\d{1,2}[-./]\s?\d{1,2}\.?)\s*(?:\([가-힣]\))?\s+(\d{1,2}:\d{2})\s*[~\-–]\s*(\d{1,2}:\d{2})(?:\s+(\d+)(?:\s*분)?)?(?:\s+(평일|토요일|주말|휴일|공휴일|weekday|weekend|holiday)(?=\s|$))?(?:\s+\(근무\s*(\d{1,2}:\d{2})\s*[~\-–]\s*(\d{1,2}:\d{2})\))?(?:\s+(.*))?$/i;

    lines.forEach((rawLine, idx) => {
      const line = rawLine.trim();
      if (!line) return;
      const m = RE.exec(line);
      if (!m) {
        errors.push({ lineNo: idx + 1, raw: line, reason: '형식이 맞지 않아요.' });
        return;
      }
      const breakMin = m[4] !== undefined ? Math.max(0, parseInt(m[4], 10)) : 0;
      const explicitWork = m[6] && m[7] ? `${m[6].padStart(5, '0')}~${m[7].padStart(5, '0')}` : '';
      const built = entry({
        date: m[1],
        start: m[2],
        end: m[3],
        dayType: m[5],
        breakMin,
        work: explicitWork,
        note: (m[8] ?? '').trim()
      });
      if (typeof built === 'string') {
        errors.push({ lineNo: idx + 1, raw: line, reason: built });
        return;
      }
      const otMin = count(built).got;
      rows.push({
        lineNo: idx + 1,
        date: built.date,
        day: built.date,
        start: built.start,
        end: built.end,
        breakMin: built.breakMin,
        dayType: built.dayType,
        type: built.type,
        work: built.work || '',
        rawMin: built.rawMin,
        otMin,
        note: built.note,
        exists: !!(cur.logs[built.date]?.length)
      });
    });
    return { rows, errors };
  }

  // Claude parse() 호환 래퍼
  function parse(text) {
    const { rows, errors } = parseScheduleText(text);
    return { rows, bad: errors.map(e => [e.lineNo, e.reason || '모양이 달라요.']) };
  }

  // mode: 'skip' (기존 날짜 건너뛰기) | 'overwrite' (기존 날짜 덮어쓰기) | 'append' (기존 날짜에 추가)
  function importScheduleRows(rows, { mode = 'skip' } = {}) {
    const cur = load();
    const logs = { ...cur.logs };
    const grouped = new Map();
    let added = 0, overwritten = 0, skipped = 0, invalid = 0;

    for (const r of (Array.isArray(rows) ? rows : [])) {
      const dt = normDayType(r?.dayType ?? r?.type, r?.date || r?.day);
      const defaultWork = dt === 'weekday' ? (normWork(r?.work) || `${cur.flex.start}~${cur.flex.end}`) : '';
      const item = normalizeEntry({ ...r, id: uid() }, r?.date || r?.day, 0, defaultWork);
      if (!item) { invalid++; continue; }
      if (!grouped.has(item.date)) grouped.set(item.date, []);
      grouped.get(item.date).push(item);
    }

    for (const [date, list] of grouped.entries()) {
      const exists = !!(logs[date]?.length);
      if (exists && mode === 'skip') {
        skipped += list.length;
        continue;
      }
      if (exists && mode === 'overwrite') {
        logs[date] = list;
        overwritten += list.length;
      } else if (exists && mode === 'append') {
        logs[date] = [...logs[date], ...list];
        added += list.length;
      } else {
        logs[date] = list;
        added += list.length;
      }
    }

    if (added || overwritten) save({ ...cur, logs });
    return { added, overwritten, skipped, invalid, total: added + overwritten };
  }

  function daySummary(dateStr, entries, fallbackWork) {
    const cur = Array.isArray(entries) && fallbackWork ? null : load();
    const list = Array.isArray(entries) ? entries : (cur.logs[normDate(dateStr)] ?? []);
    const fb = fallbackWork || `${cur.flex.start}~${cur.flex.end}`;
    const rawMin = list.reduce((a, r) => a + r.rawMin, 0);
    const recognizedMin = calcDayMinutes(list, fb);
    const dayType = list[0]?.dayType ?? detectDayType(dateStr);
    return { date: normDate(dateStr), entries: list, count: list.length, rawMin, recognizedMin, dayType };
  }

  function monthSummary(ym) {
    const cur = load();
    const fb = `${cur.flex.start}~${cur.flex.end}`;
    const target = /^\d{4}-\d{2}$/.test(ym ?? '') ? ym : (() => { const d = new Date(); return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}`; })();
    const days = Object.entries(cur.logs)
      .filter(([d, list]) => d.startsWith(target) && list.length)
      .sort(([a], [b]) => b.localeCompare(a))
      .map(([d, list]) => daySummary(d, list, fb));
    const items = days.flatMap(d => d.entries);
    const totalMin = days.reduce((acc, d) => acc + d.recognizedMin, 0);
    const cappedTotalMin = Math.min(totalMin, MONTHLY_LIMIT_MIN);
    const overLimitMin = Math.max(0, totalMin - MONTHLY_LIMIT_MIN);
    const goalMin = Math.round(cur.goalHours * 60);
    const pct = goalMin > 0 ? Math.round(totalMin / goalMin * 100) : 0;
    return {
      ym: target,
      goalHours: cur.goalHours,
      goalMin,
      limitHours: MONTHLY_LIMIT_HOURS,
      limitMin: MONTHLY_LIMIT_MIN,
      totalMin,
      cappedTotalMin,
      overLimitMin,
      leftMin: Math.max(0, goalMin - totalMin),
      pct,
      days,
      items,
      flex: cur.flex
    };
  }

  window.store?.on?.(name => { if (name === 'home' || name === 'status') tell(); });

  return {
    MONTHLY_LIMIT_HOURS,
    LIMIT: MONTHLY_LIMIT_HOURS,
    TYPES,
    get: load,
    save,
    setGoalHours,
    setFlex,
    entry,
    addEntry,
    updateEntry,
    removeEntry,
    removeLog: d => removeEntry(d),
    typeOf,
    detectDayType,
    mins: parseTime,
    formatClock,
    count,
    calcMinutes,
    calcDayMinutes,
    span,
    formatMinutes,
    parse,
    parseScheduleText,
    importScheduleRows,
    daySummary,
    monthSummary,
    on: f => ears.push(f)
  };
})();
