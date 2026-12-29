// "코드 내려받기" : reads this page's own files as they are right now and hands them over as one zip, so the copy is always the latest.
(() => {
  const FILES = ['index.html', 'data.js', 'store.js', 'meeting.js', 'jobs.js', 'team.js', 'papers.js', 'hwpx.js', 'pdf.js', 'nanum.ttf', 'nanum-bold.ttf', 'hanja.ttf', 'report-text.woff', 'report-title.woff', 'panels.js', 'office.js', 'code.js', ...['room', 'table', 'ladder', 'tig', 'red', 'jjining', 'jjining-step1', 'jjining-step2', 'jjining-climb1', 'jjining-climb2', 'claude', 'gemini', 'gpt', 'bird', 'pickle'].map(n => n + '.png')];
  const README = day => `찌닝 오피스 코드 (${day}에 내려받음)

index.html  : 화면의 뼈대와 색, 글꼴
data.js     : 야구와 농구 일정, 예매 시간, 비서들의 주소
store.js    : 할 일, 메모 저장하기
meeting.js  : AI 회의 (비서들에게 하는 부탁, 말하는 순서, 노션 회의록)
jobs.js     : 맡긴 일 (비서에게 하는 부탁, 보고, 승인)
team.js     : 함께 만들기 (역할 나누기, 합치기, 검토)
papers.js   : 보고를 엑셀, PDF, 한글 파일로 만들기
hwpx.js     : 한글 파일을 만드는 도구 KORDOC (남이 만든 무료 도구, 고치지 않아요)
pdf.js      : PDF 를 만드는 도구 pdf-lib (남이 만든 무료 도구, 고치지 않아요)
nanum*.ttf  : PDF 에 넣는 나눔고딕 글꼴 (네이버, 무료 글꼴. SIL Open Font License 1.1)
hanja.ttf   : PDF 에 한자와 ①, ㎡ 를 넣는 글꼴 (구글 Noto Sans KR 의 일부, 같은 무료 조건)
report-*.woff : 업무보고 PDF 의 글꼴 (경기천년바탕, 경기천년제목. 무료 글꼴, 파는 것은 안 돼요)
panels.js   : 아래에서 올라오는 창 (할 일, 내 스킬, 회의, 책, 농구)
office.js   : 방 그림, 찌닝이 걷기, 시계
code.js     : 이 묶음을 만드는 버튼
*.png       : 방과 캐릭터 그림

메모장으로 열어 고치고 index.html 을 더블클릭하면 바뀐 모습이 보여요.
PC에서 열면 저장과 AI 회의는 되지 않고, 여기서 고쳐도 진짜 오피스는 바뀌지 않아요.
열쇠나 암호는 들어 있지 않아요.
`.replace(/\n/g, '\r\n');
  const CRC = Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? n >>> 1 ^ 0xedb88320 : n >>> 1; return n >>> 0; });
  const crc = a => { let c = -1; for (const b of a) c = c >>> 8 ^ CRC[(c ^ b) & 255]; return ~c >>> 0; };
  function zip(files) { // plain zip without compression. Names are written as UTF-8
    const d = new Date(), time = d.getHours() << 11 | d.getMinutes() << 5 | d.getSeconds() >> 1, date = d.getFullYear() - 1980 << 9 | d.getMonth() + 1 << 5 | d.getDate(), out = [], list = []; let at = 0;
    for (const [name, data] of files) {
      const n = new TextEncoder().encode(name), h = new DataView(new ArrayBuffer(26)); [[0, 20], [2, 0x800], [4, 0], [6, time], [8, date]].forEach(([i, v]) => h.setUint16(i, v, true)); h.setUint32(10, crc(data), true); h.setUint32(14, data.length, true); h.setUint32(18, data.length, true); h.setUint16(22, n.length, true);
      const c = new DataView(new ArrayBuffer(20)); c.setUint32(16, at, true); // comment, disk and attributes stay 0, then where the file starts
      out.push(new Uint8Array([80, 75, 3, 4]), h.buffer, n, data); list.push(new Uint8Array([80, 75, 1, 2, 20, 0]), h.buffer, c.buffer.slice(6), n); at += 30 + n.length + data.length;
    }
    const size = list.reduce((s, x) => s + x.byteLength, 0), e = new DataView(new ArrayBuffer(18)); e.setUint16(4, files.length, true); e.setUint16(6, files.length, true); e.setUint32(8, size, true); e.setUint32(12, at, true);
    return new Blob([...out, ...list, new Uint8Array([80, 75, 5, 6]), e.buffer]);
  }
  // claude.ai puts its own long script right after <head> when it shows the page. Only our part goes into the copy
  const own = t => { const at = t.lastIndexOf('<meta charset="utf-8"><meta name="viewport"'); if (at < 0) throw new Error('index.html'); return new TextEncoder().encode('<!DOCTYPE html>\n<html lang="ko"><head>' + t.slice(at)); };
  async function pack() {
    const files = await Promise.all(FILES.map(async f => { const r = await fetch('./' + f, { cache: 'no-store' }); if (!r.ok) throw new Error(f); return ['찌닝오피스-코드/' + f, f == 'index.html' ? own(await r.text()) : new Uint8Array(await r.arrayBuffer())]; }));
    const d = new Date(), day = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    return { filename: `찌닝오피스-코드-${day}.zip`, data: zip([...files, ['찌닝오피스-코드/읽어보기.txt', new TextEncoder().encode('\ufeff' + README(day))]]) };
  }
  const b = document.getElementById('code');
  (async () => {
    const saver = await window.claude?.use?.('downloads').catch(() => null); if (!saver) return; b.hidden = false;
    b.onclick = async () => {
      b.disabled = true; b.textContent = '묶는 중…'; let told = '코드 내려받기';
      try { await saver.save(await pack()); told = '내려받았어요'; } catch (e) { told = e?.code == 'declined' ? '코드 내려받기' : e?.code == 'host_unavailable' ? 'PC에서 눌러 주세요' : e?.code == 'rate_limited' ? '잠시 뒤에 다시 눌러 주세요' : '받지 못했어요. 다시 누르기'; }
      b.textContent = told; b.disabled = false; setTimeout(() => { b.textContent = '코드 내려받기'; }, 4000);
    };
  })();
  window.code = { pack, zip };
})();
