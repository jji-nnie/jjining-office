// 1단계: AI 비서 전담 역할 및 공직 안전장치 (반출 등급, 민감정보 마스킹, 초안 태그)
window.aiGuard = (() => {
  const KEY = 'jjining_ai_guard_v1';
  const ROLES = {
    claude: { name: '클로드', role: '법령·지침 근거/전례/통합' },
    gemini: { name: '제미나이', role: '큐시트·포트폴리오 초안' },
    gpt: { name: '챗GPT', role: '증빙·단가·합계/리스크 검증' },
    pickle: { name: '피클', role: 'D-day·연가·학습 연동' },
    bird: { name: '버드', role: '외부 보조' }
  };
  const LEVELS = ['public', 'internal', 'secret'];
  const DEFAULT_SECRET_WORDS = ['대외비', '극비', '기밀', '비밀문서', '보안문서', '비공개문서', '인사기록', '징계', '감찰'];

  function loadCfg() {
    try {
      const v = JSON.parse(localStorage.getItem(KEY) ?? '{}');
      const level = LEVELS.includes(v.level) ? v.level : 'internal';
      const forbidden = Array.isArray(v.forbidden)
        ? v.forbidden.map(x => String(x).trim()).filter(Boolean)
        : (typeof v.forbidden === 'string' ? v.forbidden.split(/[,\n]/).map(x => x.trim()).filter(Boolean) : []);
      return { level, forbidden };
    } catch {
      return { level: 'internal', forbidden: [] };
    }
  }
  function saveCfg(part) {
    const next = { ...loadCfg(), ...part };
    if (!LEVELS.includes(next.level)) next.level = 'internal';
    if (typeof next.forbidden === 'string') {
      next.forbidden = next.forbidden.split(/[,\n]/).map(x => x.trim()).filter(Boolean);
    }
    try { localStorage.setItem(KEY, JSON.stringify(next)); } catch {}
    return next;
  }

  const G = '[-.\\s‐–)]{0,3}';
  const FIXED_RULES = [
    ['주민번호', new RegExp(`(?<!\\d)\\d{2}(?:0[1-9]|1[0-2])(?:0[1-9]|[12]\\d|3[01])[-\\s‐–]{0,3}[1-8][\\d*]{6}(?!\\d)`, 'g')],
    ['사업자번호', /(?<!\d)\d{3}[-\s‐–]\d{2}[-\s‐–]\d{5}(?!\d)/g],
    ['이메일', /[\w.+-]+\s?@\s?[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+/g],
    ['연락처', new RegExp(`(?<![\\d.,])\\(?(?:\\+82${G}0?|0)\\d{1,2}${G}\\d{3,4}${G}\\d{4}(?!\\d)`, 'g')],
    ['연락처', /(?<![\d-])(?!(?:19|20)\d\d-(?:(?:19|20)\d\d|(?:0[1-9]|1[0-2])[0-3]\d)(?!\d))\d{4}-\d{4}(?![\d-])/g]
  ];
  const MARK = {
    주민번호: '[주민번호]',
    사업자번호: '[사업자번호]',
    이메일: '[이메일]',
    연락처: '[연락처]',
    금칙어: '[금칙어]'
  };

  const escapeRe = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const looseWord = w => new RegExp([...w.replace(/\s+/g, '')].map(escapeRe).join('\\s*'), 'gi');

  function buildRules(extraForbidden = []) {
    const cfg = loadCfg();
    const words = [...new Set([...cfg.forbidden, ...extraForbidden].map(w => String(w ?? '').trim()).filter(w => w.replace(/\s/g, '').length > 1))];
    const rules = [...FIXED_RULES];
    for (const w of words.sort((a, b) => b.length - a.length)) {
      rules.push(['금칙어', looseWord(w)]);
    }
    return rules;
  }

  function inspect(text, extraForbidden = []) {
    const raw = String(text ?? '');
    const normalized = raw
      .replace(/[０-９]/g, c => String.fromCharCode(c.charCodeAt(0) - 0xfee0))
      .replace(/＠/g, '@');
    const found = [];
    const parts = [normalized];
    for (const [kind, re] of buildRules(extraForbidden)) {
      for (let i = 0; i < parts.length; i += 2) {
        let last = 0;
        const p = parts[i], cut = [];
        for (const m of p.matchAll(re)) {
          found.push({ kind, text: m[0].trim() });
          cut.push(p.slice(last, m.index), MARK[kind] ?? '[가림]');
          last = m.index + m[0].length;
        }
        if (cut.length) {
          parts.splice(i, 1, ...cut, p.slice(last));
          i += cut.length;
        }
      }
    }
    const dedup = found.filter((f, idx) => found.findIndex(x => x.kind === f.kind && x.text === f.text) === idx);
    return { found: dedup, masked: parts.join('') };
  }

  const scan = (text, extraForbidden) => inspect(text, extraForbidden).found;
  const mask = (text, extraForbidden) => {
    const r = inspect(text, extraForbidden);
    return r.found.length ? r.masked : String(text ?? '');
  };

  function detectLevel(text, explicitLevel) {
    if (LEVELS.includes(explicitLevel)) return explicitLevel;
    const raw = String(text ?? '');
    if (window.shield?.secret) {
      if (window.shield.secret(raw).length > 0) return 'secret';
      return loadCfg().level;
    }
    for (const kw of DEFAULT_SECRET_WORDS) {
      if (looseWord(kw).test(raw)) return 'secret';
    }
    return loadCfg().level;
  }

  function todayYmd(d = new Date()) {
    const pad = n => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  }

  function draftTag(dateStr) {
    const ymd = /^\d{4}-\d{2}-\d{2}$/.test(dateStr ?? '') ? dateStr : todayYmd();
    return `[상태: 미확인·초안 | 확인기준일: ${ymd}]`;
  }

  function stampDraft(text, dateStr) {
    const body = String(text ?? '').trimEnd();
    if (!body) return body;
    if (/\[상태:\s*미확인·초안\s*\|\s*확인기준일:\s*\d{4}-\d{2}-\d{2}\]/.test(body)) return body;
    return `${draftTag(dateStr)}\n\n${body}`;
  }

  function canSend(text, opts = {}) {
    const raw = String(text ?? '');
    const level = detectLevel(raw, opts.level);
    const who = opts.who && ROLES[opts.who] ? opts.who : 'claude';
    const role = ROLES[who];
    const { found, masked } = inspect(raw, opts.forbidden);

    if (level === 'secret') {
      return {
        ok: false,
        blocked: true,
        level,
        who,
        role,
        findings: found,
        masked,
        text: raw,
        draftTag: draftTag(),
        reason: '반출 등급이 secret(비공개·기밀)으로 판단되어 외부 AI 전송을 차단했어요.'
      };
    }

    const shouldMask = opts.mask !== false;
    const outText = found.length && shouldMask ? masked : raw;
    if (level === 'public' && found.length && !shouldMask) {
      return {
        ok: false,
        blocked: true,
        level,
        who,
        role,
        findings: found,
        masked,
        text: raw,
        draftTag: draftTag(),
        reason: `public 등급에서는 민감정보(${found.map(f => f.kind).join(', ')})를 가리지 않고 보낼 수 없어요.`
      };
    }

    return {
      ok: true,
      blocked: false,
      level,
      who,
      role,
      findings: found,
      masked: outText,
      text: outText,
      draftTag: draftTag(),
      reason: ''
    };
  }

  return {
    ROLES,
    LEVELS,
    roleOf: who => ROLES[who] ?? null,
    getLevel: () => loadCfg().level,
    setLevel: level => saveCfg({ level }).level,
    getForbidden: () => loadCfg().forbidden,
    setForbidden: forbidden => saveCfg({ forbidden }).forbidden,
    scan,
    mask,
    detectLevel,
    draftTag,
    stampDraft,
    canSend
  };
})();
