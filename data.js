// Schedules and ticket rules. Checked 2026-12-28; nothing here updates by itself.
window.facts = (() => {
  // 안양 정관장, all regular season games as of 2026-12-28 : month day hour minute, Home or Away, opponent, then our score and theirs once played. https://www.kbl.or.kr/match/schedule
  const DAY = 864e5, GAMES = '10031630H현대모비스:88:85 10051630A한국가스공사:86:80 10091630A삼성:58:66 10111400HLG:88:65 10131900H소노:85:81 10171400HKT:89:69 10181630HKCC:81:74 10201900ASK:76:84 10251400HDB:93:95 10311400HKT:90:92 11021900A한국가스공사:77:71 11061900HSK:83:79 11081400A현대모비스:91:85 11141630A삼성:87:80 11171900ADB:82:77 11191900HKCC:86:82 12031900ALG:79:82 12051400A소노:91:68 12081900H현대모비스:86:70 12121400H소노:81:76 12131400ASK:64:69 12161900AKCC:80:90 12201400H한국가스공사:92:99 12241900AKT:85:70 12261400ADB:76:71 12291900HLG 12312130H삼성 01041900AKCC 01101400HDB 01141900HSK 01161400ALG 01211900H한국가스공사 01231400A소노 01241400AKT 01261900H삼성 02041900A현대모비스 02061400ADB 02081400H소노 02131400HKT 02151900ASK 02171900H현대모비스 03051900A한국가스공사 03071400HLG 03091900A삼성 03131400HKCC 03161900A현대모비스 03201400AKCC 03221900HSK 03241900H삼성 03271400AKT 03281630HDB 04041400ALG 04081900H한국가스공사 04111400A소노'.split(' ').map(s => { const m = +s.slice(0, 2), at = new Date(m > 9 ? 2026 : 2027, m - 1, +s.slice(2, 4), +s.slice(4, 6), +s.slice(6, 8)); const [vs, us, them] = s.slice(9).split(':'); return { at, home: s[8] == 'H', vs, us: +us, them: +them }; });
  const day = d => `${d.getMonth() + 1}/${d.getDate()}(${'일월화수목금토'[d.getDay()]})`, clock = d => d.getHours() + ':' + String(d.getMinutes()).padStart(2, '0');
  const opens = (g, tier) => { const d = new Date(g.at.getTime()); d.setDate(d.getDate() - { 블랙: 7, 일반: 5 }[tier]); d.setHours(15, 0); return d; };
  const left = d => { const a = new Date(), n = Math.round((new Date(d).setHours(0, 0, 0, 0) - a.setHours(0, 0, 0, 0)) / DAY); return n ? n + '일 뒤' : '오늘'; };
  // ticket opening rules : club, general sale, early sale (only where 찌닝 needs it)
  const SALES = {
    농구: [['정관장', '5일 전 15시', '블랙 7일 전 15시'], ['소노', '7일 전 10시'], ['삼성', '5일 전 11시'], ['SK', '5일 전 11시'], ['DB', '5일 전 12시'], ['한국가스공사', '5일 전 13시'], ['현대모비스', '5일 전 14시'], ['LG', '5일 전 15시'], ['KT', '5일 전 15시'], ['KCC', '4일 전 12시']],
    야구: [['KIA', '7일 전 11시', '시즌권 8일 전 10시, 얼리 멤버십 8일 전 10시 30분'], ['LG', '7일 전 11시', '장기회원 9일 전 14시, 회원 8일 전 14시'], ['두산', '7일 전 11시', '베어스클럽, 두린이클럽 7일 전 10시'], ['키움', '7일 전 14시', '시즌권 7일 전 11시, 멤버십 7일 전 12시'], ['SSG', '5일 전 11시', '랜디, 배티 7일 전 11시, 푸리 6일 전 11시'], ['KT', '7일 전 16시', '시즌권 7일 전 13시, 매직멤버, 빅또리 7일 전 14시'], ['롯데', '14일 전 14시', '시즌권, 멤버십 14일 전 10시'], ['삼성', '시리즈 첫 경기 7일 전 11시'], ['한화', '7일 전 11시'], ['NC', '7일 전 또는 6일 전 11시']]
  };
  // where each club sells its home games. 농구 : the ticket pages kbl.or.kr itself links to. 야구 : ticketlink and NOL as listed in https://kbthink.com/life/card/kbo-2026.html, and club sites as linked from koreabaseball.com
  const kbl = team => `https://${team}.kbl.or.kr/ticket/regular`, ticketlink = 'https://www.ticketlink.co.kr/sports', nol = 'https://nol.yanolja.com/ticket';
  const SHOPS = {
    농구: { 정관장: kbl('kgc'), 소노: kbl('skygunners'), 삼성: kbl('thunders'), SK: kbl('knights'), DB: kbl('promy'), 한국가스공사: kbl('pegasus'), 현대모비스: kbl('phoebus'), LG: kbl('sakers'), KT: kbl('sonicboom'), KCC: kbl('egis') },
    야구: { KIA: ticketlink, LG: ticketlink, 두산: nol, 키움: nol, SSG: 'http://www.ssglanders.com', KT: ticketlink, 롯데: 'http://www.giantsclub.com/html/', 삼성: ticketlink, 한화: ticketlink, NC: 'https://www.ncdinos.com/' }
  };
  const KIA = [['3/20~21', '키움', '홈'], ['3/23~25', 'NC', '홈'], ['3/26~28', '두산', '잠실'], ['3/30~4/1', 'SSG', '문학'], ['4/6~8', '삼성', '홈'], ['4/9~11', 'LG', '잠실'], ['5/4~6', 'NC', '창원']];
  // where each assistant lives. 버드 and 피클 have no web version yet, so an Android phone goes to the app's store page, which has the button that opens it
  const phone = /Android/i.test(navigator.userAgent), store = id => 'https://play.google.com/store/apps/details?id=' + id;
  const HOMES = { claude: 'https://claude.ai/new', gemini: 'https://gemini.google.com/app', gpt: 'https://chatgpt.com/', bird: phone ? store('com.naver.nep') : 'https://ebird.ai/about/', pickle: phone ? store('com.pickle.client') : 'https://pickle.com/ko' };
  return { GAMES, SALES, SHOPS, KIA, HOMES, day, clock, opens, left };
})();
