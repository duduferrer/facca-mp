import type { MetadataRoute } from "next";

// Manifesto do PWA: permite instalar o site como app no celular
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "FACCA APP-BH",
    short_name: "FACCA",
    description: "Marketplace do FACCA",
    start_url: "/mp",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#ffffff",
    theme_color: "#ffffff",
    lang: "pt-BR",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
      {
        src: "/icons/icon-maskable-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
  };
}
