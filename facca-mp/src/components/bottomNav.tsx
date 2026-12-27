"use client";
import { HomeIcon, LandmarkIcon, MenuIcon, ShoppingBagIcon, ShoppingCartIcon } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useSession } from "next-auth/react";
import { ReactNode } from "react";
import { Sheet, SheetTrigger } from "./ui/sheet";
import Cart from "./cart";
import MenuContent from "./menuContent";
import CountBadge from "./cartBadge";
import { isStorePath, useBetaAccess, useCartCount } from "@/hooks/use-app-shell";
import { cn } from "@/lib/utils";

const itemClass = (active: boolean) =>
  cn(
    "flex flex-1 flex-col items-center justify-center gap-0.5 py-1.5 text-[11px] leading-tight",
    active ? "font-bold text-primary" : "text-muted-foreground",
  );

const NavIcon = ({ active, children }: { active: boolean; children: ReactNode }) => (
  <span
    className={cn(
      "relative grid h-7 w-12 place-items-center rounded-full transition-colors",
      active && "bg-highlight/20",
    )}
  >
    {children}
  </span>
);

// Barra fixa embaixo, só no celular: Início, Compras, Carrinho, FACCA (beta) e Mais.
const BottomNav = () => {
  const pathname = usePathname();
  const { status } = useSession();
  const beta = useBetaAccess();
  const cartCount = useCartCount();
  const logged = status == "authenticated";

  const home = isStorePath(pathname);
  const purchases = pathname == "/mp/purchases";
  const facca = !!pathname?.startsWith("/facca");

  return (
    <nav
      aria-label="Menu principal"
      className="fixed inset-x-0 bottom-0 z-40 border-t bg-card pb-[env(safe-area-inset-bottom)] text-card-foreground shadow-[0_-2px_8px_rgba(0,0,0,0.06)] md:hidden"
    >
      <div className="mx-auto flex max-w-md">
        <Link href="/mp" className={itemClass(home)} aria-current={home ? "page" : undefined}>
          <NavIcon active={home}>
            <HomeIcon className="size-6" />
          </NavIcon>
          Início
        </Link>
        {logged ? (
          <Link
            href="/mp/purchases"
            className={itemClass(purchases)}
            aria-current={purchases ? "page" : undefined}
          >
            <NavIcon active={purchases}>
              <ShoppingBagIcon className="size-6" />
            </NavIcon>
            Compras
          </Link>
        ) : (
          <></>
        )}
        <Sheet>
          <SheetTrigger asChild>
            <button type="button" className={itemClass(false)}>
              <NavIcon active={false}>
                <ShoppingCartIcon className="size-6" />
                <CountBadge count={cartCount} className="right-0" />
              </NavIcon>
              Carrinho
            </button>
          </SheetTrigger>
          <Cart />
        </Sheet>
        {beta ? (
          <Link href="/facca" className={itemClass(facca)} aria-current={facca ? "page" : undefined}>
            <NavIcon active={facca}>
              <LandmarkIcon className="size-6" />
            </NavIcon>
            FACCA
          </Link>
        ) : (
          <></>
        )}
        <Sheet>
          <SheetTrigger asChild>
            <button type="button" className={itemClass(false)}>
              <NavIcon active={false}>
                <MenuIcon className="size-6" />
              </NavIcon>
              Mais
            </button>
          </SheetTrigger>
          <MenuContent />
        </Sheet>
      </div>
    </nav>
  );
};

export default BottomNav;
