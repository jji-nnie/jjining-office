// 비서 관리 : 제미나이(gemini) · 챗GPT(gpt/openai) · 클로드(claude) 3종 충전금·만료일·토큰 사용량 추정 및 스킬 정리
// 기존 home/bill 의 챗GPT 단독 기록을 그대로 유지(하위 호환)하면서 providers.{gemini,gpt,claude} 구조로 확장.
window.care = (() => {
  const store = window.store, DAY = 864e5;
  const PROVIDERS = ['gemini', 'gpt', 'claude'];
  const META = {
    gemini: { name: '제미나이', billingUrl: 'https://console.cloud.google.com/billing', billingLabel: 'Google Cloud 결제 화면', freeSupport: true },
    gpt: { name: '챗GPT', billingUrl: 'https://platform.openai.com/settings/organization/billing/overview', billingLabel: 'OpenAI 결제 화면', freeSupport: false },
    claude: { name: '클로드', billingUrl: 'https://console.anthropic.com/settings/billing', billingLabel: 'Anthropic 결제 화면', freeSupport: false }
  };
  const normWho = w => w == 'openai' || w == 'chatgpt' ? 'gpt' : w == 'anthropic' ? 'claude' : PROVIDERS.includes(w) ? w : 'gpt';
  const day0 = d => new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const ymd = s => { const [y, m, d] = String(s).split('-').map(Number); return new Date(y, (m || 1) - 1, d || 1); };
  const fmtYmd = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const isYmd = s => /^\d{4}-\d\d-\d\d$/.test(String(s ?? ''));
  const plusOneYear = dateStr => {
    const d = ymd(dateStr), e = new Date(d.getFullYear() + 1, d.getMonth(), d.getDate());
    if (e.getMonth() != d.getMonth()) e.setDate(0);
    return e;
  };
  const defaultEnd = dateStr => isYmd(dateStr) ? fmtYmd(plusOneYear(dateStr)) : '';
  const ends = c => isYmd(c?.end) ? ymd(c.end) : plusOneYear(c.date);
  const daysTo = d => Math.round((day0(d) - day0(new Date())) / DAY);

  // 모델별 100만 토큰당 대략 단가(USD) 및 usage 미제공 시 1회 답변 기본 추정액
  const EACH_FALLBACK = { gemini: 0.0005, gpt: 0.001, claude: 0.006 };
  function pricingFor(who, model = '') {
    const m = String(model || '').toLowerCase();
    if (who == 'gemini') {
      if (/pro|carbon|neon/.test(m)) return { inPerM: 1.25, outPerM: 10.0 };
      if (/3\.5-flash-lite/.test(m)) return { inPerM: 0.30, outPerM: 2.50 };
      if (/3\.[68]-flash/.test(m)) return { inPerM: 1.50, outPerM: 7.50 };
      return { inPerM: 0.30, outPerM: 2.50 }; // flash 기본
    }
    if (who == 'gpt') {
      if (/mini|nano|luna/.test(m)) return { inPerM: 0.15, outPerM: 0.60 };
      if (/gpt-4o|gpt-5|o1|o3|o4/.test(m)) return { inPerM: 2.50, outPerM: 10.0 };
      return { inPerM: 0.15, outPerM: 0.60 };
    }
    // claude
    if (/haiku/.test(m)) return { inPerM: 0.80, outPerM: 4.00 };
    if (/opus|fable/.test(m)) return { inPerM: 15.0, outPerM: 75.0 };
    return { inPerM: 3.00, outPerM: 15.0 }; // sonnet 기본
  }
  function estimateCost(who, model = '', usage = null) {
    who = normWho(who);
    if (usage && (Number.isFinite(usage.inputTokens) || Number.isFinite(usage.outputTokens))) {
      const inTok = Math.max(0, Number(usage.inputTokens) || 0);
      const outTok = Math.max(0, Number(usage.outputTokens) || 0);
      if (inTok > 0 || outTok > 0) {
        const p = pricingFor(who, model);
        return Math.round(((inTok * p.inPerM + outTok * p.outPerM) / 1e6) * 1e6) / 1e6;
      }
    }
    return EACH_FALLBACK[who] ?? 0.001;
  }

  // ---- money storage: home/bill (legacy home/care fallback read, top-level gpt fields mirrored for 100% backward compatibility)
  function rawDoc() {
    if (!store.can('home')) return {};
    const b = store.get('home', 'bill');
    if (b && typeof b == 'object') return b;
    const c = store.get('home', 'care');
    if (c && typeof c == 'object') return c;
    return {};
  }
  function normalizeProvider(who, src, legacyTop = null) {
    const base = src && typeof src == 'object' ? src : (who == 'gpt' && legacyTop ? legacyTop : {});
    const charges = Array.isArray(base.charges) ? base.charges : [];
    const checks = Array.isArray(base.checks) ? base.checks : [];
    const usage = Array.isArray(base.usage) ? base.usage : [];
    const low = Number.isFinite(base.low) ? base.low : 2;
    const empty = Number.isFinite(base.empty) ? base.empty : 0;
    const freeMode = who == 'gemini'
      ? (typeof base.freeMode == 'boolean' ? base.freeMode : (charges.length === 0 && checks.length === 0))
      : !!base.freeMode;
    return { freeMode, charges, checks, usage, low, empty };
  }
  function allBills() {
    const d = rawDoc(), ps = d.providers && typeof d.providers == 'object' ? d.providers : {};
    return {
      gemini: normalizeProvider('gemini', ps.gemini ?? d.gemini),
      gpt: normalizeProvider('gpt', ps.gpt ?? ps.openai ?? d.gpt ?? d.openai, d),
      claude: normalizeProvider('claude', ps.claude ?? d.claude)
    };
  }
  const bill = (who = 'gpt') => allBills()[normWho(who)];
  function save(arg1, arg2) {
    if (!store.can('home')) return false;
    const who = typeof arg1 == 'string' ? normWho(arg1) : normWho(arg2 ?? 'gpt');
    const part = typeof arg1 == 'string' ? (arg2 ?? {}) : (arg1 ?? {});
    const all = allBills();
    const nextProv = { ...all[who], ...part };
    const nextAll = { ...all, [who]: nextProv };
    const g = nextAll.gpt;
    return store.set('home', 'bill', {
      charges: g.charges,
      checks: g.checks,
      low: g.low,
      empty: g.empty,
      providers: nextAll
    });
  }
  function recordUsage(who, { model = '', usage = null, at = Date.now() } = {}) {
    who = normWho(who);
    if (!store.can('home')) return false;
    const cur = bill(who);
    const inTok = Math.max(0, Number(usage?.inputTokens) || 0);
    const outTok = Math.max(0, Number(usage?.outputTokens) || 0);
    const cost = estimateCost(who, model, usage);
    const entry = { at, model: String(model || '').slice(0, 60), inputTokens: inTok, outputTokens: outTok, cost };
    return save(who, { usage: [...cur.usage, entry].slice(-300) });
  }

  // how many times an assistant has answered in the office between two moments
  function answers(who = 'gpt', from = 0, to = Infinity) {
    if (typeof who == 'number') { to = from || Infinity; from = who; who = 'gpt'; } // legacy signature answers(from, to)
    who = normWho(who);
    const hit = t => t > from && t <= to;
    let n = 0;
    if (!store.can('meetings') || !store.can('jobs') || !store.can('team')) return 0;
    for (const m of store.all('meetings')) if (hit(m.at)) n += (m.turns ?? []).filter(t => t.who == who).length;
    for (const j of store.all('jobs')) n += (j.log ?? []).filter(l => l.by == who && hit(l.at)).length;
    for (const j of store.all('team')) if (hit(j.at)) n += (j.roles ?? []).filter((r, i) => r.who == who && j.got?.[i]).length + (j.review?.who == who ? 1 : 0) + (j.log ?? []).filter(l => l.by == who && hit(l.at)).length;
    return n;
  }

  function money(who = 'gpt') {
    who = normWho(who);
    const b = bill(who);
    const now = b.checks.at(-1);
    const before = b.checks.filter(k => !k.est && k != now).at(-1);
    const made = c => c.at && isYmd(c.date) && new Date(c.at).toDateString() == ymd(c.date).toDateString() ? c.at : +ymd(c.date);
    const put = (from, to) => b.charges.filter(c => made(c) > from && made(c) <= to).reduce((a, c) => a + c.usd, 0);
    const total = b.charges.reduce((a, c) => a + c.usd, 0);
    const lots = b.charges.map(c => {
      const endDate = ends(c);
      return { ...c, end: endDate, endStr: fmtYmd(endDate), days: daysTo(endDate) };
    }).sort((a, z) => a.end - z.end);

    const allUsageCalls = b.usage.length;
    const allTokens = b.usage.reduce((s, u) => s + (u.inputTokens || 0) + (u.outputTokens || 0), 0);
    const allSpent = b.usage.reduce((s, u) => s + (u.cost || 0), 0);
    const freeActive = who == 'gemini' && b.freeMode && !b.checks.length && !b.charges.length;

    const out = {
      ...b,
      who,
      meta: META[who],
      lots,
      total,
      left: null,
      sure: false,
      est: false,
      known: false,
      since: 0,
      sinceUsage: 0,
      sinceTokens: 0,
      sinceSpent: 0,
      usageCalls: allUsageCalls,
      totalTokens: allTokens,
      spentUsd: allSpent,
      more: null,
      freeActive
    };

    const activeLots = lots.filter(c => c.days >= 0);
    const baseAt = now ? now.at : (activeLots.length ? Math.min(...activeLots.map(made)) : null);
    const baseUsd = now ? now.usd : (activeLots.length ? activeLots.reduce((a, c) => a + c.usd, 0) : null);

    if (baseAt != null && baseUsd != null) {
      out.at = baseAt;
      out.fromCharges = !now;
      const sinceLogs = b.usage.filter(u => u.at > baseAt);
      const usageCost = sinceLogs.reduce((s, u) => s + (u.cost || 0), 0);
      const usageTokens = sinceLogs.reduce((s, u) => s + (u.inputTokens || 0) + (u.outputTokens || 0), 0);
      const sinceAns = answers(who, baseAt);
      const fresh = now ? put(baseAt, Infinity) : 0;

      const usedBetween = before && now && !now.est ? before.usd + put(before.at, now.at) - now.usd : 0;
      const timesBetween = before && now && !now.est ? answers(who, before.at, now.at) : 0;
      const known = usedBetween > 0 && timesBetween > 0;
      const avgFromLogs = sinceLogs.length ? usageCost / sinceLogs.length : 0;
      const each = known ? usedBetween / timesBetween : (avgFromLogs > 0 ? avgFromLogs : (EACH_FALLBACK[who] ?? 0.001));

      const unlogged = Math.max(0, sinceAns - sinceLogs.length);
      const totalDeducted = usageCost + unlogged * each;

      out.since = Math.max(sinceAns, sinceLogs.length);
      out.sinceUsage = sinceLogs.length;
      out.sinceTokens = usageTokens;
      out.sinceSpent = totalDeducted;
      out.left = Math.max(0, baseUsd + fresh - totalDeducted);
      out.sure = !!now && !out.since && !now.est;
      out.est = !now || !!now.est || out.since > 0;
      out.known = known || sinceLogs.length > 0;
      if (out.known && each > 0) out.more = Math.floor(out.left / each);
    }

    const last = Math.max(0, now?.at ?? 0, ...b.charges.map(c => c.at || 0));
    out.dry = b.empty > last;
    return out;
  }

  function newsOf(who = 'gpt') {
    who = normWho(who);
    const m = money(who), name = META[who].name;
    if (m.dry) return { who, kind: 'bad', short: `${name} 충전 필요`, text: `${name} 잔액이 부족하거나 소진되었어요.` };
    if (!m.freeActive && m.left != null && m.left <= m.low) {
      return { who, kind: 'bad', short: `${name} 잔액 부족`, text: `${name} 남은 돈이 ${m.sure ? '' : '약 '}$${m.left.toFixed(2)}예요.` };
    }
    const near = m.left === 0 ? null : m.lots.find(c => c.days >= 0 && c.days <= 30);
    if (near) {
      return { who, kind: 'warn', short: near.days ? `${name} 만료 D-${near.days}` : `${name} 오늘 만료`, text: `${name} 충전금 $${near.usd}의 만료일까지 ${near.days}일 남았어요.` };
    }
    return null;
  }

  // the one thing to say on the wall (checks all 3: gemini, gpt, claude). kind : bad, warn or nothing
  function news() {
    const items = PROVIDERS.map(newsOf).filter(Boolean);
    if (!items.length) return null;
    const bad = items.filter(x => x.kind == 'bad');
    const top = bad[0] ?? items[0];
    return {
      ...top,
      items,
      text: items.map(x => x.text).join(' / ')
    };
  }

  // ---- skills. Reads SKILL.md files, "name : description" lines, tables, JSON, or a name with its description on the next line
  const slug = s => (s ?? '').toLowerCase().trim().replace(/^\/|^[\w-]+:(?=[\w-])/g, '').replace(/[\s_-]+/g, ''), bare = s => s.trim().replace(/^[\s>]*(?:[-*+•·]|\d+[.)])\s+/, '').replace(/\*\*|`|^["'“]|["'”],?$/g, '').trim();
  const clean = s => s.replace(/\s+/g, ' ').trim();
  function parse(text) {
    const t = text.replace(/\r/g, ''), out = [], add = (name, desc = '', group = '') => { name = bare(name).replace(/^(?:anthropic-skills|skill)\s*:\s*/i, '').replace(/^\//, '').replace(/[\s:：]+$/, ''); if (name && name.length <= 80 && !/^(?:이름|스킬|스킬 이름|name|skill|설명|description)$/i.test(name)) out.push({ name, desc: clean(bare(desc)), group }); };
    if (/^\s*[[{]/.test(t)) try { const walk = v => { if (Array.isArray(v)) v.forEach(walk); else if (v && typeof v == 'object') typeof v.name == 'string' ? add(v.name, String(v.description ?? '')) : Object.values(v).forEach(walk); }; walk(JSON.parse(t)); if (out.length) return out; } catch { out.length = 0; }
    const marks = [...t.matchAll(/^[\s\-{,]*["']?(?:name|이름)["']?\s*[:：]\s*(.+?)\s*$/gim)]; // SKILL.md heads
    if (marks.length) {
      marks.forEach((m, i) => {
        const part = t.slice(m.index + m[0].length, marks[i + 1]?.index), d = /(?:^|[\n,{])\s*["']?(?:description|설명)["']?\s*[:：]\s*([\s\S]*)/i.exec(part);
        let desc = ''; if (d) for (const [k, l] of d[1].split('\n').entries()) { if (k && (!l.trim() || /^\s*(?:---|#|["'}\]])/.test(l) || /^["']?[\w-]+["']?\s*[:：](?:\s|$)/.test(l) || /^\s+["'][\w-]+["']\s*:/.test(l))) break; desc += ' ' + l.replace(/^\s*[>|][+-]?\s*$/, ''); }
        add(m[1].replace(/["',]+$/, ''), desc.replace(/["',}\s]+$/, ''));
      }); return out;
    }
    let group = '', open = false; const lines = t.split('\n');
    for (const [k, raw] of lines.entries()) {
      const l = raw.trim(); if (!l || /^[-=|:\s]+$/.test(l)) { open = false; continue; }
      if (/^#{1,6}\s/.test(l)) { group = bare(l.replace(/^#+\s*/, '')).slice(0, 20); open = false; continue; }
      if (/^\|.*\|$/.test(l)) { const c = l.slice(1, -1).split('|').map(x => x.trim()); add(c[0], c.slice(1).filter(Boolean).join(', '), group); open = false; continue; }
      const b = bare(l), m = /^(.{1,60}?)(?:\s*[:：]\s+|\s+[:：]\s*|\s+[-–—]\s+|\t+)(.+)$/.exec(b); if (m) { add(m[1], m[2], group); open = false; continue; }
      if (open && !/^\s*(?:[-*+•·]|\d+[.)])\s/.test(raw) && (b.length > 25 || /[.요함용]$/.test(b))) { out.at(-1).desc = clean(b); open = false; continue; } // the line under a name
      if (/[:：]$/.test(b)) { group = b.replace(/[\s:：]+$/, '').slice(0, 20); open = false; continue; }
      if (b.length <= 60) { add(b, '', group); open = true; } else if (out.length) out.at(-1).desc = clean(out.at(-1).desc + ' ' + b);
    }
    return out;
  }
  const key = r => slug(r.code || r.name), head = c => /^[a-z][a-z0-9]+(?=-)/.exec((c ?? '').toLowerCase())?.[0], word = d => /^[가-힣]{2,10}/.exec((d ?? '').trim())?.[0];
  function plan(text, cards = store.all('skills')) {
    const seen = new Map(), names = new Map(), pairs = [], all = []; for (const c of cards) { const k = key(c), old = seen.get(k) ?? names.get(slug(c.name)); if (old) { pairs.push([old, c]); continue; } seen.set(k, c); names.set(slug(c.name), c); }
    const got = new Map(); let twice = 0; for (const p of parse(text)) { const k = slug(p.name), was = got.get(k); if (was) { twice++; if (p.desc.length > was.desc.length) was.desc = p.desc; was.group ||= p.group; } else got.set(k, { ...p }); }
    const fresh = [...got.values()], kin = f => cards.find(c => head(c.code) && head(c.code) == head(f.name) && c.group?.trim()) ?? cards.find(c => word(f.desc) && c.group?.trim() && (word(c.name) == word(f.desc) || c.group.trim().startsWith(word(f.desc))));
    for (const f of fresh) {
      const code = /^[\w-]+$/.test(f.name) && /[a-z]/i.test(f.name) ? f.name : '', old = seen.get(slug(f.name)) ?? names.get(slug(f.name)), w = word(f.desc), h = head(f.name), mates = (fn, v) => v && fresh.filter(x => fn(x) == v).length > 1;
      const group = f.group || kin(f)?.group.trim() || (mates(x => head(x.name), h) ? (w && fresh.filter(x => head(x.name) == h && word(x.desc) == w).length > 1 ? w : h) : mates(x => word(x.desc), w) ? w : '') || '그 밖';
      if (old) { const fill = { ...(!old.when && f.desc ? { when: f.desc.slice(0, 200) } : {}), ...(!old.code && code ? { code } : {}), ...(!old.group?.trim() && group != '그 밖' ? { group: group.slice(0, 20) } : {}) }; all.push({ kind: Object.keys(fill).length ? 'fill' : 'same', id: old.id, name: old.name, group: old.group, fill }); }
      else all.push({ kind: 'new', name: f.name.slice(0, 60), group: group.slice(0, 20), data: { name: f.name.slice(0, 60), group: group.slice(0, 20), when: f.desc.slice(0, 200), need: '', out: '', say: '', note: f.desc.length > 200 ? f.desc.slice(0, 1000) : '', ...(code ? { code } : {}) } });
    }
    return { rows: all, pairs, twice };
  }
  function apply(p) { // returns how to take it all back
    const was = new Map(), keep = id => { if (!was.has(id)) was.set(id, store.get('skills', id) ?? null); };
    p.rows.forEach((r, i) => { if (r.kind == 'new') { const id = store.add('skills', { ...r.data, at: Date.now() + i }); if (id) was.set(id, null); } else if (r.kind == 'fill') { keep(r.id); store.edit('skills', r.id, r.fill); } });
    for (const [a, b] of p.pairs) { keep(a.id); keep(b.id); const now = store.get('skills', a.id), fill = Object.fromEntries(Object.entries(store.get('skills', b.id)).filter(([k, v]) => v && !now[k])); store.edit('skills', a.id, fill); store.del('skills', b.id); }
    return () => { for (const [id, data] of was) data ? store.set('skills', id, data) : store.del('skills', id); };
  }
  return { PROVIDERS, META, defaultEnd, estimateCost, recordUsage, bill, allBills, save, money, newsOf, news, answers, parse, plan, apply };
})();
