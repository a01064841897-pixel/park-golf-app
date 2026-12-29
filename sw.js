/* 파크골프 스코어 & 구장 — 오프라인 지원 서비스워커
 * 전략: 캐시 우선 + 백그라운드 갱신(stale-while-revalidate)
 * 앱 셸(HTML·매니페스트·아이콘)은 설치 시 미리 캐싱해 비행기 모드에서도 열립니다.
 */
var CACHE_VERSION = "pg-shell-v2";
var APP_SHELL = [
  "./",
  "./index.html",
  "./manifest.json",
  "./icon-192.png",
  "./icon-512.png"
];

self.addEventListener("install", function (event) {
  event.waitUntil(
    caches.open(CACHE_VERSION).then(function (cache) {
      return cache.addAll(APP_SHELL);
    }).then(function () {
      return self.skipWaiting();
    })
  );
});

self.addEventListener("activate", function (event) {
  event.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(
        keys.filter(function (k) { return k !== CACHE_VERSION; })
          .map(function (k) { return caches.delete(k); })
      );
    }).then(function () {
      return self.clients.claim();
    })
  );
});

self.addEventListener("fetch", function (event) {
  var req = event.request;
  if (req.method !== "GET") return;

  var url = new URL(req.url);

  // 실시간 날씨(Open-Meteo)는 캐시하지 않고 네트워크 직통
  if (url.hostname === "api.open-meteo.com" || url.hostname === "archive-api.open-meteo.com") {
    return;
  }

  var sameOrigin = url.origin === self.location.origin;

  // 페이지 이동(navigation)은 항상 앱 셸(index.html)로 응답
  if (req.mode === "navigate" && sameOrigin) {
    event.respondWith(
      caches.match("./index.html").then(function (cached) {
        var network = fetch(req).then(function (res) {
          if (res && res.ok) {
            var copy = res.clone();
            caches.open(CACHE_VERSION).then(function (cache) {
              cache.put("./index.html", copy);
            });
          }
          return res;
        }).catch(function () { return cached; });
        return cached || network;
      })
    );
    return;
  }

  event.respondWith(
    caches.match(req, { ignoreSearch: sameOrigin }).then(function (cached) {
      var network = fetch(req).then(function (res) {
        // same-origin 응답 또는 폰트 CDN(opaque) 응답을 캐시에 보관
        if (res && (res.ok || res.type === "opaque")) {
          var copy = res.clone();
          caches.open(CACHE_VERSION).then(function (cache) {
            cache.put(req, copy);
          });
        }
        return res;
      }).catch(function () { return cached; });
      return cached || network;
    })
  );
});
