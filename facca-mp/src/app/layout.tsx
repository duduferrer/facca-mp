import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import "./globals.css";
import Header from "@/components/header";
import AuthProvider from "./providers/authProvider";
import { ThemeProvider } from "./providers/themeProvider";
import CartProvider from "./providers/cartProvider";
import { Toaster } from "@/components/ui/toaster";
import ServiceWorkerRegister from "@/components/serviceWorkerRegister";
import BottomNav from "@/components/bottomNav";
import SearchProvider from "./providers/searchProvider";

// Fontes da marca: Fredoka nos títulos e no logo, Nunito no resto.
// Ficam no projeto (licença OFL em src/app/fonts) para o build não depender
// de baixar do Google Fonts, que às vezes falha na Vercel.
const fontDisplay = localFont({
  src: [
    {
      path: "./fonts/fredoka-latin-500-normal.woff2",
      weight: "500",
      style: "normal",
    },
    {
      path: "./fonts/fredoka-latin-600-normal.woff2",
      weight: "600",
      style: "normal",
    },
  ],
  variable: "--font-display",
  display: "swap",
});
const fontSans = localFont({
  src: [
    {
      path: "./fonts/nunito-latin-400-normal.woff2",
      weight: "400",
      style: "normal",
    },
    {
      path: "./fonts/nunito-latin-600-normal.woff2",
      weight: "600",
      style: "normal",
    },
    {
      path: "./fonts/nunito-latin-700-normal.woff2",
      weight: "700",
      style: "normal",
    },
  ],
  variable: "--font-sans",
  display: "swap",
});

export const metadata: Metadata = {
  title: "FACCA APP-BH",
  description: "MarketPlace",
  applicationName: "FACCA",
  appleWebApp: {
    capable: true,
    title: "FACCA",
    statusBarStyle: "default",
  },
  icons: {
    apple: "/icons/apple-touch-icon.png",
  },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#FFFCF4" },
    { media: "(prefers-color-scheme: dark)", color: "#1A110B" },
  ],
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="pt-BR"
      suppressHydrationWarning
      className={`${fontDisplay.variable} ${fontSans.variable}`}
    >
      <body className="font-sans">
        <ThemeProvider attribute="class" enableSystem>
          <AuthProvider>
            <CartProvider>
              <SearchProvider>
                <Toaster />
                <ServiceWorkerRegister />
                <Header />
                <main>{children}</main>
                {/* no celular, o espaço de baixo fica livre para o menu fixo */}
                <footer className="px-4 pb-24 pt-6 text-center text-xs text-muted-foreground md:pb-6">
                  FACCA - Fundo de Apoio ao Controlador Carente e Cansado ™
                </footer>
                <BottomNav />
              </SearchProvider>
            </CartProvider>
          </AuthProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
