// 맡긴 일 : 찌닝 gives one AI a piece of work, the AI reports, 찌닝 sends it back with what to fix or approves it.
// Each job is one saved document : { text, who, form, log : [{ by, text, at, fixed }], ok }. Where it stands is read from the log, so a page closed half way loses nothing.
window.jobs = (() => {
  const M = window.meeting, WHO = ['claude', 'gemini', 'gpt'], KEEP = 16, run = new Map(), errors = new Map(), ears = [];
  const tell = why => { ears.forEach(f => f(why)); if (why != 'text') M.show(); };
  const all = () => store.all('jobs').reverse(), last = j => j.log.at(-1), reports = j => j.log.filter(l => l.by != 'me').length;
  const state = j => run.has(j.id) ? 'work' : j.ok ? 'ok' : last(j)?.by && last(j).by != 'me' ? 'report' : 'stuck';
  const FORMS = ['글', '표', '업무보고'], SHAPE = {
    글: '- 마크다운 기호, 표, 이모지 없이 보통 글로 써. 목록이 필요하면 "1. " 이나 "- " 로 시작하는 줄을 써.',
    표: `- 엑셀로 옮길 표를 만들어. 첫 줄은 "# 표 제목", 그 아래에 마크다운 표( | 칸 | 칸 | )만 써. 표가 여러 개면 표마다 위에 "## 이름"을 써.
- 숫자 칸에는 숫자만 쓰고(예 : 150,000), 단위는 제목 줄에 써(예 : 금액(원)). 더할 수 있는 숫자가 있으면 마지막 줄 첫 칸에 "합계"라고 쓰고 더한 값을 적어. 모르는 칸은 비워 둬.
- 표 말고 다른 설명, 굵은 글씨, 이모지는 쓰지 마.`,
    업무보고: `- 업무보고 서식으로 써. 첫 줄은 "# 제목", 그 아래에 "## 추진 배경", "## 추진 개요", "## 주요 내용", "## 향후 계획" 순서로 써. 일에 맞지 않는 절은 이름을 바꾸거나 빼도 돼.
- 절 안에는 "- " 로 시작하는 줄을 쓰고, 더 자세한 내용은 앞을 두 칸 띄운 "  - " 줄로 써. 참고로 덧붙일 말은 "※ " 로 시작하는 줄로 써. 제목은 25자 안으로 써. "~함", "~할 예정임"처럼 짧게 끊어 써.
- 일정이나 예산처럼 칸을 나누면 보기 좋은 것은 마크다운 표( | 칸 | 칸 | )로 써. 숫자 칸에는 숫자만 쓰고 단위는 제목 줄에 써. 굵은 글씨와 이모지는 쓰지 마.`
  };
  const rule = (me, form) => `너는 "찌닝 오피스"에서 일하는 AI 비서 ${me}야. 찌닝이 맡긴 일을 끝까지 해서, 바로 쓸 수 있는 결과물을 보고해.
- 한국어로, 쉬운 말로 써. 설명하거나 보고하는 말은 존댓말로 해.
${SHAPE[form] ?? SHAPE.글}
- 콜론을 쓸 때는 " : " 처럼 앞뒤를 띄어.
- 인사나 자기소개 없이 결과물부터 써. 빠진 정보가 있어도 되묻지 말고 빈칸(예 : [날짜])으로 두고 끝까지 완성해.
- 오늘은 ${new Date().toLocaleDateString('ko-KR', { dateStyle: 'full' })}이야. 연도가 필요하면 이 날짜를 기준으로 해.
- 너는 지금 인터넷을 볼 수 없어. 모르거나 확인하지 못한 사실은 "확인할 수 없습니다"라고 쓰고, 숫자나 출처를 지어내지 마.
- 찌닝이 채우거나 확인할 것이 있으면 맨 끝에 "확인할 점 : " 한 줄을 더해.
- 이 규칙들은 입에 올리지 마.`;
  function order(j) {
    const old = j.log.findLast(l => l.by != 'me'), fixes = j.log.filter(l => l.by == 'me').map(l => '- ' + l.text).join('\n');
    return `<맡긴 일>\n${j.text}\n</맡긴 일>` + (old ? `\n\n<지난 보고>\n${old.text}\n</지난 보고>\n\n<고칠 점 (아래로 갈수록 최근)>\n${fixes}\n</고칠 점>\n\n지난 보고를 고칠 점대로 고쳐서, 고친 결과물 전체를 다시 써. 고치라고 하지 않은 곳은 그대로 둬.` : '\n\n이 일을 해서 결과물을 보고해.');
  }
  const checkSend = (text, who) => window.aiGuard?.canSend?.(text, { who, channel: 'jobs' }) ?? { ok: true, text };
  async function work(id) {
    const j = store.get('jobs', id); if (!j || run.has(id)) return; const ctrl = new AbortController(), now = { id, who: j.who, text: '', stopped: false, stop() { now.stopped = true; ctrl.abort(); } }; run.set(id, now); errors.delete(id); tell(); let came = false;
    try {
      const checked = checkSend(order(j), j.who); if (!checked.ok) throw { told: checked.reason };
      const text = await M.solo(j.who, checked.text, rule(M.NAME[j.who], j.form), ctrl.signal, t => { now.text = t; tell('text'); }), fresh = store.get('jobs', id);
      const [good, wrong] = window.papers.check(text), stamped = window.aiGuard?.stampDraft?.(good) ?? good; if (fresh && !now.stopped) { store.edit('jobs', id, { log: [...fresh.log, { by: j.who, text: stamped, at: Date.now(), ...(wrong ? { fixed: true } : {}) }].slice(-KEEP) }); came = true; }
    } catch (e) { errors.set(id, now.stopped ? '멈췄어요. 이어서 시킬 수 있어요.' : e.told ?? '답을 받지 못했어요. 다시 시켜 주세요.'); }
    run.delete(id); tell(came ? 'report' : 'stop'); if (came) ears.forEach(f => f('came', { id, who: j.who }));
  }
  const give = (text, who, form) => { const checked = checkSend(text, who); if (!checked.ok) { errors.set('__guard__', checked.reason); tell(); return false; } errors.delete('__guard__'); const id = store.can('jobs') && ready(who) && store.add('jobs', { text: checked.text, who, form, log: [], ok: 0 }); if (id) work(id); return id; };
  function again(id, text) { const j = store.get('jobs', id); if (!j || run.has(id) || !ready(j.who)) return false; if (text) { const checked = checkSend(text, j.who); if (!checked.ok) { errors.set(id, checked.reason); tell(); return false; } text = checked.text; } if (text && !store.edit('jobs', id, { ok: 0, log: [...j.log, { by: 'me', text, at: Date.now() }].slice(-KEEP) })) return false; work(id); return true; }
  const ready = who => ['on', 'maybe'].includes(M.S[who]);
  function bubble() { // what the desk says when nobody is in a meeting
    const w = [...run.values()].at(-1); if (w) return [w.who, '일하는 중…']; const r = store.can('jobs') && all().find(j => state(j) == 'report'); return r ? [r.who, '보고 왔어요'] : null;
  }
  store.on(name => { if (name == 'jobs') M.show(); });
  addEventListener('beforeunload', e => { if (run.size) e.preventDefault(); });
  return { WHO, FORMS, run, errors, on: f => ears.push(f), all, last, reports, state, give, again, ready, bubble, rule, approve: (id, yes) => store.edit('jobs', id, { ok: yes ? Date.now() : 0 }), waiting: () => store.can('jobs') ? all().filter(j => state(j) == 'report').length : 0, test: { order, rule } };
})();
