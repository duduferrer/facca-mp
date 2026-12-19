"use client";
import { useEffect } from "react";
import { startInstallPromptCapture } from "@/lib/installPrompt";

// Registra o service worker do PWA (só em produção)
const ServiceWorkerRegister = () => {
  useEffect(() => {
    // Guarda o pedido de instalação do Chrome para o botão "Instalar app"
    startInstallPromptCapture();
    if (
      process.env.NODE_ENV === "production" &&
      "serviceWorker" in navigator
    ) {
      navigator.serviceWorker.register("/sw.js").catch((e) => {
        console.error("Nao foi possivel registrar o service worker", e);
      });
    }
  }, []);
  return null;
};

export default ServiceWorkerRegister;
