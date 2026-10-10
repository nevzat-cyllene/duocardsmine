/* Stamped at build — bytes change every deploy so Chrome detects SW updates. */
/* build:local-1791629311791 */
const BUILD_ID = "local-1791629311791";
const CACHE_NAME = "cyllenecards-shell-" + BUILD_ID;

// Only cache static assets that never redirect. Do NOT precache "/" —
// authenticated apps redirect / → /login and that breaks SW install.
const PRECACHE = [
  "/manifest.webmanifest",
  "/icons/icon-192.png",
  "/icons/icon-512.png",
  "/brand/logo-transparent.png",
];

async function probeDeploy() {
  try {
    const response = await fetch(self.location.origin + "/api/build?t=" + Date.now(), {
      cache: "no-store",
      headers: { Accept: "application/json" },
    });
    if (!response.ok) return;
    const data = await response.json();
    const serverBuild = String((data && data.build) || "").trim();
    if (!serverBuild || serverBuild === BUILD_ID) return;

    // New deploy is live — ask every open window/PWA to hard-refresh.
    const clients = await self.clients.matchAll({
      type: "window",
      includeUncontrolled: true,
    });
    for (const client of clients) {
      client.postMessage({
        type: "CYLLENE_FORCE_REFRESH",
        serverBuild: serverBuild,
        swBuild: BUILD_ID,
      });
    }
    // Pull the stamped SW for the new deploy so the next open is current.
    try {
      await self.registration.update();
    } catch {
      /* ignore */
    }
  } catch {
    /* offline */
  }
}

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(async (cache) => {
      for (const url of PRECACHE) {
        try {
          await cache.add(url);
        } catch {
          /* ignore individual failures so install still succeeds */
        }
      }
    }).then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key))),
    ).then(() => self.clients.claim()).then(() => probeDeploy()),
  );
});

self.addEventListener("message", (event) => {
  if (event.data === "SKIP_WAITING") {
    void self.skipWaiting();
  }
  if (event.data === "PROBE_DEPLOY") {
    void probeDeploy();
  }
});

// Keep checking even when the page JS is frozen in an Android standalone PWA.
void probeDeploy();
setInterval(() => {
  void probeDeploy();
}, 15_000);

self.addEventListener("fetch", (event) => {
  if (event.request.method !== "GET") return;
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin) return;

  if (
    url.pathname === "/sw.js" ||
    url.pathname === "/pwa-sw.js" ||
    url.pathname === "/api/build" ||
    url.pathname === "/api/debug-pwa"
  ) {
    return;
  }

  // Navigations must bypass HTTP cache so deploys land without reinstall.
  if (event.request.mode === "navigate") {
    event.respondWith(
      fetch(event.request.url, {
        cache: "no-store",
        credentials: "same-origin",
        redirect: "follow",
      }).catch(() =>
        caches.match("/manifest.webmanifest").then(() =>
          new Response("Offline", { status: 503, statusText: "Offline" }),
        ),
      ),
    );
    return;
  }

  if (
    url.pathname.startsWith("/icons/") ||
    url.pathname.startsWith("/brand/") ||
    url.pathname === "/icon.svg" ||
    url.pathname === "/icon.png" ||
    url.pathname === "/apple-touch-icon.png"
  ) {
    event.respondWith(
      caches.match(event.request).then((cached) =>
        cached ||
        fetch(event.request).then((response) => {
          const copy = response.clone();
          void caches.open(CACHE_NAME).then((cache) => cache.put(event.request, copy));
          return response;
        }),
      ),
    );
    return;
  }

  if (url.pathname === "/manifest.webmanifest") {
    event.respondWith(
      fetch(event.request, { cache: "no-store" })
        .then((response) => {
          const copy = response.clone();
          void caches.open(CACHE_NAME).then((cache) => cache.put(event.request, copy));
          return response;
        })
        .catch(() => caches.match(event.request)),
    );
  }
});
