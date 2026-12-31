// Schedules and ticket rules. Checked 2026-12-28~30; nothing here updates by itself.
window.facts = (() => {
  // 안양 정관장, all regular season games as of 2026-12-28 : month day hour minute, Home or Away, opponent, then our score and theirs once played. https://www.kbl.or.kr/match/schedule
  const DAY = 864e5, HOOPS = '10031630H현대모비스:88:85 10051630A한국가스공사:86:80 10091630A삼성:58:66 10111400HLG:88:65 10131900H소노:85:81 10171400HKT:89:69 10181630HKCC:81:74 10201900ASK:76:84 10251400HDB:93:95 10311400HKT:90:92 11021900A한국가스공사:77:71 11061900HSK:83:79 11081400A현대모비스:91:85 11141630A삼성:87:80 11171900ADB:82:77 11191900HKCC:86:82 12031900ALG:79:82 12051400A소노:91:68 12081900H현대모비스:86:70 12121400H소노:81:76 12131400ASK:64:69 12161900AKCC:80:90 12201400H한국가스공사:92:99 12241900AKT:85:70 12261400ADB:76:71 12291900HLG 12312130H삼성 01041900AKCC 01101400HDB 01141900HSK 01161400ALG 01211900H한국가스공사 01231400A소노 01241400AKT 01261900H삼성 02041900A현대모비스 02061400ADB 02081400H소노 02131400HKT 02151900ASK 02171900H현대모비스 03051900A한국가스공사 03071400HLG 03091900A삼성 03131400HKCC 03161900A현대모비스 03201400AKCC 03221900HSK 03241900H삼성 03271400AKT 03281630HDB 04041400ALG 04081900H한국가스공사 04111400A소노'.split(' ').map(s => { const m = +s.slice(0, 2), at = new Date(m > 9 ? 2026 : 2027, m - 1, +s.slice(2, 4), +s.slice(4, 6), +s.slice(6, 8)); const [vs, us, them] = s.slice(9).split(':'); return { sport: '농구', id: 'k' + s.slice(0, 9), code: s, at, home: s[8] == 'H', vs, us: +us, them: +them }; });
  const day = d => `${d.getMonth() + 1}/${d.getDate()}(${'일월화수목금토'[d.getDay()]})`, clock = d => d.getHours() + ':' + String(d.getMinutes()).padStart(2, '0');
  const opens = (g, tier) => { const d = new Date(g.at.getTime()); d.setDate(d.getDate() - { 블랙: 7, 일반: 5 }[tier]); d.setHours(15, 0); return d; };
  const left = d => { const a = new Date(), n = Math.round((new Date(d).setHours(0, 0, 0, 0) - a.setHours(0, 0, 0, 0)) / DAY); return n ? n + '일 뒤' : '오늘'; };
  // ticket opening rules : club, general sale, early sale (only where 찌닝 needs it)
  const SALES = {
    농구: [['정관장', '5일 전 15시', '블랙 7일 전 15시'], ['소노', '7일 전 10시'], ['삼성', '5일 전 11시'], ['SK', '5일 전 11시'], ['DB', '5일 전 12시'], ['한국가스공사', '5일 전 13시'], ['현대모비스', '5일 전 14시'], ['LG', '5일 전 15시'], ['KT', '5일 전 15시'], ['KCC', '4일 전 12시']],
    야구: [['KIA', '7일 전 11시', '시즌권 8일 전 10시, 얼리 멤버십 8일 전 10시 30분'], ['LG', '7일 전 11시', '장기회원 9일 전 14시, 회원 8일 전 14시'], ['두산', '7일 전 11시', '베어스클럽, 두린이클럽 7일 전 10시'], ['키움', '7일 전 14시', '시즌권 7일 전 11시, 멤버십 7일 전 12시'], ['SSG', '5일 전 11시', '랜디, 배티 7일 전 11시, 푸리 6일 전 11시'], ['KT', '7일 전 16시', '시즌권 7일 전 13시, 매직멤버, 빅또리 7일 전 14시'], ['롯데', '14일 전 14시', '시즌권, 멤버십 14일 전 10시'], ['삼성', '시리즈 첫 경기 7일 전 11시'], ['한화', '7일 전 11시'], ['NC', '7일 전 또는 6일 전 11시', '시즌권 8일 전 11시']]
  };
  // where each club sells its home games. 농구 : each club's ticketlink page, given by 찌닝 on 2026-12-29. 야구 : ticketlink and NOL as listed in https://kbthink.com/life/card/kbo-2026.html, and club sites as linked from koreabaseball.com
  const ticketlink = 'https://www.ticketlink.co.kr/sports', nol = 'https://nol.yanolja.com/ticket';
  const seat = (product, team) => `https://facility.ticketlink.co.kr/reserve/product/${product}/schedule/sports?teamId=${team}&menuIndex=reserve`;
  const SHOPS = {
    농구: { 정관장: seat(65410, 126), 소노: seat(65417, 553), 삼성: seat(65416, 70), SK: seat(65411, 124), DB: seat(65408, 69), 한국가스공사: seat(65415, 484), 현대모비스: seat(65414, 123), LG: seat(65409, 125), KT: seat(65413, 128), KCC: seat(65412, 92) },
    야구: { KIA: ticketlink, LG: ticketlink, 두산: nol, 키움: nol, SSG: 'http://www.ssglanders.com', KT: ticketlink, 롯데: 'http://www.giantsclub.com/html/', 삼성: ticketlink, 한화: ticketlink, NC: 'https://www.ncdinos.com/' }
  };
  // where KIA plays, from the same page of KBO
  const PARKS = { 두산: '잠실', LG: '잠실', SSG: '문학', KT: '수원', 삼성: '대구', 롯데: '사직', 한화: '대전', NC: '창원', 키움: '고척' };
  // KIA, all 2027 games KBO has dated so far (to August 29), read on 2026-12-29 and again on 12-30 : month day hour minute, Home or Away, opponent. https://www.koreabaseball.com/Schedule/Schedule.aspx
  const BALLS = '03201400H키움 03211400H키움 03231830HNC 03241830HNC 03251830HNC 03261830A두산 03271700A두산 03281400A두산 03301830ASSG 03311830ASSG 04011830ASSG 04021830H롯데 04031700H롯데 04041400H롯데 04061830H삼성 04071830H삼성 04081830H삼성 04091830ALG 04101700ALG 04111400ALG 04131830AKT 04141830AKT 04151830AKT 04161830H한화 04171700H한화 04181400H한화 04201830A삼성 04211830A삼성 04221830A삼성 04231830HSSG 04241700HSSG 04251400HSSG 04271830HKT 04281830HKT 04291830HKT 04301830A한화 05011400A한화 05021400A한화 05041830ANC 05051400ANC 05061830ANC 05071830HLG 05081700HLG 05091400HLG 05111830H두산 05121830H두산 05131400H두산 05141830A키움 05151700A키움 05161400A키움 05181830A롯데 05191830A롯데 05201830A롯데 05211830H두산 05221700H두산 05231400H두산 05251830HKT 05261830HKT 05271830HKT 05281830A키움 05291700A키움 05301400A키움 06011830ALG 06021830ALG 06031830ALG 06041830HNC 06051800HNC 06061800HNC 06081830H한화 06091830H한화 06101830H한화 06111830AKT 06121800AKT 06131800AKT 06151830ASSG 06161830ASSG 06171830ASSG 06181830A두산 06191800A두산 06201800A두산 06221830H롯데 06231830H롯데 06241830H롯데 06251830H삼성 06261800H삼성 06271800H삼성 06291830A한화 06301830A한화 07011830A한화 07081830H키움 07091830H키움 07101800H키움 07111800H키움 07131830HSSG 07141830HSSG 07151830HSSG 07161830ANC 07171800ANC 07181800ANC 07201830A롯데 07211830A롯데 07221830A롯데 07231830HLG 07241800HLG 07251800HLG 07271830A삼성 07281830A삼성 07291830A삼성 07301830ASSG 07311800ASSG 08011800ASSG 08031830HNC 08041830HNC 08051830HNC 08061830A삼성 08071800A삼성 08081800A삼성 08101830HLG 08111830HLG 08121830HLG 08131830AKT 08141800AKT 08151800AKT 08171830A두산 08181830A두산 08191830A두산 08201830H한화 08211800H한화 08221800H한화 08241830A롯데 08251830A롯데 08261830A롯데 08271830H키움 08281800H키움 08291800H키움'.split(' ').map(s => ({ sport: '야구', id: 'b' + s.slice(0, 9), code: s, at: new Date(2027, +s.slice(0, 2) - 1, +s.slice(2, 4), +s.slice(4, 6), +s.slice(6, 8)), home: s[8] == 'H', vs: s.slice(9) }));
  // when each ticket sale opens, worked out from the rules in SALES. Baseball rules are the 2026 ones, so those are marked unsure. NC goes by its 시즌권 day, as 찌닝 asked : 8 days before at 11 (ncdinos.com notice 541605 of 2024; notice 541889 of 2026 : two days before the general sale)
  const tickets = () => {
    const out = [], iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    const add = (g, d, text, href, unsure, tier = '') => out.push({ id: g.id + { 블랙: 'v', 일반: '', '': '' }[tier], game: g.id, kind: g.sport == '야구' ? '야구' : g.home ? tier : '원정', date: iso(d), time: String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'), text, href, unsure });
    const general = (sport, club, first, g) => { const rule = SALES[sport].find(r => r[0] == club)[club == 'NC' ? 2 : 1], m = rule.match(/(\d+)일 전 (\d+)시/); if (!m || rule.includes('또는')) return null; const d = new Date((rule.includes('첫 경기') ? first : g).at.getTime()); d.setDate(d.getDate() - m[1]); d.setHours(+m[2], 0); return d; };
    for (const g of GAMES) if (g.home) for (const t of ['블랙', '일반']) add(g, opens(g, t), `농구 ${t} 예매, ${day(g.at)} ${g.vs}전`, SHOPS.농구.정관장, false, t); else add(g, general('농구', g.vs, g, g), `농구 예매, ${day(g.at)} ${g.vs} 원정`, SHOPS.농구[g.vs]);
    let first = null; for (const g of KIAGAMES) { if (!first || first.vs != g.vs || first.home != g.home || g.at - first.at > 4 * DAY) first = g; const club = g.home ? 'KIA' : g.vs, d = general('야구', club, first, g); if (d) add(g, d, `야구 ${club == 'NC' ? '시즌권 ' : ''}예매, ${day(g.at)} ${g.vs}${g.home ? '전' : ' 원정'}`, SHOPS.야구[club], true); }
    return out.sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));
  };
  // HOOPS and BALLS are what is written above. 찌닝's own corrections (moved or cancelled games, made in 경기 확인) are laid over them, and the ticket times follow
  const GAMES = [], KIAGAMES = [], TICKETS = [];
  let laid = '';
  function correct(list) {
    const is = JSON.stringify(list); if (is == laid) return; laid = is;
    const by = new Map(list.map(c => [c.id, c])), lay = games => games.filter(g => !by.get(g.id)?.off).map(g => { const c = by.get(g.id); return c ? { ...g, at: new Date(`${c.date}T${c.time}:00`) } : g; }).sort((a, b) => a.at - b.at);
    GAMES.splice(0, Infinity, ...lay(HOOPS)); KIAGAMES.splice(0, Infinity, ...lay(BALLS)); TICKETS.splice(0, Infinity, ...tickets());
  }
  correct([]);
  // the same game written again with its new day and hour, ready to put into this file
  const recode = (g, c) => c.off ? '' : c.date.slice(5, 7) + c.date.slice(8, 10) + c.time.replace(':', '') + g.code.slice(8);
  // public holidays of 2027 with the substitute ones (대체공휴일), from the 월력요항 of 우주항공청, 2026-06-29. Add the next year's list when it comes out
  const HOLIDAYS = Object.fromEntries('0101신정 0206설 연휴 0207설날 0208설 연휴 0209대체공휴일 0301삼일절 0501노동절 0503대체공휴일 0505어린이날 0513부처님 오신 날 0606현충일 0717제헌절 0719대체공휴일 0815광복절 0816대체공휴일 0914추석 연휴 0915추석 0916추석 연휴 1003개천절 1004대체공휴일 1009한글날 1011대체공휴일 1225성탄절 1227대체공휴일'.split(/ (?=\d{4})/).map(h => [`2027-${h.slice(0, 2)}-${h.slice(2, 4)}`, h.slice(4)]));
  // 2027 KBO opening day. https://www.etoday.co.kr/news/view/2662705 : '' once it has passed
  const OPENING = new Date(2027, 2, 20), dday = () => { const n = Math.round((OPENING - new Date().setHours(0, 0, 0, 0)) / DAY); return n < 0 ? '' : n ? 'D-' + n : 'D-DAY'; };
  // where each assistant lives. 버드 and 피클 have no web version yet, so an Android phone goes to the app's store page, which has the button that opens it
  const phone = /Android/i.test(navigator.userAgent), store = id => 'https://play.google.com/store/apps/details?id=' + id;
  const HOMES = { claude: 'https://claude.ai/new', gemini: 'https://gemini.google.com/app', gpt: 'https://chatgpt.com/', bird: phone ? store('com.naver.nep') : 'https://ebird.ai/about/', pickle: phone ? store('com.pickle.client') : 'https://pickle.com/ko', muse: 'https://muse.ai/' };
  const KIA = [['3/20~21', '키움', '홈'], ['3/23~25', 'NC', '홈'], ['3/26~28', '두산', '잠실'], ['3/30~4/1', 'SSG', '문학'], ['4/6~8', '삼성', '홈'], ['4/9~11', 'LG', '잠실'], ['5/4~6', 'NC', '창원']];
  return { HOOPS, BALLS, correct, recode, GAMES, SALES, SHOPS, PARKS, KIA, KIAGAMES, TICKETS, HOLIDAYS, HOMES, OPENING, dday, day, clock, opens, left };
})();
