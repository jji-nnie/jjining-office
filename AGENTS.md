# 찌닝 오피스 (`jji-nnie/jjining-office`) 작업 규칙

## 1. 사용자 매뉴얼 및 버전 자동 현행화 규칙 (필수)

- **기능 추가·수정·삭제 또는 `sw.js` 버전 업그레이드를 커밋할 때는 반드시 실제 변경된 화면과 기능을 기준으로 `public/USER_GUIDE.md`와 `public/guide.html`의 해당 기능 설명을 함께 수정하고, 화면이 크게 바뀌었다면 `public/guide-assets/`의 캡처·도식도 갱신한 뒤 `sw.js` 캐시 버전을 올리고 `npm run guide:sync`를 실행할 것.**
- `public/USER_GUIDE.md`와 `public/guide.html` 본문은 **처음 방문한 사용자를 위한 순수 사용자 매뉴얼**로 유지한다. 코드 파일명, 서버/DB 이름, 환경변수, API 키 등록 방법, Git·배포 설명 같은 개발자·관리자 용어는 절대 넣지 않는다.
- 없는 기능이나 삭제된 기능(예: 상시학습/법정의무교육 카드, 결재선 입력칸 등)은 매뉴얼에 넣지 않는다.
- 자동 동기화 마커(`<!-- GUIDE_META_START -->`~`<!-- GUIDE_META_END -->`, `<!-- GUIDE_CHANGELOG_START -->`~`<!-- GUIDE_CHANGELOG_END -->`, `<!-- GUIDE_VER_START -->`~`<!-- GUIDE_VER_END -->`)는 삭제하지 않는다.

## 2. 보호 파일 및 호환성 규칙

- 서드파티 라이브러리인 `hwpx.js`와 `pdf.js`는 절대 수정하지 않는다.
- 기존 데이터 구조(Neon Postgres `office_docs` 스키마, 백업 JSON 호환성, 로컬스토리지 폴백), 1인 비밀번호 로그인 쿠키 인증(`/api/auth`), 실시간 동기화(`/api/docs`), AI 보안 프록시(`/api/ai`), 민감정보 가드(`shield.js`)를 깨뜨리지 않는다.
- `vercel.json`의 `"outputDirectory": "."` 설정을 유지해 루트 정적 자산과 `/public/*` 매뉴얼·시각 자료, `/api/*` 서버리스 함수가 함께 정상 배포되도록 한다.
