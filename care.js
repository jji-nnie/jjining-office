// 비서 관리 : what is left of the prepaid 챗GPT money, when it runs out of date, and sorting a pasted list of skills.
// Nothing here talks to an AI or a server. The numbers are what 찌닝 typed; the page cannot see the real balance.
window.care = (() => {
  const store = window.store, DAY = 864e5, day0 = d => new Date(d.getFullYear(), d.getMonth(), d.getDate()), ymd = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
  // ---- money. home/bill = { charges : [{ id, date, usd }], checks : [{ at, usd }], low, empty }
  const bill = () => { const b = store.can('home') && store.get('home', 'bill') || {}; return { charges: b.charges ?? [], checks: b.checks ?? [], low: b.low ?? 2, empty: b.empty ?? 0 }; };
  const save = part => store.can('home') && store.set('home', 'bill', { ...bill(), ...part });
  // OpenAI : "Purchased credits expire after one year." help.openai.com/en/articles/8264778
  const ends = c => { const d = ymd(c.date), e = new Date(d.getFullYear() + 1, d.getMonth(), d.getDate()); if (e.getMonth() != d.getMonth()) e.setDate(0); return e; };
  const daysTo = d => Math.round((day0(d) - day0(new Date())) / DAY);
  // what one answer costs when nothing better is known : a generous guess. gpt-6-luna is $0.10 per million tokens in and $0.50 out (developers.openai.com/docs/pricing), and 찌닝's answers so far came to less than this
  const EACH = .001;
  // how many times 챗GPT has answered in the office between two moments
  function answers(from, to = Infinity) {
    const hit = t => t > from && t <= to; let n = 0; if (!store.can('meetings') || !store.can('jobs') || !store.can('team')) return 0;
    for (const m of store.all('meetings')) if (hit(m.at)) n += (m.turns ?? []).filter(t => t.who == 'gpt').length;
    for (const j of store.all('jobs')) n += (j.log ?? []).filter(l => l.by == 'gpt' && hit(l.at)).length;
    for (const j of store.all('team')) if (hit(j.at)) n += (j.roles ?? []).filter((r, i) => r.who == 'gpt' && j.got?.[i]).length + (j.review?.who == 'gpt' ? 1 : 0);
    return n;
  }
  function money() {
    const b = bill(), now = b.checks.at(-1), before = b.checks.filter(k => !k.est && k != now).at(-1), made = c => new Date(c.at).toDateString() == ymd(c.date).toDateString() ? c.at : +ymd(c.date), put = (from, to) => b.charges.filter(c => made(c) > from && made(c) <= to).reduce((a, c) => a + c.usd, 0), total = b.charges.reduce((a, c) => a + c.usd, 0);
    const lots = b.charges.map(c => ({ ...c, end: ends(c), days: daysTo(ends(c)) })).sort((a, z) => a.end - z.end), out = { ...b, lots, total, left: null, sure: false, since: 0, more: null };
    if (now) {
      out.at = now.at; out.since = answers(now.at); const fresh = put(now.at, Infinity), used = before && !now.est ? before.usd + put(before.at, now.at) - now.usd : 0, times = before && !now.est ? answers(before.at, now.at) : 0, known = used > 0 && times > 0, each = known ? used / times : EACH;
      out.left = Math.max(0, now.usd + fresh - each * out.since); out.sure = !out.since && !now.est; out.est = !!now.est; out.known = known; if (known) out.more = Math.floor(out.left / each);
    }
    const last = Math.max(0, now?.at ?? 0, ...b.charges.map(c => c.at)); out.dry = b.empty > last; return out;
  }
  // the one thing to say on the wall. kind : bad, warn or nothing
  function news() {
    const m = money(), near = m.left === 0 ? null : m.lots.find(c => c.days >= 0 && c.days <= 30);
    if (m.dry) return { kind: 'bad', short: '충전 필요', text: '챗GPT가 충전한 돈이 없거나 다 썼다고 답했어요.' };
    if (m.left != null && m.left <= m.low) return { kind: 'bad', short: '잔액 부족', text: `챗GPT에 남은 돈이 ${m.sure ? '' : '약 '}$${m.left.toFixed(2)}예요.` };
    if (near) return { kind: 'warn', short: near.days ? `만료 D-${near.days}` : '오늘 만료', text: `챗GPT 충전금 $${near.usd}의 만료일까지 ${near.days}일 남았어요.` }; return null;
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
  // what a pasted text would do to the cards : new ones, ones already there (only empty places are filled), and cards written twice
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
  return { bill, save, money, news, parse, plan, apply };
})();
