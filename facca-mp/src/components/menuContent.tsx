"use client";
import {
  BellIcon,
  CircleDollarSignIcon,
  CircleUserRound,
  HandCoinsIcon,
  LandmarkIcon,
  ListOrderedIcon,
  ArrowLeftRightIcon,
  ReceiptIcon,
  LogInIcon,
  LogOutIcon,
  ShieldCheckIcon,
  ShoppingBagIcon,
  StoreIcon,
  WifiIcon,
} from "lucide-react";
import { SheetClose, SheetContent, SheetTitle } from "./ui/sheet";
import ThemeSwitch from "./themeSwitch";
import UserAvatar from "./userAvatar";
import { sheetRowClass } from "./profileSheet";
import { cn } from "@/lib/utils";
import { Button } from "./ui/button";
import { signIn, signOut, useSession } from "next-auth/react";
import { useState, useEffect, useContext, ReactNode } from "react";
import { BRL } from "@/app/utils/convertAsCurrency";
import { CartContext } from "@/app/providers/cartProvider";
import Link from "next/link";
import PaymentQrCode from "./ui/paymentQrCode";
import PayForSomeone from "./payForSomeone";
import InstallAppButton from "./installAppButton";
import { generatePixFacca, generatePixMP } from "@/app/utils/pixGenerator";
import { canManage } from "@/lib/roles";
import { getMyFaccaBalance } from "@/app/utils/db/debtorsList";
import { getMyBetaAccess } from "@/app/utils/db/beta";

const Row = ({
  href,
  icon,
  children,
}: {
  href: string;
  icon: ReactNode;
  children: ReactNode;
}) => (
  <SheetClose asChild>
    <Link href={href} className={sheetRowClass}>
      {icon}
      {children}
    </Link>
  </SheetClose>
);
const iconClass = "size-5 shrink-0";

const MenuContent = () => {
  const { setProducts, products } = useContext(CartContext);
  const [paymentVisible, setPaymentVisible] = useState(false);
  const [faccaPaymentVisible, setFaccaPaymentVisible] = useState(false);
  // Saldo da FACCA: undefined = carregando, null = não é membro
  const [faccaBalance, setFaccaBalance] = useState<number | null>();
  const [amount, setAmount] = useState("");
  const [userId, setUserId] = useState("");
  // Funções novas (beta): só para gerentes e beta testers, até liberar para todos
  const [beta, setBeta] = useState(false);
  const handleLoginClick = async () => {
    await signIn();
  };
  const handleLogoutClick = async () => {
    await signOut();
    setProducts([]);
  };
  const handlePaymentClick = () => {
    setPaymentVisible(!paymentVisible);
  };
  const handleFaccaPaymentClick = () => {
    setFaccaPaymentVisible(!faccaPaymentVisible);
  };
  const { status, data } = useSession();

  const [balance, setBalance] = useState(
    BRL.format(Number(data?.user.balance)),
  );

  useEffect(() => {
    if (data) {
      setBalance(BRL.format(Number(data.user.balance)));
      setAmount(data.user.balance.toFixed(2).toString());
      setUserId(data.user.id);
    }
  }, [products, data]);

  useEffect(() => {
    if (status == "authenticated") {
      getMyBetaAccess().then((on) => {
        setBeta(on);
        if (on) getMyFaccaBalance().then(setFaccaBalance);
      });
    }
  }, [status]);


  // "Mais": a lista completa, em linhas com ícone, como a aba "Mais" do Mercado Livre.
  return (
    <SheetContent side={"right"} className="w-full overflow-auto px-4 sm:max-w-sm">
      <SheetTitle className="mb-4 mt-1 text-2xl">Mais</SheetTitle>
      {status == "unauthenticated" ? (
        <div className="mb-4">
          <p className="font-bold">Bem-vindo!</p>
          <p className="mb-4">
            Toque em <span className="font-semibold">Entrar</span> para fazer login.
          </p>
          <Button className="h-12 w-full text-base" onClick={handleLoginClick}>
            <LogInIcon className="mr-2" /> Entrar
          </Button>
        </div>
      ) : (
        <div className="mb-2 flex items-center gap-3 rounded-xl bg-card p-3">
          <UserAvatar name={data?.user?.name} image={data?.user?.image} className="size-12" />
          <div className="min-w-0 flex-1">
            <p className="truncate font-semibold">
              Olá, {data?.user?.name?.toString().split(" ")[0]}!
            </p>
            <p className="text-sm">
              Saldo MP:{" "}
              <span className={cn("font-bold", Number(amount) < 0 && "text-destructive")}>
                {balance}
              </span>
            </p>
            {beta && faccaBalance !== undefined && faccaBalance !== null ? (
              <p className="text-sm">
                Saldo FACCA:{" "}
                <span className={cn("font-bold", faccaBalance < 0 && "text-destructive")}>
                  {BRL.format(faccaBalance)}
                </span>
              </p>
            ) : (
              <></>
            )}
          </div>
        </div>
      )}
      {status == "unauthenticated" ? (
        <></>
      ) : (
        <div>
          <p className="px-2 pb-1 pt-3 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            Loja
          </p>
          <Row href="/mp" icon={<StoreIcon className={iconClass} />}>
            Marketplace
          </Row>
          <Row href="/mp/purchases" icon={<ShoppingBagIcon className={iconClass} />}>
            Compras
          </Row>
          <button type="button" className={sheetRowClass} onClick={handlePaymentClick}>
            <CircleDollarSignIcon className={iconClass} /> Pagar marketplace
          </button>
          {paymentVisible ? (
            <div className="pt-3">
              <PaymentQrCode
                // Saldo negativo = valor a pagar
                pix={Number(amount) < 0 ? generatePixMP(amount, userId) : null}
                title={`Pix do marketplace: ${BRL.format(Math.abs(Number(amount)))}`}
                emptyMessage="Não há valores pendentes no marketplace"
              >
                {beta ? <PayForSomeone kind="MP" userId={userId} /> : null}
              </PaymentQrCode>
            </div>
          ) : (
            <></>
          )}
          {beta ? (
            <>
              <p className="border-t px-2 pb-1 pt-4 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                FACCA
              </p>
              <Row href="/facca" icon={<LandmarkIcon className={iconClass} />}>
                FACCA
              </Row>
              <Row href="/facca/devedores" icon={<ListOrderedIcon className={iconClass} />}>
                Quem deve
              </Row>
              <button type="button" className={sheetRowClass} onClick={handleFaccaPaymentClick}>
                <HandCoinsIcon className={iconClass} /> Pagar FACCA
              </button>
              {faccaPaymentVisible ? (
                <div className="pt-3">
                  <PaymentQrCode
                    // Membro devendo: Pix já com o valor. Senão, Pix sem valor.
                    pix={generatePixFacca(
                      faccaBalance && faccaBalance < 0 ? String(-faccaBalance) : undefined,
                    )}
                    title={
                      faccaBalance && faccaBalance < 0
                        ? `Pix da FACCA: ${BRL.format(-faccaBalance)}`
                        : "Pix da FACCA (digite o valor no app do banco)"
                    }
                    emptyMessage="Pix da FACCA não configurado"
                  >
                    <PayForSomeone kind="FACCA" userId={userId} />
                  </PaymentQrCode>
                </div>
              ) : (
                <></>
              )}
              <Row href="/facca/transferir" icon={<ArrowLeftRightIcon className={iconClass} />}>
                Transferir saldo
              </Row>
              <Row href="/facca/reembolso" icon={<ReceiptIcon className={iconClass} />}>
                Reembolso
              </Row>
              <Row href="/mp/dispositivos" icon={<WifiIcon className={iconClass} />}>
                Meus dispositivos (Wi-Fi)
              </Row>
            </>
          ) : (
            <></>
          )}
          <p className="border-t px-2 pb-1 pt-4 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            Conta
          </p>
          <Row href="/mp/profile" icon={<CircleUserRound className={iconClass} />}>
            Perfil
          </Row>
          {beta ? (
            <Row href="/mp/avisos" icon={<BellIcon className={iconClass} />}>
              Avisos
            </Row>
          ) : (
            <></>
          )}
          {canManage(data?.user.role) ? (
            <Row href="/mp/manager" icon={<ShieldCheckIcon className={iconClass} />}>
              Gerência
            </Row>
          ) : (
            <></>
          )}
        </div>
      )}
      <div className={cn(sheetRowClass, "mt-1")}>
        <ThemeSwitch withLabel />
      </div>
      <div className={status == "unauthenticated" ? "" : "mt-2 border-t pt-3"}>
        <InstallAppButton asRow />
        {status == "unauthenticated" ? (
          <></>
        ) : (
          <button
            type="button"
            className={cn(sheetRowClass, "text-destructive")}
            onClick={handleLogoutClick}
          >
            <LogOutIcon className={iconClass} /> Sair
          </button>
        )}
      </div>
    </SheetContent>
  );
};

export default MenuContent;
