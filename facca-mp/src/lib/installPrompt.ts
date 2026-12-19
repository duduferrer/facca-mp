// Guarda o pedido de instalação do Chrome (beforeinstallprompt), que chega
// logo ao abrir o site, para o botão "Instalar app" usar depois.
"use client";

export interface InstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

let deferred: InstallPromptEvent | null = null;
let installed = false;
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((l) => l());

export const startInstallPromptCapture = () => {
  if (typeof window == "undefined") return;
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault(); // o site mostra o próprio botão
    deferred = e as InstallPromptEvent;
    notify();
  });
  window.addEventListener("appinstalled", () => {
    installed = true;
    deferred = null;
    notify();
  });
};

export const subscribeInstall = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

export const getInstallPrompt = () => deferred;
export const wasJustInstalled = () => installed;

/** Abre o pedido de instalação do sistema. Só pode ser usado uma vez. */
export const promptInstall = async () => {
  const event = deferred;
  if (!event) return false;
  deferred = null;
  await event.prompt();
  const choice = await event.userChoice;
  if (choice.outcome == "accepted") installed = true;
  notify();
  return choice.outcome == "accepted";
};

/** Já está aberto como app instalado? */
export const isStandalone = () =>
  typeof window != "undefined" &&
  (window.matchMedia("(display-mode: standalone)").matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true);

/** iPhone ou iPad (no Safari não existe o pedido do sistema). */
export const isIos = () =>
  typeof navigator != "undefined" &&
  (/iphone|ipad|ipod/i.test(navigator.userAgent) ||
    (navigator.platform == "MacIntel" && navigator.maxTouchPoints > 1));
