// 찌닝 오피스 PWA 서비스워커 : 업데이트 캐시 안전 처리 (HTML/JS/CSS Network-First, API/인증 캐시 제외)
const CACHE_NAME = 'jjining-office-v2027-22';
const APP_SHELL = [
  './',
  './index.html',
  './manifest.json',
  './version.json',
  './public/guide.html',
  './public/USER_GUIDE.md',
  './public/guide-assets/screen-home.png',
  './public/guide-assets/screen-work-todo.png',
  './public/guide-assets/screen-work-jobs.png',
  './public/guide-assets/screen-grow.png',
  './public/guide-assets/screen-meet.png',
  './public/guide-assets/screen-care.png',
  './public/guide-assets/screen-backup-guide.png',
  './public/guide-assets/diagram-overview.svg',
  './public/guide-assets/diagram-guard.svg',
  './public/guide-assets/diagram-overtime.svg',
  './public/guide-assets/diagram-baton.svg',
  './public/guide-assets/diagram-pwa.svg',
  './icon.svg',
  './decor.png',
  './data.js',
  './store.js',
  './shield.js',
  './overtime-tracker.js',
  './meeting.js',
  './sheet-photo.js',
  './papers.js',
  './jobs.js',
  './team.js',
  './care.js',
  './backup.js',
  './panels.js',
  './office.js'
];

self.addEventListener('install', event => {
  self.skipWaiting();
  event.waitUntil(
    caches.open(CACHE_NAME).then(cache =>
      Promise.allSettled(APP_SHELL.map(url => cache.add(new Request(url, { cache: 'reload' }))))
    )
  );
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== CACHE_NAME).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  // 외부 오리진 및 동적 /api/ 엔드포인트(인증/문서 API)는 절대 캐시하지 않음
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith('/api/')) return;

  const isDocOrCode = req.mode === 'navigate' || /\.(?:html|js|css|json|md)$/i.test(url.pathname) || url.pathname === '/';

  if (isDocOrCode) {
    // Network-First: 배포 업데이트 시 항상 최신 버전을 먼저 받고, 오프라인일 때만 캐시 폴백
    event.respondWith(
      fetch(req)
        .then(res => {
          if (res && res.ok) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then(cache => cache.put(req, copy)).catch(() => {});
          }
          return res;
        })
        .catch(() => caches.match(req).then(hit => hit || (req.mode === 'navigate' ? caches.match('./index.html') : undefined)))
    );
    return;
  }

  // 폰트 파일(Paperlogy 9종·경기천년·나눔): 지연 로딩 + Cache-First로 재방문 시 트래픽 최소화
  if (/\.(?:ttf|woff2?|otf)$/i.test(url.pathname)) {
    event.respondWith(
      caches.match(req).then(cached => cached || fetch(req).then(res => {
        if (res && res.ok) {
          const copy = res.clone();
          caches.open(CACHE_NAME).then(cache => cache.put(req, copy)).catch(() => {});
        }
        return res;
      }))
    );
    return;
  }

  // 이미지/서식(.hwpx)/정적 자산: Stale-While-Revalidate
  event.respondWith(
    caches.match(req).then(cached => {
      const fresh = fetch(req).then(res => {
        if (res && res.ok) {
          const copy = res.clone();
          caches.open(CACHE_NAME).then(cache => cache.put(req, copy)).catch(() => {});
        }
        return res;
      }).catch(() => cached);
      return cached || fresh;
    })
  );
});
