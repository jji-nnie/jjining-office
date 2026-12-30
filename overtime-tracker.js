// 초과근무·유연근무 계산 및 기록 관리 (1층 업무 > 할 일 상단)
window.overtimeTracker = (() => {
  const KEY = 'office-overtime';
  const DEF = () => ({ goalHours: 40, flex: { start: '09:00', end: '18:00', breakMin: 60 }, logs: {} });
  const ears = [];
  const tell = () => ears.forEach(f => { try { f(); } catch {} });

  const pad2 = n => String(n).padStart(2, '0');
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

  // 평일(weekday): (퇴근 - 출근) - 60분 공제
  // 주말/휴일(holiday/weekend): 기산시각 없이 (퇴근 - 출근) - 휴게(분) 합산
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

  function formatMinutes(min) {
    const n = Math.max(0, Math.round(min || 0));
    const h = Math.floor(n / 60), m = n % 60;
    if (h && m) return `${h}시간 ${m}분`;
    if (h) return `${h}시간`;
    return `${m}분`;
  }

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
        const d = normDate(v?.date || k);
        if (!d || !v || typeof v !== 'object') continue;
        const start = normTime(v.start), end = normTime(v.end);
        if (!start || !end) continue;
        const dayType = ['weekday', 'weekend', 'holiday'].includes(v.dayType) ? v.dayType : detectDayType(d);
        const breakMin = Number.isFinite(+v.breakMin) && +v.breakMin >= 0 ? Math.round(+v.breakMin) : 0;
        const otMin = calcMinutes({ dayType, start, end, breakMin });
        logs[d] = { date: d, dayType, start, end, breakMin, otMin, note: typeof v.note === 'string' ? v.note : '' };
      }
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

  function removeLog(dateStr) {
    const d = normDate(dateStr);
    if (!d) return false;
    const cur = load();
    if (!Object.hasOwn(cur.logs, d)) return false;
    const logs = { ...cur.logs };
    delete logs[d];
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
      const otMin = calcMinutes({ dayType, start, end, breakMin });
      rows.push({ lineNo: idx + 1, date, start, end, breakMin, dayType, otMin, note, exists: Object.hasOwn(cur.logs, date) });
    });
    return { rows, errors };
  }

  function importScheduleRows(rows, { mode = 'skip' } = {}) {
    const overwrite = mode === 'overwrite';
    const cur = load();
    const logs = { ...cur.logs };
    let added = 0, overwritten = 0, skipped = 0, invalid = 0;
    for (const r of (Array.isArray(rows) ? rows : [])) {
      const date = normDate(r?.date);
      const start = normTime(r?.start);
      const end = normTime(r?.end);
      if (!date || !start || !end || parseTime(end) <= parseTime(start)) {
        invalid++;
        continue;
      }
      const exists = Object.hasOwn(logs, date);
      if (exists && !overwrite) {
        skipped++;
        continue;
      }
      const dayType = ['weekday', 'weekend', 'holiday'].includes(r.dayType) ? r.dayType : detectDayType(date);
      const breakMin = Number.isFinite(+r.breakMin) && +r.breakMin >= 0 ? Math.round(+r.breakMin) : 0;
      const otMin = calcMinutes({ dayType, start, end, breakMin });
      logs[date] = { date, dayType, start, end, breakMin, otMin, note: typeof r.note === 'string' ? r.note.trim() : '' };
      if (exists) overwritten++; else added++;
    }
    if (added || overwritten) save({ ...cur, logs });
    return { added, overwritten, skipped, invalid, total: added + overwritten };
  }

  function monthSummary(ym) {
    const cur = load();
    const target = /^\d{4}-\d{2}$/.test(ym ?? '') ? ym : (() => { const d = new Date(); return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}`; })();
    const items = Object.values(cur.logs)
      .filter(r => r.date.startsWith(target))
      .sort((a, b) => b.date.localeCompare(a.date));
    const totalMin = items.reduce((acc, r) => acc + r.otMin, 0);
    const goalMin = Math.round(cur.goalHours * 60);
    const pct = goalMin > 0 ? Math.round(totalMin / goalMin * 100) : 0;
    return { ym: target, goalHours: cur.goalHours, goalMin, totalMin, leftMin: Math.max(0, goalMin - totalMin), pct, items, flex: cur.flex };
  }

  window.store?.on?.(name => { if (name === 'home' || name === 'status') tell(); });

  return {
    get: load,
    save,
    setGoalHours,
    setFlex,
    removeLog,
    detectDayType,
    calcMinutes,
    formatMinutes,
    parseScheduleText,
    importScheduleRows,
    monthSummary,
    on: f => ears.push(f)
  };
})();
