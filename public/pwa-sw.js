/* Install-only SW — no fetch handler, so navigations always hit the network.
 * Bytes change every deploy (BUILD_ID) so Chrome installs a new worker. */
/* build:local-1791644770128 */
const BUILD_ID = "local-1791644770128";

self.addEventListener("install", (event) => {
  event.waitUntil(self.skipWaiting());
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      // Drop any old Cache Storage from previous SW versions.
      try {
        const keys = await caches.keys();
        await Promise.all(keys.map((key) => caches.delete(key)));
      } catch {
        /* ignore */
      }
      await self.clients.claim();
      const clients = await self.clients.matchAll({
        type: "window",
        includeUncontrolled: true,
      });
      await Promise.all(
        clients.map(async (client) => {
          try {
            if (typeof client.navigate === "function") {
              const dest =
                self.location.origin +
                "/api/pwa-refresh?to=" +
                encodeURIComponent(new URL(client.url).pathname || "/login");
              await client.navigate(dest);
            }
          } catch {
            try {
              client.postMessage({ type: "CYLLENE_FORCE_REFRESH", swBuild: BUILD_ID });
            } catch {
              /* ignore */
            }
          }
        }),
      );
    })(),
  );
});

self.addEventListener("message", (event) => {
  if (event.data === "SKIP_WAITING") void self.skipWaiting();
});
