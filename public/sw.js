/* Stundello Service Worker — ruhiges Offline-Fundament.
   API-Aufrufe werden NIE gecacht (Zeiten müssen immer aktuell sein).
   Statische Dateien: Cache-first. Navigationen: Netz zuerst, Cache als Fallback.
   v17 (12.12.2026): RSC-/Flight-Antworten des App-Routers werden NICHT
   mehr Cache-first bedient — sie pinnen sonst den App-Stand des ersten
   Abrufs fest (Geräte zeigten Alt-Stände trotz neuer Deployments).
   Cache-first gilt nur noch fuer wirklich unveraenderliche Dateien
   (Next-Static mit Hash, Icons, Manifest, Favicon). */
const CACHE = "schifta-v528";
const CORE = [
  "/",
  "/manifest.webmanifest",
  "/icons/icon-192.png",
  "/icons/icon-512.png",
  "/icons/icon-maskable-512.png",
  "/icons/apple-touch-icon.png",
  "/favicon.svg",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.addAll(CORE))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

/* Web-Push (Feature-Paket 16:30 Uhr): Nachricht anzeigen, Klick
   öffnet die App an der passenden Stelle (Payload-URL), ein bereits
   offenes Fenster wird fokussiert statt ein neues zu öffnen. */
self.addEventListener("push", (event) => {
  let data = { title: "Stundello", body: "", url: "/app" };
  try {
    if (event.data) data = { ...data, ...event.data.json() };
  } catch {
    /* Payload bleibt der Standard. */
  }
  event.waitUntil(
    self.registration.showNotification(data.title, {
      body: data.body,
      icon: "/icons/icon-192.png",
      badge: "/icons/icon-192.png",
      data: { url: data.url || "/app" },
      tag: data.tag || (data.kind ? `schifta-${data.kind}` : undefined),
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const target = (event.notification.data && event.notification.data.url) || "/app";
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((list) => {
      for (const client of list) {
        if (new URL(client.url).pathname.startsWith(new URL(target, self.location.origin).pathname) && "focus" in client) {
          // Die Seite ist schon offen: sagen, welche Anfrage gemeint war (Anfragen.tsx).
          client.postMessage({ type: "push-ziel", url: target });
          return client.focus();
        }
      }
      return self.clients.openWindow(target);
    }),
  );
});

self.addEventListener("fetch", (event) => {
  const url = new URL(event.request.url);
  if (event.request.method !== "GET" || url.origin !== self.location.origin) return;
  if (url.pathname.startsWith("/api/")) return;

  // Router-/Flight-Antworten (Client-Navigationen der App) NIE aus dem
  // Cache: Sie tragen den App-Stand — Cache-first wuerde ein Deployment
  // auf dem Geraet einfrieren. Einfach dem Netz ueberlassen.
  if (
    url.searchParams.has("_rsc") ||
    event.request.headers.get("RSC") ||
    event.request.headers.get("Next-Router-State-Tree") ||
    event.request.headers.get("Next-Router-Prefetch")
  ) {
    return;
  }

  if (event.request.mode === "navigate") {
    // Auth-Seiten (App, Anmelden) NIE cachen und nie aus dem Cache servieren:
    // sonst wirkt eine beendete Session wie „immer noch drin".
    if (url.pathname === "/app" || url.pathname.startsWith("/app/") || url.pathname === "/login" || url.pathname === "/register") {
      event.respondWith(fetch(event.request));
      return;
    }
    event.respondWith(
      fetch(event.request)
        .then((res) => {
          const copy = res.clone();
          caches.open(CACHE).then((cache) => cache.put(event.request, copy));
          return res;
        })
        .catch(() => caches.match(event.request).then((hit) => hit || caches.match("/"))),
    );
    return;
  }

  // Cache-first NUR fuer unveraenderliche Dateien (Hash im Dateinamen
  // bzw. feste Icon-/Manifest-Pfade). Alles andere laeuft ueber das Netz.
  const immutable =
    url.pathname.startsWith("/_next/static/") ||
    url.pathname.startsWith("/icons/") ||
    url.pathname.startsWith("/icons3d/") ||
    url.pathname === "/manifest.webmanifest" ||
    url.pathname === "/favicon.svg" ||
    url.pathname === "/favicon.ico";
  if (!immutable) return;

  event.respondWith(
    caches.match(event.request).then(
      (hit) =>
        hit ||
        fetch(event.request).then((res) => {
          const copy = res.clone();
          caches.open(CACHE).then((cache) => cache.put(event.request, copy));
          return res;
        }),
    ),
  );
});
