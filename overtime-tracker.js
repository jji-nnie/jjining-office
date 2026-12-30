// 초과근무·유연근무 계산 및 하루 다건 기록 관리 (2026-10-01 시행 기준: 1일 4시간 상한 없음, 평일 1시간 공제, 월 57시간 한도)
window.overtimeTracker = (() => {
  const KEY = 'office-overtime';
  const MONTHLY_LIMIT_HOURS = 57;
  const MONTHLY_LIMIT_MIN = MONTHLY_LIMIT_HOURS * 60;
  const DEF = () => ({ goalHours: 40, flex: { start: '09:00', end: '18:00', breakMin: 60 }, logs: {} });
  const ears = [];
  const tell = () => ears.forEach(f => { try { f(); } catch {} });

  const pad2 = n => String(n).padStart(2, '0');
  const uid = () => 'ot_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  const parseTime = s => {
    const m = /^(\d{1,2}):(\d{2})$/.exec(String(s ?? '').trim());
    if (!m) return null;
    const h = +m[1], mi = +m[2];
    if (h < 0 || h > 29 || mi < 0 || mi > 59) return null;
    return h * 60 + mi;
  };
  const normTime = s => {
    const m = parseTime(s);
    return m == null ? '' : `${pad2(Math.floor(m / 60))}:${pad2(m % 60)}`;
  };
  const normDate = s => {
    const m = /^(\d{4})[-./](\d{1,2})[-./](\d{1,2})$/.exec(String(s ?? '').trim());
    if (!m) return '';
    const y = +m[1], mo = +m[2], d = +m[3], dt = new Date(y, mo - 1, d);
    if (dt.getFullYear() !== y || dt.getMonth() !== mo - 1 || dt.getDate() !== d) return '';
    return `${y}-${pad2(mo)}-${pad2(d)}`;
  };

  function detectDayType(dateStr) {
    const d = normDate(dateStr);
    if (!d) return 'weekday';
    if (window.facts?.HOLIDAYS?.[d]) return 'holiday';
    const [y, mo, day] = d.split('-').map(Number);
    const w = new Date(y, mo - 1, day).getDay();
    return (w === 0 || w === 6) ? 'weekend' : 'weekday';
  }

  // 단건 계산: 평일 (퇴근 - 출근) - 60분 공제, 주말/휴일 기산시각 없이 (퇴근 - 출근) - 휴게(분)
  // 2026-10-01 시행 기준: 1일 4시간 상한 없음
  function calcMinutes({ dayType = 'weekday', start, end, breakMin = 0 }) {
    const s = parseTime(start), e = parseTime(end);
    if (s == null || e == null || e <= s) return 0;
    const span = e - s;
    if (dayType === 'holiday' || dayType === 'weekend') {
      const brk = Number.isFinite(+breakMin) ? Math.max(0, Math.round(+breakMin)) : 0;
      return Math.max(0, span - brk);
    }
    return Math.max(0, span - 60);
  }

  // 일자별 다건 합산: 평일 건들은 하루 합산 후 1시간(60분) 1회 공제, 주말/휴일 건들은 기산시각 없이 각 (퇴근 - 출근) - 휴게(분) 합산
  function calcDayMinutes(entries) {
    let weekdayRaw = 0, offNet = 0;
    for (const r of (Array.isArray(entries) ? entries : [])) {
      const s = parseTime(r.start), e = parseTime(r.end);
      if (s == null || e == null || e <= s) continue;
      const span = e - s;
      if (r.dayType === 'holiday' || r.dayType === 'weekend') {
        const brk = Number.isFinite(+r.breakMin) ? Math.max(0, Math.round(+r.breakMin)) : 0;
        offNet += Math.max(0, span - brk);
      } else {
        weekdayRaw += span;
      }
    }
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

  function normalizeEntry(v, fallbackDate, idx = 0) {
    if (!v || typeof v !== 'object') return null;
    const date = normDate(v.date || fallbackDate);
    const start = normTime(v.start), end = normTime(v.end);
    if (!date || !start || !end || parseTime(end) <= parseTime(start)) return null;
    const dayType = ['weekday', 'weekend', 'holiday'].includes(v.dayType) ? v.dayType : detectDayType(date);
    const breakMin = Number.isFinite(+v.breakMin) && +v.breakMin >= 0 ? Math.round(+v.breakMin) : 0;
    const rawMin = parseTime(end) - parseTime(start);
    const id = typeof v.id === 'string' && v.id.trim() ? v.id.trim() : `legacy_${date}_${idx}`;
    return {
      id,
      date,
      dayType,
      start,
      end,
      breakMin,
      rawMin,
      note: typeof v.note === 'string' ? v.note.trim() : ''
    };
  }

  // 기존 날짜당 1건(객체)과 새 하루 다건(배열) 모두 안전하게 변환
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
          const item = normalizeEntry(list[i], k, i);
          if (!item) continue;
          (logs[item.date] ??= []).push(item);
        }
      }
    }
    for (const d of Object.keys(logs)) {
      logs[d].sort((a, b) => a.start.localeCompare(b.start) || a.end.localeCompare(b.end));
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
    const clean = normalizeState(next);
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

  function addEntry(row) {
    const item = normalizeEntry({ ...row, id: row?.id || uid() }, row?.date);
    if (!item) return null;
    const cur = load();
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
    const updated = normalizeEntry({ ...prev, ...patch, id }, patch?.date || oldDate);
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

  // "YYYY-MM-DD HH:MM~HH:MM 휴게분" 줄바꿈 텍스트 파싱
  function parseScheduleText(text) {
    const cur = load();
    const rows = [], errors = [];
    const lines = String(text ?? '').split(/\r?\n/);
    lines.forEach((rawLine, idx) => {
      const line = rawLine.trim();
      if (!line) return;
      const m = /^(\d{4}[-./]\d{1,2}[-./]\d{1,2})\s+(\d{1,2}:\d{2})\s*[~-]\s*(\d{1,2}:\d{2})(?:\s+(\d+)(?:\s*분)?)?(?:\s+(평일|주말|휴일|공휴일|weekday|weekend|holiday))?(?:\s+(.*))?$/i.exec(line);
      if (!m) {
        errors.push({ lineNo: idx + 1, raw: line });
        return;
      }
      const date = normDate(m[1]), start = normTime(m[2]), end = normTime(m[3]);
      if (!date || !start || !end || parseTime(end) <= parseTime(start)) {
        errors.push({ lineNo: idx + 1, raw: line });
        return;
      }
      const breakMin = m[4] !== undefined ? Math.max(0, parseInt(m[4], 10)) : 0;
      const tag = (m[5] ?? '').toLowerCase();
      const dayType = tag === '평일' || tag === 'weekday' ? 'weekday'
        : tag === '주말' || tag === 'weekend' ? 'weekend'
        : tag === '휴일' || tag === '공휴일' || tag === 'holiday' ? 'holiday'
        : detectDayType(date);
      const note = (m[6] ?? '').trim();
      const rawMin = parseTime(end) - parseTime(start);
      const otMin = calcMinutes({ dayType, start, end, breakMin });
      rows.push({ lineNo: idx + 1, date, start, end, breakMin, dayType, rawMin, otMin, note, exists: !!(cur.logs[date]?.length) });
    });
    return { rows, errors };
  }

  // mode: 'skip' (기존 날짜 건너뛰기) | 'overwrite' (기존 날짜 덮어쓰기) | 'append' (기존 날짜에 추가)
  function importScheduleRows(rows, { mode = 'skip' } = {}) {
    const cur = load();
    const logs = { ...cur.logs };
    const grouped = new Map();
    let added = 0, overwritten = 0, skipped = 0, invalid = 0;

    for (const r of (Array.isArray(rows) ? rows : [])) {
      const item = normalizeEntry({ ...r, id: uid() }, r?.date);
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

  function daySummary(dateStr, entries) {
    const list = Array.isArray(entries) ? entries : (load().logs[normDate(dateStr)] ?? []);
    const rawMin = list.reduce((a, r) => a + r.rawMin, 0);
    const recognizedMin = calcDayMinutes(list);
    const dayType = list[0]?.dayType ?? detectDayType(dateStr);
    return { date: normDate(dateStr), entries: list, count: list.length, rawMin, recognizedMin, dayType };
  }

  function monthSummary(ym) {
    const cur = load();
    const target = /^\d{4}-\d{2}$/.test(ym ?? '') ? ym : (() => { const d = new Date(); return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}`; })();
    const days = Object.entries(cur.logs)
      .filter(([d, list]) => d.startsWith(target) && list.length)
      .sort(([a], [b]) => b.localeCompare(a))
      .map(([d, list]) => daySummary(d, list));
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
    get: load,
    save,
    setGoalHours,
    setFlex,
    addEntry,
    updateEntry,
    removeEntry,
    removeLog: d => removeEntry(d),
    detectDayType,
    calcMinutes,
    calcDayMinutes,
    formatMinutes,
    parseScheduleText,
    importScheduleRows,
    daySummary,
    monthSummary,
    on: f => ears.push(f)
  };
})();
