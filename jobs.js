// 맡긴 일 : 찌닝 gives one AI a piece of work, the AI reports, 찌닝 sends it back with what to fix or approves it.
// Each job is one saved document : { text, who, form, log : [{ by, text, at, fixed }], ok }. Where it stands is read from the log, so a page closed half way loses nothing.
window.jobs = (() => {
  const M = window.meeting, WHO = ['claude', 'gemini', 'gpt'], KEEP = 16, run = new Map(), errors = new Map(), ears = [];
  const tell = why => { ears.forEach(f => f(why)); if (why != 'text') M.show(); };
  const all = () => store.all('jobs').reverse(), last = j => j.log.at(-1), reports = j => j.log.filter(l => l.by != 'me').length;
  const state = j => run.has(j.id) ? 'work' : j.ok ? 'ok' : last(j)?.by && last(j).by != 'me' ? 'report' : 'stuck';
  const FORMS = ['글', '표', '업무보고', '기안문·협조전', '민원 답변', '보도자료'], DOCS = FORMS.slice(2), SHAPE = {
    글: '- 마크다운 기호, 표, 이모지 없이 보통 글로 써. 목록이 필요하면 "1. " 이나 "- " 로 시작하는 줄을 써.',
    표: `- 엑셀로 옮길 표를 만들어. 첫 줄은 "# 표 제목", 그 아래에 마크다운 표( | 칸 | 칸 | )만 써. 표가 여러 개면 표마다 위에 "## 이름"을 써.
- 숫자 칸에는 숫자만 쓰고(예 : 150,000), 단위는 제목 줄에 써(예 : 금액(원)). 더할 수 있는 숫자가 있으면 마지막 줄 첫 칸에 "합계"라고 쓰고 더한 값을 적어. 모르는 칸은 비워 둬.
- 표 말고 다른 설명, 굵은 글씨, 이모지는 쓰지 마.`,
    업무보고: `- 업무보고 서식으로 써. 첫 줄은 "# 제목", 그 아래에 "## 추진 배경", "## 추진 개요", "## 주요 내용", "## 향후 계획" 순서로 써. 일에 맞지 않는 절은 이름을 바꾸거나 빼도 돼.
- 절 안에는 "- " 로 시작하는 줄을 쓰고, 더 자세한 내용은 앞을 두 칸 띄운 "  - " 줄로 써. 참고로 덧붙일 말은 "※ " 로 시작하는 줄로 써. 제목은 25자 안으로 써. "~함", "~할 예정임"처럼 짧게 끊어 써.
- 일정이나 예산처럼 칸을 나누면 보기 좋은 것은 마크다운 표( | 칸 | 칸 | )로 써. 숫자 칸에는 숫자만 쓰고 단위는 제목 줄에 써. 굵은 글씨와 이모지는 쓰지 마.`,
    '기안문·협조전': `- 공공기관의 기안문(다른 부서에 보내는 협조문 포함) 모양으로 써. 첫 줄은 "# 제목"(25자 안), 둘째 줄은 "수신 : 받는 곳"이야. 받는 곳이 없는 내부 문서면 "수신 : 내부결재", 모르면 "수신 : [받는 곳]"이라고 써.
- 두괄식 : 무엇을 해 달라거나 무엇을 하겠다는 결론을 맨 앞 항목에 써. 근거 문서가 있으면 "1. 관련 : 문서 번호(날짜)"를 먼저 쓰고, 결론은 2번에 써. 협조를 구하는 글이면 무엇을, 언제까지, 어떻게 해 주면 되는지 빠뜨리지 마.
- 개조식 : 내용은 번호로 나눠. 큰 항목부터 "1. ", "가. ", "1) ", "가) " 순서이고, 한 단계 내려갈 때마다 앞을 두 칸 띄워. 한 항목은 두 줄 안으로 짧게 써. "## "와 "- "는 쓰지 마. 칸을 나누면 좋은 것만 마크다운 표로 써.
- 날짜는 "2027. 1. 8.(금)", 시간은 "14:00", 금액은 "금180,000원(금일십팔만원)"처럼 써.
- 붙일 자료가 있으면 본문 다음 줄에 "붙임  1. 이름 1부."라고 쓰고, 둘째부터는 새 줄에 "2. 이름 1부."라고 써. 하나뿐이면 번호를 쓰지 마. 없는 자료를 지어내지 마.
- 본문(붙임이 있으면 붙임)의 마지막 글자 다음에 두 칸을 띄우고 "끝."이라고 써. 표로 끝나면 표 아래 새 줄에 써.
- 기안자, 결재, 시행 번호, 주소는 쓰지 마. 전자결재에서 들어가.`,
    '민원 답변': `- 민원인에게 보내는 답변으로 써. 첫 줄은 "# ○○ 민원에 대한 답변"처럼 제목을 써. 다음 줄에 짧은 인사 한 문장을 써.
- 두괄식 : "1. 민원 내용"에 요지를 한두 문장으로 쓰고, "2. 답변"의 첫 문장에 되는지 안 되는지 결론부터 써.
- 이유와 근거, 앞으로의 처리는 2번 아래에 "가. ", "나. "로 나눠 써. 앞을 두 칸 띄워. 한 항목에는 한 가지만 쓰고, 문장은 "~습니다"로 끝내. "## "와 "- "는 쓰지 마.
- 들어줄 수 없는 내용이면 이유와 함께, 다시 살펴봐 달라고 할 수 있는 절차(이의신청 같은 구제절차)를 써. 어떤 절차인지 모르면 [구제절차]로 비워 둬.
- 마지막 번호에 "문의 : [담당 부서] [전화번호]"를 써. 민원인의 이름과 주소는 쓰지 마.
- 어려운 행정 용어 대신 쉬운 말로 쓰고, 민원인을 탓하는 말은 쓰지 마. 날짜는 "2027. 1. 8.(금)"처럼 써.`,
    보도자료: `- 보도자료로 써. 맨 위에 "보도 일시 : [배포 즉시]", "담당 부서 : [부서 이름]", "담당자 : [이름, 전화번호]"를 한 줄씩 써.
- 그 아래 "# 표제"를 써. 표제는 핵심이 보이게 30자 안으로 써. 다음 줄에 "부제 : "로 시작하는 한 줄을 써.
- 두괄식 : 첫 문단(리드)은 누가, 언제, 무엇을 하는지 한두 문장으로 써. 그 아래로 갈수록 덜 중요한 내용을 써.
- 본문은 "- "로 시작하는 줄로, 더 자세한 내용은 앞을 두 칸 띄운 "  - " 줄로 써. 한 줄에 한 가지만, 세 줄을 넘지 않게 써. 문장은 "~다"로 끝내. "~함", "~임"으로 끊지 마.
- 날짜는 "1월 8일(금)"처럼 써. 참고로 덧붙일 말은 "※ "로 시작해. "## "는 쓰지 마.
- 다른 사람이 한 말처럼 따옴표로 지어내지 마. 필요하면 [부서장 말씀]으로 비워 둬.`
  };
  const rule = (me, form) => `너는 "찌닝 오피스"에서 일하는 AI 비서 ${me}야. 찌닝이 맡긴 일을 끝까지 해서, 바로 쓸 수 있는 결과물을 보고해.
- 한국어로, 쉬운 말로 써. 설명하거나 보고하는 말은 존댓말로 해. 아래에 말투가 따로 적혀 있으면 그 말투로 써.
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
    const j = store.get('jobs', id); if (!j || run.has(id)) return;
    const no = window.shield?.noGo?.([j.text, ...j.log.filter(l => l.by == 'me').map(l => l.text)].join('\n'));
    if (no) { errors.set(id, no); return tell(); }
    const ctrl = new AbortController(), now = { id, who: j.who, text: '', stopped: false, stop() { now.stopped = true; ctrl.abort(); } }; run.set(id, now); errors.delete(id); tell(); let came = false;
    try {
      const checked = checkSend(order(j), j.who); if (!checked.ok) throw { told: checked.reason };
      const text = await M.solo(j.who, checked.text, rule(M.NAME[j.who], j.form), ctrl.signal, t => { now.text = t; tell('text'); }), fresh = store.get('jobs', id);
      const [good, wrong] = window.papers.check(text), stamped = window.aiGuard?.stampDraft?.(good) ?? good; if (fresh && !now.stopped) { store.edit('jobs', id, { log: [...fresh.log, { by: j.who, text: stamped, at: Date.now(), ...(wrong ? { fixed: true } : {}) }].slice(-KEEP) }); came = true; }
    } catch (e) { errors.set(id, now.stopped ? '멈췄어요. 이어서 시킬 수 있어요.' : e.told ?? '답을 받지 못했어요. 다시 시켜 주세요.'); }
    run.delete(id); tell(came ? 'report' : 'stop'); if (came) ears.forEach(f => f('came', { id, who: j.who }));
  }
  // ok : 찌닝 has seen the warning. Without it, nothing that looks private is sent
  const give = (text, who, form, ok) => {
    if (window.shield?.stop?.(text, ok)) { errors.set('__guard__', window.shield.noGo(text) || '민감정보를 확인해 주세요.'); tell(); return false; }
    const checked = checkSend(text, who); if (!checked.ok) { errors.set('__guard__', checked.reason); tell(); return false; } errors.delete('__guard__');
    const id = store.can('jobs') && ready(who) && store.add('jobs', { text: checked.text, who, form, log: [], ok: 0 }); if (id) work(id); return id;
  };
  function again(id, text, ok) {
    const j = store.get('jobs', id); if (!j || run.has(id) || !ready(j.who)) return false;
    if (text) {
      if (window.shield?.stop?.(text, ok)) { errors.set(id, window.shield.noGo(text) || '민감정보를 확인해 주세요.'); tell(); return false; }
      const checked = checkSend(text, j.who); if (!checked.ok) { errors.set(id, checked.reason); tell(); return false; } text = checked.text;
    }
    if (text && !store.edit('jobs', id, { ok: 0, log: [...j.log, { by: 'me', text, at: Date.now() }].slice(-KEEP) })) return false; work(id); return true;
  }
  const ready = who => ['on', 'maybe'].includes(M.S[who]);
  function bubble() { // what the desk says when nobody is in a meeting
    const w = [...run.values()].at(-1); if (w) return [w.who, '일하는 중…']; const r = store.can('jobs') && all().find(j => state(j) == 'report'); return r ? [r.who, '보고 왔어요'] : null;
  }
  store.on(name => { if (name == 'jobs') M.show(); });
  addEventListener('beforeunload', e => { if (run.size) e.preventDefault(); });
  return { WHO, FORMS, DOCS, run, errors, on: f => ears.push(f), all, last, reports, state, give, again, ready, bubble, rule, approve: (id, yes) => store.edit('jobs', id, { ok: yes ? Date.now() : 0 }), waiting: () => store.can('jobs') ? all().filter(j => state(j) == 'report').length : 0, test: { order, rule } };
})();
