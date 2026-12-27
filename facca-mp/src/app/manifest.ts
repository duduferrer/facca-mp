import type { MetadataRoute } from "next";

// Campos do manifesto que o tipo do Next ainda não conhece.
type LinkCapture = {
  /** Se o app já está aberto, um link novo abre nele em vez de abrir outra janela. */
  launch_handler?: { client_mode: string | string[] };
  /** Pede que links do site abram no app instalado (Chrome, experimental). */
  handle_links?: "auto" | "preferred" | "not-preferred";
};

// Manifesto do PWA: permite instalar o site como app no celular.
// Links de facca.app.br (WhatsApp, email, avisos) abrem no app instalado
// porque o escopo é o site inteiro ("/").
export default function manifest(): MetadataRoute.Manifest {
  const result: MetadataRoute.Manifest & LinkCapture = {
    // id igual ao que o Chrome já usava (o start_url), para o app instalado
    // continuar sendo o mesmo app e só receber a atualização.
    id: "/mp",
    name: "FACCA APP-BH",
    short_name: "FACCA",
    description: "Marketplace do FACCA",
    start_url: "/mp",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#FFFFFF",
    theme_color: "#FFFCF4",
    lang: "pt-BR",
    launch_handler: { client_mode: ["navigate-existing", "auto"] },
    handle_links: "preferred",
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
  return result;
}
