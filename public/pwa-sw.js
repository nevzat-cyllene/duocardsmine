/* Stamped at build — bytes change every deploy. */
/* build:local-1791949546005 */
const BUILD_ID = "local-1791949546005";
const CACHE_NAME = "cyllenecards-shell-" + BUILD_ID;

const PRECACHE = [
  "/manifest.webmanifest",
  "/icons/icon-192.png",
  "/icons/icon-512.png",
  "/brand/logo-transparent.png",
];

// Chrome beforeinstallprompt still wants a real fetch handler (not a no-op).
// Navigations: network-only — never cache HTML (that froze old Android WebAPKs).
self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(async (cache) => {
      for (const url of PRECACHE) {
        try {
          await cache.add(url);
        } catch {
          /* ignore */
        }
      }
    }).then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key))),
    ).then(() => self.clients.claim()),
  );
});

self.addEventListener("message", (event) => {
  if (event.data === "SKIP_WAITING") void self.skipWaiting();
});

self.addEventListener("fetch", (event) => {
  if (event.request.method !== "GET") return;
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin) return;

  // Never intercept the worker script or build probe.
  if (
    url.pathname === "/sw.js" ||
    url.pathname === "/pwa-sw.js" ||
    url.pathname === "/api/pwa-sw" ||
    url.pathname === "/api/build" ||
    url.pathname.startsWith("/api/")
  ) {
    return;
  }

  // HTML: always network. respondWith keeps BIP installable; no HTML cache = no stuck shell.
  // Promise must NEVER reject — a rejected respondWith becomes Chrome "This site can't be reached".
  if (event.request.mode === "navigate") {
    const navOpts = { cache: "no-store", credentials: "same-origin", redirect: "follow" };
    const holding = () =>
      new Response(
        `<!doctype html><html lang="tr"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Bağlanıyor…</title><style>body{margin:0;min-height:100dvh;display:grid;place-items:center;background:#F5F7FA;color:#607080;font:500 15px system-ui,sans-serif;text-align:center;padding:1.5rem}</style><body><p>Bağlantı kuruluyor…</p><p style="font-size:13px;opacity:.75;margin-top:.5rem">Çevrimiçi olunca otomatik yenilenecek.</p><script>window.addEventListener("online",function(){location.reload();});</script></body></html>`,
        { status: 503, headers: { "Content-Type": "text/html; charset=utf-8" } },
      );
    event.respondWith(
      fetch(event.request, navOpts)
        .catch(() => fetch(event.request.url, navOpts))
        .catch(() => holding()),
    );
    return;
  }

  // Next chunks: pass through (do not freeze on old hashed files).
  if (url.pathname.startsWith("/_next/")) {
    return;
  }

  // Icons / brand / manifest: network-first so install criteria never see a stale cache miss.
  if (
    url.pathname.startsWith("/icons/") ||
    url.pathname.startsWith("/brand/") ||
    url.pathname === "/icon.svg" ||
    url.pathname === "/icon.png" ||
    url.pathname === "/apple-touch-icon.png" ||
    url.pathname === "/manifest.webmanifest"
  ) {
    event.respondWith(
      fetch(event.request, { cache: "no-store" })
        .then((response) => {
          if (response.ok) {
            const copy = response.clone();
            void caches.open(CACHE_NAME).then((cache) => cache.put(event.request, copy));
          }
          return response;
        })
        .catch(() =>
          caches.match(event.request).then((cached) => cached || new Response("", { status: 504 })),
        ),
    );
  }
});
