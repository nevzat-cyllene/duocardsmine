/* Stamped at build — bytes change every deploy. */
/* build:local-1796889957922 */
const BUILD_ID = "local-1796889957922";
const CACHE_NAME = "cyylenecards-shell-" + BUILD_ID;
/** Lie-fi: fetch can hang without rejecting — never leave the phone on a white screen. */
const NAV_BUDGET_MS = 2800;

const PRECACHE = [
  "/manifest.webmanifest",
  "/icons/icon-192.png",
  "/icons/icon-512.png",
  "/brand/logo-transparent.png",
];

function holdingPage() {
  return new Response(
    `<!doctype html><html lang="tr"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><title>Cyylenecards</title><style>html,body{margin:0;min-height:100%;background:#F5F7FA;color:#607080;font:500 15px system-ui,-apple-system,sans-serif}body{min-height:100dvh;display:grid;place-items:center;text-align:center;padding:1.5rem}#mark{width:min(42vw,148px);height:auto;opacity:.92}p{margin:.85rem 0 0}small{display:block;margin-top:.4rem;font-size:13px;opacity:.72}</style><body><img id="mark" src="/brand/cyllene-tech-wordmark.png" alt="Cyllene Tech" width="148" height="67"/><p>Bağlantı kuruluyor…</p><small>Bir saniye — otomatik yenilenecek.</small><script>setTimeout(function(){location.reload()},1800);window.addEventListener("online",function(){location.reload()});</script></body></html>`,
    { status: 503, headers: { "Content-Type": "text/html; charset=utf-8" } },
  );
}

/** Race network against a budget. Timeout rejects so we can fall through to holding. */
function fetchWithBudget(request, ms) {
  return new Promise(function (resolve, reject) {
    var settled = false;
    var timer = setTimeout(function () {
      if (settled) return;
      settled = true;
      reject(new Error("nav-timeout"));
    }, ms);
    fetch(request).then(
      function (response) {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        resolve(response);
      },
      function (err) {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        reject(err);
      },
    );
  });
}

// Chrome beforeinstallprompt still wants a real fetch handler (not a no-op).
// Navigations: network-first with timeout — never cache HTML (that froze old Android WebAPKs).
self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then(async (cache) => {
        for (const url of PRECACHE) {
          try {
            await cache.add(url);
          } catch {
            /* ignore */
          }
        }
      })
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key))),
      )
      .then(() => self.clients.claim()),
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

  // HTML: network with budget. Promise must NEVER reject (Chrome "can't be reached").
  // Never pass RequestInit with a navigate Request: Chrome throws sync and .catch is skipped.
  if (event.request.mode === "navigate") {
    const req = event.request;
    event.respondWith(
      fetchWithBudget(req, NAV_BUDGET_MS)
        .catch(function () {
          return fetchWithBudget(
            new Request(req.url, {
              credentials: "same-origin",
              redirect: "follow",
              mode: "same-origin",
            }),
            1600,
          );
        })
        .catch(function () {
          return holdingPage();
        }),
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
