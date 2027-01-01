#!/usr/bin/env node
// sw.js 버전과 최근 업데이트 이력을 읽어 version.json, public/USER_GUIDE.md, public/guide.html의
// 버전 정보·최종 수정일(KST)·사용자 눈높이 '바뀐 점' 표를 자동 현행화합니다.
// 개발자 용어(커밋 해시·코드 파일명·서버/DB·환경변수)는 사용자 매뉴얼에 노출하지 않으며,
// git이 없는 빌드 환경에서도 오류 없이 안전하게 기존 내용을 유지합니다.

import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, '..');

const SW_PATH = resolve(ROOT, 'sw.js');
const PKG_PATH = resolve(ROOT, 'package.json');
const VERSION_PATH = resolve(ROOT, 'version.json');
const MD_PATH = resolve(ROOT, 'public', 'USER_GUIDE.md');
const HTML_PATH = resolve(ROOT, 'public', 'guide.html');

function readVersionInfo() {
  let cacheName = '';
  let version = '';

  if (existsSync(SW_PATH)) {
    const swText = readFileSync(SW_PATH, 'utf8');
    const m = swText.match(/const\s+CACHE_NAME\s*=\s*['"]([^'"]+)['"]/);
    if (m) {
      cacheName = m[1].trim();
      const shortMatch = cacheName.match(/(v\d[\w.-]*)$/i);
      version = shortMatch ? shortMatch[1] : cacheName;
    }
  }

  if (!version && existsSync(PKG_PATH)) {
    try {
      const pkg = JSON.parse(readFileSync(PKG_PATH, 'utf8'));
      if (pkg.version) version = `v${pkg.version}`;
    } catch {}
  }

  if (!version) version = 'v0.0.0';
  if (!cacheName) cacheName = `jjining-office-${version}`;
  return { version, cacheName };
}

function formatKstNow() {
  const now = new Date();
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Seoul',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false
  }).formatToParts(now);
  const get = type => parts.find(p => p.type === type)?.value || '00';
  const hour = get('hour') === '24' ? '00' : get('hour');
  return `${get('year')}년 ${Number(get('month'))}월 ${Number(get('day'))}일 ${hour}:${get('minute')} (한국 시각)`;
}

// 커밋 제목을 처음 방문한 사용자도 쉽게 이해할 수 있는 일상 표현으로 바꿉니다.
function toFriendlyKorean(subject) {
  const s = String(subject || '').trim();
  const rules = [
    [/ask-pick|대상 선택 버튼|1-row|한 줄/i, 'AI 회의 하단 대상 선택 버튼(전체·클로드·제미나이·챗GPT·피클)이 좁은 모바일 화면에서도 한 줄에 균형 있게 들어가도록 깔끔하게 정돈했어요.'],
    [/auto-send|자동 전송|피클.*토글|pickle.*toggle/i, 'AI 회의에서 [회의 시작]을 누르면 참석 중인 피클에게도 노션 요청함으로 자동 전송되고, 피클 아바타를 눌러 참석·자리 비움을 바로 전환할 수 있어요.'],
    [/short.*title|핵심.*제목|요약.*제목|concise.*title/i, '노션 하위 페이지로 회의록을 저장할 때 긴 질문 대신 짧은 핵심 제목("01] 날짜 핵심요약제목")으로 자동 요약해 저장하고, 질문 원문은 본문에 그대로 남겨 줘요.'],
    [/notion-minutes|subpage|하위 페이지/i, 'AI 회의와 회의록 화면에서 [노션에 하위 페이지로 저장]을 누르면 "01] 날짜 주제명" 규칙으로 새 하위 페이지가 자동 번호와 함께 저장돼요.'],
    [/pickle.*notion|mailbox|노션.*우체통|피클.*비동기/i, 'AI 회의와 함께 만들기에서 피클에게 노션 5분 대기 연동으로 바로 요청을 보내고, 완료된 답변을 자동으로 받아 볼 수 있어요.'],
    [/single-assistant|askOne|retryOne|단독.*묻기|다시 묻기/i, 'AI 회의 하단에서 전체 또는 특정 비서(클로드·제미나이·챗GPT)만 골라 단독으로 묻고, 말풍선·빠진 비서 줄에서 바로 [다시 묻기]를 누를 수 있어요.'],
    [/gemini.*silent|error.*bubble|제미나이.*발언/i, 'AI 회의에서 제미나이가 최신 모델로 안정적으로 발언하고, 비서 호출 오류 시 해당 말풍선에 짧은 안내가 바로 뜨도록 고쳤어요.'],
    [/illustrated user manual|사용자 매뉴얼/i, '그림과 흐름도로 따라 할 수 있는 처음 방문자용 사용자 매뉴얼을 새로 단장했어요.'],
    [/user guide|guide:sync/i, '오피스 안에서 바로 보고 내려받을 수 있는 사용 설명서 버튼을 추가했어요.'],
    [/pickle.*muse|baton/i, 'AI 회의 [함께 만들기]에서 피클·뮤즈 지시서를 바로 복사하고 결과를 합칠 수 있게 되었어요.'],
    [/care credit|token usage|3개/i, 'AI 회의 [인사] 탭에서 제미나이·챗GPT·클로드 3명의 남은 한도와 사용 현황을 한꺼번에 볼 수 있어요.'],
    [/anthropic|claude.*3 ai|template notice/i, '클로드·제미나이·챗GPT 세 비서를 모두 연결하고 등록된 서식 안내 문구를 깔끔하게 정리했어요.'],
    [/gemini.*openai/i, '제미나이·챗GPT 비서와 근무표 사진 읽기 기능을 연결했어요.'],
    [/paperlogy|3 official form|font switcher/i, '업무보고·보도자료·기안문 3종 서식과 Paperlogy·경기천년 글꼴 전환 기능을 넣었어요.'],
    [/mockup pixel|lovely facade|conference table|goal tree/i, '오피스 외관 소품, 입체 AI 회의실 테이블, 풍성한 목표 나무 그림을 새롭게 단장했어요.'],
    [/self-dev panel tabs|tabs full-width/i, '2층 자기개발 6개 탭이 화면 가로에 고르게 채워지도록 보기 좋게 다듬었어요.'],
    [/onnara|people inputs|보내기 전 확인/i, '업무 [보내기 전 확인] 화면을 간소화해 필요한 가림 단어만 편하게 적을 수 있어요.'],
    [/상시학습|법정의무교육/i, '안 쓰는 학습 카드를 정리해 공부 시간과 목표 나무 화면이 한결 깔끔해졌어요.'],
    [/overbox|overtime.*ui/i, '초과근무 입력 화면을 월 이동과 시간 선택이 편한 큰 버튼 형태로 정리했어요.'],
    [/weekday overtime|regular-hours|4-file/i, '평일 초과근무 계산에서 정규근무 시간을 정확히 빼도록 고치고, 인사 메뉴를 AI 회의실 안으로 옮겼어요.'],
    [/merge missing|sheet-photo|2027/i, '근무표 사진 가림 읽기, 새벽 익일 초과근무 계산, 2027년 경기 일정·공휴일과 공문서 표기 점검기를 더했어요.'],
    [/password auth|same-domain|migrate sync/i, '비밀번호 한 번 입력으로 PC와 휴대폰이 자동으로 이어지는 동기화 기능을 적용했어요.'],
    [/unified search|leave ledger|upgrade/i, '상단 통합 검색, 이전 기록 더보기, 연가·복무 기록, 분기·반기·매년 반복 할 일과 민감정보 2단계 확인을 추가했어요.']
  ];
  for (const [re, label] of rules) {
    if (re.test(s)) return label;
  }
  // 규칙에 없는 미래 한글 커밋은 기술 용어만 가볍게 정리해 그대로 표시
  if (/[가-힣]/.test(s)) {
    return s.replace(/\b[\w-]+\.(?:js|html|css|json|md|mjs|hwpx|png|svg)\b/gi, '').replace(/\s{2,}/g, ' ').trim();
  }
  return '오피스 화면과 편의 기능을 다듬었어요.';
}

function readFriendlyChanges(limit = 12) {
  try {
    const out = execFileSync(
      'git',
      ['log', '-n', String(limit + 4), '--pretty=format:%ad\t%s', '--date=short'],
      { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }
    ).trim();
    if (!out) return null;
    const seen = new Set();
    const list = [];
    for (const line of out.split('\n')) {
      const [date, ...rest] = line.split('\t');
      const subject = rest.join('\t').trim();
      if (!date || !subject) continue;
      const text = toFriendlyKorean(subject);
      if (!text || seen.has(text)) continue;
      seen.add(text);
      list.push({ date: date.trim(), text });
      if (list.length >= limit) break;
    }
    return list.length ? list : null;
  } catch {
    return null;
  }
}

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function escapeMdTable(str) {
  return String(str).replace(/\|/g, '\\|');
}

function replaceBlock(content, startMarker, endMarker, inner) {
  const sIdx = content.indexOf(startMarker);
  const eIdx = content.indexOf(endMarker);
  if (sIdx === -1 || eIdx === -1 || eIdx < sIdx) return content;
  const before = content.slice(0, sIdx + startMarker.length);
  const after = content.slice(eIdx);
  return `${before}\n${inner}\n${after}`;
}

function syncVersionJson({ version, cacheName, updatedAtKst }) {
  const payload = { version, cacheName, updatedAtKst };
  writeFileSync(VERSION_PATH, JSON.stringify(payload, null, 2) + '\n', 'utf8');
  return payload;
}

function syncMarkdown({ version, updatedAtKst, changes }) {
  if (!existsSync(MD_PATH)) return false;
  let md = readFileSync(MD_PATH, 'utf8');

  const metaMd = [
    `- **현재 버전**: **${version}**`,
    `- **마지막 업데이트**: ${updatedAtKst}`,
    `- **접속 주소**: https://jjining-office.vercel.app`
  ].join('\n');

  md = replaceBlock(md, '<!-- GUIDE_META_START -->', '<!-- GUIDE_META_END -->', metaMd);

  if (changes && changes.length) {
    const rows = changes.map(c => `| ${c.date} | ${escapeMdTable(c.text)} |`);
    const changelogMd = [
      '| 날짜 | 바뀐 점 |',
      '|---|---|',
      ...rows
    ].join('\n');
    md = replaceBlock(md, '<!-- GUIDE_CHANGELOG_START -->', '<!-- GUIDE_CHANGELOG_END -->', changelogMd);
  }

  writeFileSync(MD_PATH, md, 'utf8');
  return true;
}

function syncHtml({ version, updatedAtKst, changes }) {
  if (!existsSync(HTML_PATH)) return false;
  let html = readFileSync(HTML_PATH, 'utf8');

  const metaHtml = [
    `        <span class="meta-pill">현재 버전 <strong>${escapeHtml(version)}</strong></span>`,
    `        <span class="meta-pill">마지막 업데이트 <strong>${escapeHtml(updatedAtKst)}</strong></span>`
  ].join('\n');

  html = replaceBlock(html, '<!-- GUIDE_META_START -->', '<!-- GUIDE_META_END -->', metaHtml);
  html = replaceBlock(html, '<!-- GUIDE_VER_START -->', '<!-- GUIDE_VER_END -->', escapeHtml(version));

  if (changes && changes.length) {
    const rows = changes.map(
      c => `          <tr><td>${escapeHtml(c.date)}</td><td>${escapeHtml(c.text)}</td></tr>`
    );
    const changelogHtml = [
      '        <table class="changelog-table">',
      '          <thead><tr><th>날짜</th><th>바뀐 점</th></tr></thead>',
      '          <tbody>',
      ...rows,
      '          </tbody>',
      '        </table>'
    ].join('\n');
    html = replaceBlock(html, '<!-- GUIDE_CHANGELOG_START -->', '<!-- GUIDE_CHANGELOG_END -->', changelogHtml);
  }

  writeFileSync(HTML_PATH, html, 'utf8');
  return true;
}

const info = readVersionInfo();
const updatedAtKst = formatKstNow();
const changes = readFriendlyChanges(12);

const versionData = syncVersionJson({ ...info, updatedAtKst });
const mdUpdated = syncMarkdown({ ...info, updatedAtKst, changes });
const htmlUpdated = syncHtml({ ...info, updatedAtKst, changes });

console.log(
  `[guide:sync] version=${versionData.version} updated="${updatedAtKst}" changes=${changes ? changes.length : 'fallback(kept)'} md=${mdUpdated} html=${htmlUpdated}`
);
