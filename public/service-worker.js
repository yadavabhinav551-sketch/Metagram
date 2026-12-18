const CACHE_VERSION = "calculator-pwa-v180-admin-reliability";
const MEDIA_CACHE_VERSION = "metagram-media-cache-v1";
const MAX_MEDIA_CACHE_ENTRIES = 80;
const APP_SHELL = [
  "/",
  "/offline.html",
  "/styles.css",
  "/app.js",
  "/admin.css",
  "/admin.js",
  "/admin.html",
  "/socket.io/socket.io.js",
  "/manifest.json",
  "/admin-manifest.json",
  "/icon.svg",
  "/icons/calculator-192.png",
  "/icons/calculator-512.png",
  "/icons/calculator-maskable-192.png",
  "/icons/calculator-maskable-512.png",
  "/icons/calculator-splash-512.png",
  "/icons/ios-calculator-icon.png",
  "/icons/icon-192.png",
  "/icons/icon-512.png"
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_VERSION)
      .then((cache) => Promise.all(
        APP_SHELL.map((url) => cache.add(url).catch(() => null))
      ))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(
        keys
          .filter((key) => key !== CACHE_VERSION && key !== MEDIA_CACHE_VERSION)
          .map((key) => caches.delete(key))
      ))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.pathname === "/socket.io/socket.io.js") {
    event.respondWith(staleWhileRevalidate(request));
    return;
  }

  if (url.pathname === "/google-auth.html") {
    event.respondWith(fetch(request));
    return;
  }

  if (url.pathname.startsWith("/api/") || url.pathname.startsWith("/socket.io/") || url.pathname === "/healthz") {
    event.respondWith(fetch(request).catch(() => new Response(JSON.stringify({ error: "Offline" }), {
      status: 503,
      headers: { "Content-Type": "application/json" }
    })));
    return;
  }

  if (url.pathname.startsWith("/__native_shared_media__/")) {
    event.respondWith(fetch(request));
    return;
  }

  if (url.pathname.startsWith("/uploads/")) {
    if (request.headers.has("range")) {
      event.respondWith(fetch(request));
      return;
    }
    event.respondWith(cacheMediaOnDemand(request));
    return;
  }

  if (request.mode === "navigate") {
    if (url.pathname.startsWith("/vault-")) {
      event.respondWith(networkFirstAdmin(request));
      return;
    }
    event.respondWith(networkFirst(request, "/"));
    return;
  }

  if (request.destination === "style" || request.destination === "script") {
    event.respondWith(networkFirst(request, request.url));
    return;
  }

  if (isStaticAsset(request)) {
    event.respondWith(staleWhileRevalidate(request));
    return;
  }

  event.respondWith(cacheFirst(request));
});

self.addEventListener("message", (event) => {
  if (event.data?.type === "SKIP_WAITING") self.skipWaiting();
  if (event.data?.type === "CLEAR_MEDIA_CACHE") {
    event.waitUntil(caches.delete(MEDIA_CACHE_VERSION));
  }
});

function isStaticAsset(request) {
  const url = new URL(request.url);
  return ["style", "script", "image", "font"].includes(request.destination)
    || url.pathname.startsWith("/icons/")
    || url.pathname.endsWith(".json")
    || url.pathname.endsWith(".svg");
}

async function networkFirst(request, fallbackUrl) {
  const cache = await caches.open(CACHE_VERSION);
  const cached = (await cache.match(request, { ignoreSearch: true }))
    || (await cache.match(fallbackUrl, { ignoreSearch: true }))
    || (await caches.match("/offline.html", { ignoreSearch: true }));
  try {
    let response;
    if (cached) {
      response = await Promise.race([
        fetch(request),
        new Promise((_, reject) => setTimeout(() => reject(new Error("SW network timeout")), 2000))
      ]);
    } else {
      response = await fetch(request);
    }
    if (!response || response.status >= 500) {
      return cached || response;
    }
    cache.put(request, response.clone());
    return response;
  } catch {
    return cached;
  }
}

async function networkFirstAdmin(request) {
  const cache = await caches.open(CACHE_VERSION);
  try {
    const response = await fetch(request);
    if (response && response.ok) {
      cache.put(request, response.clone());
      return response;
    }
    if (response && response.status < 500) {
      return response;
    }
  } catch {
  }
  const cached = (await cache.match(request, { ignoreSearch: true }))
    || (await cache.match("/admin.html", { ignoreSearch: true }));
  if (cached) return cached;
  return new Response("Offline", { status: 503, statusText: "Service Unavailable" });
}

async function cacheMediaOnDemand(request) {
  const cache = await caches.open(MEDIA_CACHE_VERSION);
  const cached = await cache.match(request);
  if (cached) return cached;
  try {
    const response = await fetch(request);
    if (response && response.status === 200) {
      await cache.put(request, response.clone());
      const keys = await cache.keys();
      if (keys.length > MAX_MEDIA_CACHE_ENTRIES) {
        const overflow = keys.length - MAX_MEDIA_CACHE_ENTRIES;
        await Promise.all(keys.slice(0, overflow).map((key) => cache.delete(key)));
      }
    }
    return response;
  } catch {
    return new Response("", { status: 504, statusText: "Offline" });
  }
}

async function staleWhileRevalidate(request) {
  const cache = await caches.open(CACHE_VERSION);
  const cached = await cache.match(request);
  const networkPromise = fetch(request)
    .then((response) => {
      if (response && response.status === 200) {
        cache.put(request, response.clone());
      }
      return response;
    })
    .catch(() => cached);
  return cached || networkPromise;
}

async function cacheFirst(request) {
  const cache = await caches.open(CACHE_VERSION);
  const cached = await cache.match(request);
  if (cached) return cached;
  try {
    const response = await fetch(request);
    if (response && response.status === 200) {
      cache.put(request, response.clone());
    }
    return response;
  } catch {
    return caches.match("/offline.html");
  }
}

self.addEventListener("push", (event) => {
  const data = event.data?.json?.() || {};
  const title = data.title || "Calculator";
  const options = {
    body: data.body || "You have a new message.",
    icon: data.icon || "/icons/calculator-192.png",
    badge: data.badge || "/icons/calculator-192.png",
    tag: data.tag,
    data: data.data || {}
  };
  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const data = event.notification.data || {};
  let targetUrl = "/";
  if (data.conversationId) {
    const params = new URLSearchParams({ conversationId: data.conversationId });
    if (data.incomingCall && data.fromUserId) {
      params.set("incomingCall", "1");
      params.set("fromUserId", data.fromUserId);
      if (data.fromName) params.set("fromName", data.fromName);
      if (data.callType) params.set("callType", data.callType);
    }
    targetUrl = `/?${params.toString()}`;
  }
  event.waitUntil(
    clients.matchAll({ type: "window", includeUncontrolled: true }).then((clientList) => {
      for (const client of clientList) {
        if (typeof client.focus === "function") {
          return client.focus().then((focusedClient) => {
            if (focusedClient && focusedClient.url !== targetUrl && typeof focusedClient.navigate === "function") {
              return focusedClient.navigate(targetUrl);
            }
            return null;
          });
        }
      }
      if (clients.openWindow) {
        return clients.openWindow(targetUrl);
      }
      return null;
    })
  );
});
