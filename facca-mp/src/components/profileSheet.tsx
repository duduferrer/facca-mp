"use client";
import {
  CircleUserRoundIcon,
  LogInIcon,
  LogOutIcon,
  ShieldCheckIcon,
  ShoppingBagIcon,
  WifiIcon,
} from "lucide-react";
import Link from "next/link";
import { useContext, useEffect, useState } from "react";
import { signIn, signOut, useSession } from "next-auth/react";
import { Sheet, SheetClose, SheetContent, SheetTitle, SheetTrigger } from "./ui/sheet";
import { Button } from "./ui/button";
import UserAvatar from "./userAvatar";
import ThemeSwitch from "./themeSwitch";
import InstallAppButton from "./installAppButton";
import { BRL } from "@/app/utils/convertAsCurrency";
import { CartContext } from "@/app/providers/cartProvider";
import { canManage } from "@/lib/roles";
import { getMyFaccaBalance } from "@/app/utils/db/debtorsList";
import { useBetaAccess } from "@/hooks/use-app-shell";
import { cn } from "@/lib/utils";

export const sheetRowClass =
  "flex h-12 w-full items-center gap-4 rounded-lg px-2 text-left text-base hover:bg-accent hover:text-accent-foreground";

// Avatar no cabeçalho: ao tocar, abre por baixo o painel do perfil
// (nome, e-mail, saldos e atalhos da conta), como no app do Mercado Livre.
const ProfileSheet = ({ showName = false }: { showName?: boolean }) => {
  const { status, data } = useSession();
  const { setProducts } = useContext(CartContext);
  const beta = useBetaAccess();
  // Saldo da FACCA: undefined = carregando, null = não é membro
  const [faccaBalance, setFaccaBalance] = useState<number | null>();
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (open && beta) getMyFaccaBalance().then(setFaccaBalance);
  }, [open, beta]);

  const name = data?.user?.name;
  const firstName = name?.split(" ")[0];
  const balance = Number(data?.user?.balance ?? 0);

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        <button
          type="button"
          className="flex shrink-0 items-center gap-2 rounded-full"
          aria-label={status == "authenticated" ? `Perfil de ${name ?? ""}` : "Entrar"}
        >
          <UserAvatar
            name={status == "authenticated" ? name : null}
            image={status == "authenticated" ? data?.user?.image : null}
          />
          {showName ? (
            <span className="max-w-32 truncate text-sm font-semibold">
              {status == "authenticated" ? firstName : "Entrar"}
            </span>
          ) : (
            <></>
          )}
        </button>
      </SheetTrigger>
      <SheetContent
        side="bottom"
        className="max-h-[90dvh] overflow-auto rounded-t-2xl px-4 pb-8 sm:inset-x-auto sm:bottom-auto sm:right-4 sm:top-16 sm:w-96 sm:rounded-2xl sm:border"
      >
        <div className="mx-auto -mt-2 mb-4 h-1.5 w-10 rounded-full bg-border sm:hidden" />
        {status == "authenticated" ? (
          <>
            <div className="flex items-center gap-4 pb-4">
              <span className="relative">
                <UserAvatar name={name} image={data?.user?.image} className="size-16 text-2xl" />
                {data?.user?.member ? (
                  <span className="absolute -bottom-1 left-1/2 -translate-x-1/2 rounded-full bg-highlight px-1.5 text-[10px] font-bold leading-4 text-highlight-foreground">
                    membro
                  </span>
                ) : (
                  <></>
                )}
              </span>
              <div className="min-w-0">
                <SheetTitle className="truncate text-2xl">{name}</SheetTitle>
                <p className="truncate text-sm text-muted-foreground">{data?.user?.email}</p>
              </div>
            </div>
            <div className="mb-3 grid grid-cols-2 gap-2">
              <div className="rounded-xl bg-card p-3">
                <p className="text-xs text-muted-foreground">Saldo MP</p>
                <p className={cn("text-lg font-bold", balance < 0 && "text-destructive")}>
                  {BRL.format(balance)}
                </p>
              </div>
              {beta && faccaBalance !== undefined && faccaBalance !== null ? (
                <div className="rounded-xl bg-card p-3">
                  <p className="text-xs text-muted-foreground">Saldo FACCA</p>
                  <p
                    className={cn("text-lg font-bold", faccaBalance < 0 && "text-destructive")}
                  >
                    {BRL.format(faccaBalance)}
                  </p>
                </div>
              ) : (
                <></>
              )}
            </div>
            <div className="border-t pt-2">
              <SheetClose asChild>
                <Link href="/mp/profile" className={sheetRowClass}>
                  <CircleUserRoundIcon className="size-5" /> Configurar perfil
                </Link>
              </SheetClose>
              <SheetClose asChild>
                <Link href="/mp/purchases" className={sheetRowClass}>
                  <ShoppingBagIcon className="size-5" /> Minhas compras
                </Link>
              </SheetClose>
              {beta ? (
                <SheetClose asChild>
                  <Link href="/mp/dispositivos" className={sheetRowClass}>
                    <WifiIcon className="size-5" /> Meus dispositivos (Wi-Fi)
                  </Link>
                </SheetClose>
              ) : (
                <></>
              )}
              {canManage(data?.user.role) ? (
                <SheetClose asChild>
                  <Link href="/mp/manager" className={sheetRowClass}>
                    <ShieldCheckIcon className="size-5" /> Gerência
                  </Link>
                </SheetClose>
              ) : (
                <></>
              )}
              <div className={sheetRowClass}>
                <ThemeSwitch withLabel />
              </div>
            </div>
            <div className="mt-2 border-t pt-3">
              <InstallAppButton asRow />
              <button
                type="button"
                className={cn(sheetRowClass, "text-destructive")}
                onClick={async () => {
                  setProducts([]);
                  await signOut();
                }}
              >
                <LogOutIcon className="size-5" /> Sair
              </button>
            </div>
          </>
        ) : (
          <>
            <div className="flex items-center gap-4 pb-4">
              <UserAvatar className="size-16" />
              <div>
                <SheetTitle className="text-2xl">Bem-vindo!</SheetTitle>
                <p className="text-sm text-muted-foreground">
                  Entre com sua conta Google para comprar.
                </p>
              </div>
            </div>
            <Button className="mb-3 h-12 w-full text-base" onClick={() => signIn()}>
              <LogInIcon className="mr-2" /> Entrar
            </Button>
            <div className="border-t pt-2">
              <div className={sheetRowClass}>
                <ThemeSwitch withLabel />
              </div>
            </div>
          </>
        )}
      </SheetContent>
    </Sheet>
  );
};

export default ProfileSheet;
