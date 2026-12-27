/* 애기어때 PWA 서비스 워커 — 아이폰 홈화면 설치 · 오프라인 앱 쉘 · 사운드/이미지 런타임 캐시 */
const VERSION = "ssukssuki-v18";
const SHELL_CACHE = `${VERSION}-shell`;
const ASSET_CACHE = `${VERSION}-assets`;
const AUDIO_CACHE = `${VERSION}-audio`;

const SHELL_URLS = [
  "/",
  "/manifest.json",
  "/privacy",
  "/terms",
  "/support",
  "/board.js",
  "/ssukssuki-cloud.js",
  "/icons/icon-192.png",
  "/icons/icon-512.png",
  "/icons/apple-touch-icon.png",
  "/assets/hero-nursery.jpg",
  "/assets/trend-photo-2.jpg",
  "/assets/fairy-preview.jpg",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(SHELL_CACHE)
      .then((cache) => Promise.allSettled(SHELL_URLS.map((url) => cache.add(url))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => !key.startsWith(VERSION))
            .map((key) => caches.delete(key))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  // API는 항상 네트워크 우선 (가족 실시간 동기화)
  if (url.pathname.startsWith("/api/")) return;

  // 페이지 내비게이션: 네트워크 우선, 오프라인일 때 앱 쉘
  if (req.mode === "navigate") {
    event.respondWith(
      fetch(req)
        .then((res) => {
          // 홈보드("/") 응답만 앱 셸로 캐시하고, /privacy · /terms · /support 같은
          // 문서 페이지는 각자 URL로 캐시해 오프라인에서도 같은 페이지를 보여 준다.
          if (res && res.ok) {
            const copy = res.clone();
            const key = url.pathname === "/" ? "/" : url.pathname;
            caches.open(SHELL_CACHE).then((cache) => cache.put(key, copy));
          }
          return res;
        })
        .catch(() => caches.match(url.pathname).then((hit) => hit || caches.match("/")))
    );
    return;
  }

  // 사운드 MP3: 캐시 우선 + 백그라운드 저장
  if (url.pathname.startsWith("/audio/")) {
    event.respondWith(
      caches.match(req).then((hit) => {
        if (hit) return hit;
        return fetch(req).then((res) => {
          if (res.ok) {
            const copy = res.clone();
            caches.open(AUDIO_CACHE).then((cache) => cache.put(req, copy));
          }
          return res;
        });
      })
    );
    return;
  }

  // 이미지 · 아이콘 · 정적 파일: 캐시 우선 + 백그라운드 갱신
  if (
    url.pathname.startsWith("/assets/") ||
    url.pathname.startsWith("/icons/") ||
    url.pathname.endsWith(".png") ||
    url.pathname.endsWith(".jpg") ||
    url.pathname.endsWith(".svg") ||
    url.pathname.endsWith(".mp3")
  ) {
    event.respondWith(
      caches.match(req).then((hit) => {
        const network = fetch(req)
          .then((res) => {
            if (res.ok) {
              const copy = res.clone();
              caches.open(ASSET_CACHE).then((cache) => cache.put(req, copy));
            }
            return res;
          })
          .catch(() => hit);
        return hit || network;
      })
    );
  }
});
