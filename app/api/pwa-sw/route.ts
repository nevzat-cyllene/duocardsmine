import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

function buildId() {
  return (
    process.env.VERCEL_GIT_COMMIT_SHA ||
    process.env.VERCEL_DEPLOYMENT_ID ||
    process.env.NEXT_PUBLIC_VERCEL_GIT_COMMIT_SHA ||
    "dev"
  );
}

/** Dynamic service worker — bytes change every deploy so browsers always detect an update. */
export function GET() {
  const build = buildId();
  const script = `/* cyllenecards-sw build:${build} */
const BUILD_ID = ${JSON.stringify(build)};
const CACHE_NAME = "cyllenecards-shell-" + BUILD_ID;

self.addEventListener("install", (event) => {
  event.waitUntil(self.skipWaiting());
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key))),
    ).then(() => self.clients.claim()),
  );
});

self.addEventListener("message", (event) => {
  if (event.data === "SKIP_WAITING" || (event.data && event.data.type === "SKIP_WAITING")) {
    void self.skipWaiting();
  }
});

self.addEventListener("fetch", (event) => {
  if (event.request.method !== "GET") return;
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin) return;

  // Never cache the SW script or build probe — updates must always hit network.
  if (
    url.pathname === "/sw.js" ||
    url.pathname === "/pwa-sw.js" ||
    url.pathname === "/api/pwa-sw" ||
    url.pathname === "/api/build"
  ) {
    return;
  }

  // HTML navigations: follow redirects so auth / → /login stays installable.
  // Retry briefly — SW claim / resume often aborts the first navigate once.
  if (event.request.mode === "navigate") {
    const reqUrl = event.request.url;
    const navOpts = { cache: "no-store", credentials: "same-origin", redirect: "follow" };
    event.respondWith(
      (async () => {
        for (let attempt = 0; attempt < 3; attempt++) {
          try {
            return await fetch(reqUrl, navOpts);
          } catch {
            if (attempt < 2) {
              await new Promise((resolve) => setTimeout(resolve, 220 * (attempt + 1)));
            }
          }
        }
        return new Response(
          '<!doctype html><html lang="tr"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Bağlanıyor…</title><style>body{margin:0;min-height:100dvh;display:grid;place-items:center;background:#F5F7FA;color:#607080;font:500 15px system-ui,sans-serif;text-align:center;padding:1.5rem}</style><body><p id="m">Bağlantı kuruluyor…</p><script>(function(){var n=0;function go(){n++;if(n>5){var el=document.getElementById("m");if(el)el.textContent="Çevrimiçi olunca yenilenecek.";return;}location.reload();}window.addEventListener("online",go);setTimeout(go,700);setTimeout(go,2000);})();</script></body></html>',
          {
            status: 503,
            headers: { "Content-Type": "text/html; charset=utf-8" },
          },
        );
      })(),
    );
    return;
  }

  // Next.js assets: network-first with cache fallback (don't freeze old chunks).
  if (url.pathname.startsWith("/_next/")) {
    event.respondWith(
      fetch(event.request)
        .then((response) => {
          if (response.ok) {
            const copy = response.clone();
            void caches.open(CACHE_NAME).then((cache) => cache.put(event.request, copy));
          }
          return response;
        })
        .catch(() => caches.match(event.request).then((cached) => cached || Response.error())),
    );
    return;
  }

  // Icons / brand: network-first so logo updates after deploy (was cache-first forever).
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
          const copy = response.clone();
          void caches.open(CACHE_NAME).then((cache) => cache.put(event.request, copy));
          return response;
        })
        .catch(() => caches.match(event.request)),
    );
  }
});
`;

  return new NextResponse(script, {
    headers: {
      "Content-Type": "application/javascript; charset=utf-8",
      "Cache-Control": "public, max-age=0, must-revalidate",
      "Service-Worker-Allowed": "/",
    },
  });
}
