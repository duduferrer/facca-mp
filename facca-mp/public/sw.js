// Service worker do PWA do FACCA.
// Guarda em cache só os arquivos estáticos do Next (que mudam de nome a cada
// versão) e os ícones. Páginas, preços e saldo sempre vêm da rede, para
// nunca mostrar dado velho.
const CACHE = "facca-static-v2";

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

// Endereço do aviso sempre no domínio deste app (mesmo que o servidor tenha
// mandado outro, como www ou uma prévia), para abrir dentro do app instalado.
const sameOrigin = (target) => {
  try {
    const u = new URL(target || "/", self.location.origin);
    return self.location.origin + u.pathname + u.search + u.hash;
  } catch (e) {
    return self.location.origin + "/";
  }
};

// Toque no aviso: usa a janela do app que já está aberta (se houver) e leva
// para a página do aviso; só abre uma janela nova se o app estiver fechado.
self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const { url, pixUrl } = event.notification.data || {};
  const target = sameOrigin(event.action == "pix" && pixUrl ? pixUrl : pixUrl || url || "/");
  event.waitUntil(
    self.clients
      .matchAll({ type: "window", includeUncontrolled: true })
      .then(async (windows) => {
        // Só a janela do próprio app (domínio exato, nunca outro site *.facca*).
        const open = windows.find((w) => new URL(w.url).origin === self.location.origin);
        if (open) {
          try {
            // Foca primeiro: o navegador só deixa focar logo após o toque.
            const focused = await open.focus();
            if (focused.url == target) return focused;
            const moved = await focused.navigate(target);
            if (moved) return moved;
          } catch (e) {
            // janela não deixou focar ou navegar: cai para abrir uma nova
          }
        }
        return self.clients.openWindow(target);
      }),
  );
});
