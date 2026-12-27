"use client";
import { MenuIcon, ShoppingCartIcon } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useSession } from "next-auth/react";
import { Sheet, SheetTrigger } from "./ui/sheet";
import MenuContent from "./menuContent";
import Cart from "./cart";
import { FaccaLogo } from "./faccaLogo";
import NoticesButton from "./noticesButton";
import SearchBar from "./searchBar";
import ProfileSheet from "./profileSheet";
import CountBadge from "./cartBadge";
import { isStorePath, useBetaAccess, useCartCount } from "@/hooks/use-app-shell";
import { cn } from "@/lib/utils";

// Cabeçalho no jeito do app do Mercado Livre: avatar (abre o perfil), busca
// grande e arredondada, a xícara que funciona de sino (avisos) e, no celular,
// o resto da navegação fica no menu de baixo.
// No computador: logo, busca, links, perfil, carrinho e "Mais".
const Header = () => {
  const pathname = usePathname();
  const cartCount = useCartCount();
  const { status } = useSession();
  const beta = useBetaAccess();
  const store = isStorePath(pathname);

  const desktopLinks = [
    { href: "/mp", label: "Início", active: store },
    ...(status == "authenticated"
      ? [{ href: "/mp/purchases", label: "Compras", active: pathname == "/mp/purchases" }]
      : []),
    ...(beta
      ? [
          {
            href: "/facca",
            label: "FACCA",
            active: pathname == "/facca" || !!pathname?.startsWith("/facca/manager"),
          },
          { href: "/facca/devedores", label: "Quem deve", active: pathname == "/facca/devedores" },
        ]
      : []),
  ];

  return (
    <header
      className={cn(
        "sticky top-0 z-40 w-full bg-card text-card-foreground",
        // na loja a cor do cabeçalho continua pela faixa de categorias e atalhos
        !store && "border-b shadow-sm",
      )}
    >
      <div className="mx-auto flex max-w-6xl items-center gap-3 px-3 pb-2 pt-3 md:gap-6 md:px-6 md:pb-1">
        <div className="md:hidden">
          <ProfileSheet />
        </div>
        <Link href="/mp" aria-label="FACCA, página inicial" className="hidden shrink-0 md:block">
          <FaccaLogo />
        </Link>
        <SearchBar className="flex-1 md:max-w-2xl" />
        <div className="md:hidden">
          <NoticesButton />
        </div>
        <div className="hidden items-center gap-5 md:ml-auto md:flex">
          <ProfileSheet showName />
          <NoticesButton desktop />
          <Sheet>
            <SheetTrigger asChild>
              <button type="button" className="relative p-1" aria-label={`Carrinho, ${cartCount} itens`}>
                <ShoppingCartIcon className="size-6" />
                <CountBadge count={cartCount} />
              </button>
            </SheetTrigger>
            <Cart />
          </Sheet>
          <Sheet>
            <SheetTrigger asChild>
              <button type="button" className="flex items-center gap-1.5 p-1 text-sm font-semibold">
                <MenuIcon className="size-6" /> Mais
              </button>
            </SheetTrigger>
            <MenuContent />
          </Sheet>
        </div>
      </div>
      <nav className="mx-auto hidden max-w-6xl gap-6 px-6 pb-2 text-sm md:flex" aria-label="Seções">
        {desktopLinks.map((link) => (
          <Link
            key={link.href}
            href={link.href}
            className={cn(
              "border-b-2 py-1 text-muted-foreground hover:text-foreground",
              link.active ? "border-highlight font-semibold text-foreground" : "border-transparent",
            )}
          >
            {link.label}
          </Link>
        ))}
      </nav>
    </header>
  );
};

export default Header;
