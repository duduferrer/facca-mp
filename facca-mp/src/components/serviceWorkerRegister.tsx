"use client";
import { useEffect } from "react";

// Registra o service worker do PWA (só em produção)
const ServiceWorkerRegister = () => {
  useEffect(() => {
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
