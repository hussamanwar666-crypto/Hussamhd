const STATIC_CACHE = "quran-static-v1";
const AUDIO_CACHE = "quran-audio-v1";
const API_CACHE = "quran-api-v1";

const CORE_ASSETS = [
  "./",
  "./quran.html",
  "./manifest.json"
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(STATIC_CACHE).then((cache) =>
      Promise.allSettled(CORE_ASSETS.map((url) => cache.add(url)))
    ).then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  const allowed = [STATIC_CACHE, AUDIO_CACHE, API_CACHE];
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => !allowed.includes(k)).map((k) => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

function isAudioRequest(url) {
  return url.hostname.includes("cdn.islamic.network") || url.pathname.endsWith(".mp3");
}

function isQuranApiRequest(url) {
  return url.hostname.includes("api.alquran.cloud");
}

async function cacheFirstWithBackgroundUpdate(request, cacheName) {
  const cache = await caches.open(cacheName);
  const cached = await cache.match(request, { ignoreSearch: true });

  if (cached) {
    fetch(request).then((res) => {
      if (res && (res.ok || res.type === "opaque")) {
        cache.put(request, res.clone()).catch(() => {});
      }
    }).catch(() => {});
    return cached;
  }

  const response = await fetch(request);
  if (response && (response.ok || response.type === "opaque")) {
    cache.put(request, response.clone()).catch(() => {});
  }
  return response;
}

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;

  const url = new URL(req.url);

  if (isAudioRequest(url)) {
    event.respondWith(
      cacheFirstWithBackgroundUpdate(req, AUDIO_CACHE).catch(async () => {
        const cache = await caches.open(AUDIO_CACHE);
        return (await cache.match(req.url, { ignoreSearch: true })) || Response.error();
      })
    );
    return;
  }

  if (isQuranApiRequest(url)) {
    event.respondWith(
      cacheFirstWithBackgroundUpdate(req, API_CACHE).catch(async () => {
        const cache = await caches.open(API_CACHE);
        return (await cache.match(req.url, { ignoreSearch: true })) || Response.error();
      })
    );
    return;
  }

  if (url.origin === self.location.origin) {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res && res.ok) {
            const copy = res.clone();
            caches.open(STATIC_CACHE).then((c) => c.put(req, copy)).catch(() => {});
          }
          return res;
        })
        .catch(() => caches.match(req))
    );
  }
});
