// Service worker do PWA do FACCA.
// Guarda em cache só os arquivos estáticos do Next (que mudam de nome a cada
// versão) e os ícones. Páginas, preços e saldo sempre vêm da rede, para
// nunca mostrar dado velho.
const CACHE = "facca-static-v1";

self.addEventListener("install", () => self.skipWaiting());

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key))),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  const isStatic =
    url.pathname.startsWith("/_next/static/") || url.pathname.startsWith("/icons/");
  if (!isStatic) return; // deixa o navegador buscar normalmente

  event.respondWith(
    caches.open(CACHE).then((cache) =>
      cache.match(request).then(
        (cached) =>
          cached ||
          fetch(request).then((response) => {
            if (response.ok) cache.put(request, response.clone());
            return response;
          }),
      ),
    ),
  );
});

// Avisos (Web Push): mostra a notificação com o botão "Copiar Pix", que
// abre a página do Pix (o navegador não deixa copiar direto da notificação).
self.addEventListener("push", (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch (e) {
    data = { title: "FACCA", body: event.data ? event.data.text() : "" };
  }
  const actions = data.pixUrl ? [{ action: "pix", title: "Copiar Pix" }] : [];
  event.waitUntil(
    self.registration.showNotification(data.title || "FACCA", {
      body: data.body || "",
      icon: "/icons/icon-192.png",
      badge: "/icons/icon-192.png",
      data: { url: data.url || "/", pixUrl: data.pixUrl },
      actions,
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const { url, pixUrl } = event.notification.data || {};
  const target = event.action == "pix" && pixUrl ? pixUrl : pixUrl || url || "/";
  event.waitUntil(self.clients.openWindow(target));
});
