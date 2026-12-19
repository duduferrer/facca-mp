"use client";
import {
  CircleDollarSignIcon,
  CircleUserRound,
  HandCoinsIcon,
  LandmarkIcon,
  ListOrderedIcon,
  ArrowLeftRightIcon,
  ReceiptIcon,
  LogInIcon,
  LogOutIcon,
  MoonIcon,
  ShieldCheckIcon,
  ShoppingBagIcon,
  StoreIcon,
  WifiIcon,
} from "lucide-react";
import { SheetClose, SheetContent, SheetHeader } from "./ui/sheet";
import { Switch } from "./ui/switch";
import { Avatar, AvatarFallback, AvatarImage } from "./ui/avatar";
import { Button } from "./ui/button";
import { signIn, signOut, useSession } from "next-auth/react";
import { useTheme } from "next-themes";
import { useState, useEffect, useContext } from "react";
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
  const { setTheme, theme } = useTheme();
  const [isChecked, setChecked] = useState(false);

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

  useEffect(() => {
    theme == "dark" ? setChecked(true) : setChecked(false);
  }, []);
  useEffect(() => {
    isChecked ? setTheme("dark") : setTheme("light");
    localStorage.setItem("theme-isChecked", isChecked.toString());
  }, [isChecked]);

  return (
    <SheetContent side={"left"} className="justify-center overflow-auto">
      <div className="flex items-center justify-between mb-12 mt-5">
        <SheetHeader className="text-2xl font-bold">Menu</SheetHeader>
        <div className="flex gap-2 items-center">
          <Switch onCheckedChange={setChecked} checked={isChecked} />
          <MoonIcon size={20} />
        </div>
      </div>
      <div className="mt-4 flex flex-col">
        <div className="mb-4">
          {status == "unauthenticated" ? (
            <div>
              <p className="font-bold">Bem-vindo! </p>
              <p>
                Clique em <span className="font-semibold">Entrar</span> para
                fazer login.{" "}
              </p>
            </div>
          ) : (
            <>
              <div className="flex items-center gap-4">
                <Avatar>
                  <AvatarImage
                    src={data?.user?.image?.toString()}
                    alt={data?.user?.name?.toString().split(" ")[0]}
                  />
                  <AvatarFallback>
                    {data?.user?.name?.toString().slice(0, 1).toUpperCase()}
                  </AvatarFallback>
                </Avatar>
                <p>
                  Olá,{" "}
                  <span className="font-semibold">
                    {data?.user?.name?.toString().split(" ")[0].toUpperCase()}!
                  </span>
                </p>
              </div>
              <div className="py-5 space-y-1">
                <p>
                  Saldo MP:{" "}
                  <span className="font-semibold text-lg">{balance}</span>
                </p>
                {beta && faccaBalance !== undefined && faccaBalance !== null ? (
                  <p>
                    Saldo FACCA:{" "}
                    <span
                      className={`font-semibold text-lg ${faccaBalance < 0 ? "text-destructive" : ""}`}
                    >
                      {BRL.format(faccaBalance)}
                    </span>
                  </p>
                ) : (
                  <></>
                )}
              </div>
            </>
          )}
        </div>
        {status == "unauthenticated" ? (
          <Button variant={"outline"} onClick={handleLoginClick}>
            <LogInIcon className="mr-2" /> Entrar
          </Button>
        ) : (
          <div>
            <SheetClose asChild>
              <Link href={"/mp/purchases"}>
                <Button className="w-full mb-2" variant={"outline"}>
                  <ShoppingBagIcon className="mr-2" /> Compras
                </Button>
              </Link>
            </SheetClose>
            <SheetClose asChild>
              <Link href={"/mp/profile"}>
                <Button className="w-full mb-2" variant={"outline"}>
                  <CircleUserRound className="mr-2" /> Perfil
                </Button>
              </Link>
            </SheetClose>
            {canManage(data?.user.role) ? (
              <SheetClose asChild>
                <Link href={"/mp/manager"}>
                  <Button className="w-full mb-2" variant={"outline"}>
                    <ShieldCheckIcon className="mr-2" /> Gerência
                  </Button>
                </Link>
              </SheetClose>
            ) : (
              <></>
            )}
            <SheetClose asChild>
              <Link href={"/mp"}>
                <Button className="w-full mb-2" variant={"outline"}>
                  <StoreIcon className="mr-2" /> Marketplace
                </Button>
              </Link>
            </SheetClose>
            {beta ? (
              <>
                <SheetClose asChild>
                  <Link href={"/facca"}>
                    <Button className="w-full mb-2" variant={"outline"}>
                      <LandmarkIcon className="mr-2" /> FACCA
                    </Button>
                  </Link>
                </SheetClose>
                <SheetClose asChild>
                  <Link href={"/facca/devedores"}>
                    <Button className="w-full mb-2" variant={"outline"}>
                      <ListOrderedIcon className="mr-2" /> Quem deve
                    </Button>
                  </Link>
                </SheetClose>
              </>
            ) : (
              <></>
            )}

            <Button
              className="w-full mb-2"
              variant={"outline"}
              onClick={handlePaymentClick}
            >
              <CircleDollarSignIcon className="mr-2" /> Pagar marketplace
            </Button>
            {paymentVisible ? (
              <PaymentQrCode
                // Saldo negativo = valor a pagar
                pix={Number(amount) < 0 ? generatePixMP(amount, userId) : null}
                title={`Pix do marketplace: ${BRL.format(Math.abs(Number(amount)))}`}
                emptyMessage="Não há valores pendentes no marketplace"
              />
            ) : (
              <></>
            )}
            {beta && paymentVisible ? (
              <PayForSomeone kind="MP" userId={userId} />
            ) : (
              <></>
            )}
            {beta ? (
              <>
                <Button
                  className="w-full mb-2"
                  variant={"outline"}
                  onClick={handleFaccaPaymentClick}
                >
                  <HandCoinsIcon className="mr-2" /> Pagar FACCA
                </Button>
                {faccaPaymentVisible ? (
                  <PaymentQrCode
                    // Membro devendo: Pix já com o valor. Senão, Pix sem valor.
                    pix={generatePixFacca(
                      faccaBalance && faccaBalance < 0
                        ? String(-faccaBalance)
                        : undefined,
                    )}
                    title={
                      faccaBalance && faccaBalance < 0
                        ? `Pix da FACCA: ${BRL.format(-faccaBalance)}`
                        : "Pix da FACCA (digite o valor no app do banco)"
                    }
                    emptyMessage="Pix da FACCA não configurado"
                  />
                ) : (
                  <></>
                )}
                {faccaPaymentVisible ? (
                  <PayForSomeone kind="FACCA" userId={userId} />
                ) : (
                  <></>
                )}
                <SheetClose asChild>
                  <Link href={"/facca/transferir"}>
                    <Button className="w-full mb-2" variant={"outline"}>
                      <ArrowLeftRightIcon className="mr-2" /> Transferir saldo
                    </Button>
                  </Link>
                </SheetClose>
                <SheetClose asChild>
                  <Link href={"/mp/dispositivos"}>
                    <Button className="w-full mb-2" variant={"outline"}>
                      <WifiIcon className="mr-2" /> Meus dispositivos (Wi-Fi)
                    </Button>
                  </Link>
                </SheetClose>
                <SheetClose asChild>
                  <Link href={"/facca/reembolso"}>
                    <Button className="w-full mb-2" variant={"outline"}>
                      <ReceiptIcon className="mr-2" /> Reembolso
                    </Button>
                  </Link>
                </SheetClose>
              </>
            ) : (
              <></>
            )}
            <InstallAppButton />
            <Button
              className="w-full mb-2"
              variant={"outline"}
              onClick={handleLogoutClick}
            >
              <LogOutIcon className="mr-2" /> Sair
            </Button>
          </div>
        )}
      </div>
      <footer className="text-xs flex absolute bottom-0 w-9/12 justify-between invisible">
        <Link href={"/policy"}>Politicas de Privacidade</Link>
        <Link href={"/terms"}>Termos de Serviço</Link>
      </footer>
    </SheetContent>
  );
};

export default MenuContent;
