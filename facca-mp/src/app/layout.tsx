import type { Metadata, Viewport } from "next";
import "./globals.css";
import Header from "@/components/header";
import AuthProvider from "./providers/authProvider";
import { ThemeProvider } from "./providers/themeProvider";
import CartProvider from "./providers/cartProvider";
import { Toaster } from "@/components/ui/toaster";
import ServiceWorkerRegister from "@/components/serviceWorkerRegister";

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
    { media: "(prefers-color-scheme: light)", color: "#ffffff" },
    { media: "(prefers-color-scheme: dark)", color: "#0a0a0a" },
  ],
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="pt-BR">
      <body>
        <ThemeProvider attribute="class" enableSystem>
          <AuthProvider>
            <CartProvider>
              <Toaster />
              <ServiceWorkerRegister />
              <Header />
              {/* o header é fixo e tem 80px (h-20): o conteúdo começa logo abaixo dele */}
              <main className="pt-20">{children}</main>
            </CartProvider>
          </AuthProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
