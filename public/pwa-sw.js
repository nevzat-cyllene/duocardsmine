/* Stamped at build — bytes change every deploy so Chrome detects SW updates. */
/* build:local-1791629794214 */
const BUILD_ID = "local-1791629794214";
const CACHE_NAME = "cyllenecards-shell-" + BUILD_ID;

const PRECACHE = [
  "/manifest.webmanifest",
  "/icons/icon-192.png",
  "/icons/icon-512.png",
  "/brand/logo-transparent.png",
];

async function forceClientsNavigate() {
  const clients = await self.clients.matchAll({
    type: "window",
    includeUncontrolled: true,
  });
  await Promise.all(
    clients.map(async (client) => {
      try {
        const u = new URL(client.url);
        u.searchParams.set("_cc", String(Date.now()));
        // SW-driven navigation — works even when page JS is frozen/dead.
        if (typeof client.navigate === "function") {
          await client.navigate(u.href);
          return;
        }
      } catch {
        /* fall through */
      }
      try {
        client.postMessage({
          type: "CYLLENE_FORCE_REFRESH",
          serverBuild: "unknown",
          swBuild: BUILD_ID,
        });
      } catch {
        /* ignore */
      }
    }),
  );
}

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
    await forceClientsNavigate();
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
          /* ignore */
        }
      }
    }).then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const existing = await self.clients.matchAll({
        type: "window",
        includeUncontrolled: true,
      });
      const keys = await caches.keys();
      await Promise.all(keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key)));
      await self.clients.claim();
      // New SW bytes ⇒ new deploy. Force open clients onto fresh HTML.
      if (existing.length > 0) {
        await forceClientsNavigate();
      }
      await probeDeploy();
    })(),
  );
});

self.addEventListener("message", (event) => {
  if (event.data === "SKIP_WAITING") void self.skipWaiting();
  if (event.data === "PROBE_DEPLOY") void probeDeploy();
});

void probeDeploy();
setInterval(() => {
  void probeDeploy();
}, 12_000);

self.addEventListener("fetch", (event) => {
  if (event.request.method !== "GET") return;
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin) return;

  // Let the browser handle all API + SW script (never cache these).
  if (
    url.pathname.startsWith("/api/") ||
    url.pathname === "/sw.js" ||
    url.pathname === "/pwa-sw.js"
  ) {
    return;
  }

  if (event.request.mode === "navigate") {
    event.respondWith(
      fetch(event.request.url, {
        cache: "no-store",
        credentials: "same-origin",
        redirect: "follow",
      }).catch(
        () =>
          new Response("<!doctype html><title>Offline</title><h1>Offline</h1>", {
            status: 503,
            headers: { "Content-Type": "text/html; charset=utf-8" },
          }),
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
      fetch(event.request, { cache: "no-store" })
        .then((response) => {
          const copy = response.clone();
          void caches.open(CACHE_NAME).then((cache) => cache.put(event.request, copy));
          return response;
        })
        .catch(() => caches.match(event.request)),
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
