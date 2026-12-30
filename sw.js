// 道の駅スタンプラリー Service Worker
// HTMLと駅データはネットワーク優先（常に最新版を取得し、オフライン時のみキャッシュ）。
// 版数を上げるたびに古いキャッシュは破棄される。
const CACHE = "michinoeki-v15-20261230";
const ASSETS = [
  "./",
  "./index.html",
  "./manifest.webmanifest",
  "./data/stations.json",
  "./icons/icon.svg",
  "./icons/icon-180.png",
  "./icons/icon-192.png",
  "./icons/icon-512.png"
];

self.addEventListener("install", (e) => {
  // アイコンPNGはGitHub Actions生成直後など一時的に無い場合があるため、
  // 1つ失敗してもSW全体のインストールを失敗させない。
  e.waitUntil(
    caches.open(CACHE)
      .then((c) => Promise.all(ASSETS.map((u) => c.add(u).catch(() => null))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (e) => {
  if (e.request.method !== "GET") return;
  const url = new URL(e.request.url);
  // 地図タイル・外部CDNは通常取得（CDNのみキャッシュに残す）
  if (url.origin !== self.location.origin) {
    e.respondWith(
      fetch(e.request)
        .then((res) => {
          if (url.hostname === "unpkg.com" && res.ok) {
            const copy = res.clone();
            caches.open(CACHE).then((c) => c.put(e.request, copy));
          }
          return res;
        })
        .catch(() => caches.match(e.request))
    );
    return;
  }
  const isHTML = e.request.mode === "navigate" || url.pathname.endsWith(".html") || url.pathname.endsWith("/");
  const isData = url.pathname.endsWith("stations.json");
  if (isHTML || isData) {
    // ネットワーク優先: 修正版が確実に届く。オフライン時のみキャッシュで起動。
    e.respondWith(
      fetch(e.request)
        .then((res) => {
          if (res.ok) {
            const copy = res.clone();
            caches.open(CACHE).then((c) => c.put(e.request, copy));
          }
          return res;
        })
        .catch(() => caches.match(e.request).then((c) => c || caches.match("./index.html")))
    );
    return;
  }
  // その他（アイコン・manifest）はキャッシュ優先、裏で更新
  e.respondWith(
    caches.match(e.request).then((cached) => {
      const network = fetch(e.request)
        .then((res) => {
          if (res.ok) {
            const copy = res.clone();
            caches.open(CACHE).then((c) => c.put(e.request, copy));
          }
          return res;
        })
        .catch(() => cached);
      return cached || network;
    })
  );
});
