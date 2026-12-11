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
  const script = `/* cyylenecards-sw build:${build} */
const BUILD_ID = ${JSON.stringify(build)};
const CACHE_NAME = "cyylenecards-shell-" + BUILD_ID;
const NAV_BUDGET_MS = 2800;

function holdingPage() {
  return new Response(
    '<!doctype html><html lang="tr"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><title>Cyylenecards</title><style>html,body{margin:0;min-height:100%;background:#F5F7FA;color:#607080;font:500 15px system-ui,-apple-system,sans-serif}body{min-height:100dvh;display:grid;place-items:center;text-align:center;padding:1.5rem}#mark{width:min(42vw,148px);height:auto;opacity:.92}p{margin:.85rem 0 0}small{display:block;margin-top:.4rem;font-size:13px;opacity:.72}</style><body><img id="mark" src="/brand/cyllene-tech-wordmark.png" alt="Cyllene Tech" width="148" height="67"/><p>Bağlantı kuruluyor…</p><small>Bir saniye — otomatik yenilenecek.</small><script>setTimeout(function(){location.reload()},1800);window.addEventListener("online",function(){location.reload()});</script></body></html>',
    { status: 503, headers: { "Content-Type": "text/html; charset=utf-8" } },
  );
}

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

  if (
    url.pathname === "/sw.js" ||
    url.pathname === "/pwa-sw.js" ||
    url.pathname === "/api/pwa-sw" ||
    url.pathname === "/api/build"
  ) {
    return;
  }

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

  if (url.pathname.startsWith("/_next/")) {
    return;
  }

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
`;

  return new NextResponse(script, {
    headers: {
      "Content-Type": "application/javascript; charset=utf-8",
      "Cache-Control": "public, max-age=0, must-revalidate",
      "Service-Worker-Allowed": "/",
    },
  });
}
