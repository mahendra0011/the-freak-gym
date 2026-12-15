/* FREAK GYM member PWA — offline-first shell.
 * Strategy:
 * - Navigations: network-first, fall back to cache, then /offline.
 * - Static assets (_next/static, images, fonts): cache-first (stale while revalidate).
 * - Never cache API/auth/payment requests.
 */
const CACHE = "freak-member-v2";
const STATIC_EXT = /\.(js|css|woff2?|ttf|otf|png|jpe?g|svg|webp|avif|ico)$/i;

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.addAll(["/offline", "/manifest.webmanifest", "/images/logo.jpg"]))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((k) => k !== CACHE && k.startsWith("freak-")).map((k) => caches.delete(k)))
      )
      .then(() => self.clients.claim())
  );
});

function urlBase64ToUint8Array(base64String) {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const rawData = atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; i++) outputArray[i] = rawData.charCodeAt(i);
  return outputArray;
}

self.addEventListener("push", (event) => {
  let payload = { title: "FREAK GYM", body: "", url: "/member/notifications" };
  try {
    if (event.data) payload = { ...payload, ...event.data.json() };
  } catch {
    try {
      if (event.data) payload.body = event.data.text();
    } catch {}
  }
  event.waitUntil(
    self.registration.showNotification(payload.title, {
      body: payload.body || "",
      icon: "/images/logo.jpg",
      badge: "/images/logo.jpg",
      data: { url: payload.url || "/member/notifications" },
    })
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = (event.notification.data && event.notification.data.url) || "/member/notifications";
  event.waitUntil(
    clients.matchAll({ type: "window", includeUncontrolled: true }).then((list) => {
      for (const client of list) {
        if ("focus" in client) {
          client.navigate(url).catch(() => {});
          return client.focus();
        }
      }
      return clients.openWindow(url);
    })
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;

  let url;
  try {
    url = new URL(req.url);
  } catch {
    return;
  }
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith("/api/")) return;

  // Authenticated areas are NEVER cached: a shared browser must not serve
  // one user's pages to the next user after logout/account switch.
  const isAuthenticatedPath =
    url.pathname.startsWith("/owner") ||
    url.pathname.startsWith("/member") ||
    url.pathname.startsWith("/auth");

  // Arriving at the login page (e.g. right after logout) purges cached pages.
  if (req.mode === "navigate" && url.pathname.startsWith("/auth")) {
    event.waitUntil(
      caches.open(CACHE).then((cache) =>
        cache
          .keys()
          .then((keys) =>
            Promise.all(
              keys
                .filter((k) => !k.url.endsWith("/offline"))
                .map((k) => cache.delete(k))
            )
          )
          .catch(() => {})
      )
    );
  }

  // Page navigations: network first, cache fallback, offline page last.
  // Authenticated navigations go straight to the network and are not stored.
  if (req.mode === "navigate") {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (!isAuthenticatedPath && res && res.status === 200) {
            const copy = res.clone();
            caches.open(CACHE).then((cache) => cache.put(req, copy));
          }
          return res;
        })
        .catch(async () => {
          if (isAuthenticatedPath) return caches.match("/offline");
          const cached = await caches.match(req);
          return cached || caches.match("/offline");
        })
    );
    return;
  }

  // Static assets: cache first, refresh in background.
  if (url.pathname.startsWith("/_next/static/") || STATIC_EXT.test(url.pathname)) {
    event.respondWith(
      caches.match(req).then((cached) => {
        const fetched = fetch(req)
          .then((res) => {
            if (res && res.status === 200) {
              const copy = res.clone();
              caches.open(CACHE).then((cache) => cache.put(req, copy));
            }
            return res;
          })
          .catch(() => cached);
        return cached || fetched;
      })
    );
  }
});
