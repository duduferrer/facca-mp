"use client";
import { ReactNode } from "react";
import { useSession } from "next-auth/react";
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from "./ui/sheet";
import PaymentQrCode from "./ui/paymentQrCode";
import PayForSomeone from "./payForSomeone";
import { BRL } from "@/app/utils/convertAsCurrency";
import { generatePixMP } from "@/app/utils/pixGenerator";
import { useBetaAccess } from "@/hooks/use-app-shell";

// Painel de baixo com o Pix do marketplace (o mesmo do menu "Pagar marketplace").
// children é o botão que abre o painel.
const PayMpSheet = ({ children }: { children: ReactNode }) => {
  const { data } = useSession();
  const beta = useBetaAccess();
  const balance = Number(data?.user.balance ?? 0);
  const userId = data?.user.id ?? "";
  return (
    <Sheet>
      <SheetTrigger asChild>{children}</SheetTrigger>
      <SheetContent side="bottom" className="max-h-[90dvh] overflow-auto rounded-t-2xl pb-8">
        <div className="mx-auto -mt-2 mb-4 h-1.5 w-10 rounded-full bg-border" />
        <SheetTitle className="mb-4 text-xl">Pagar marketplace</SheetTitle>
        <div className="mx-auto max-w-md">
          <PaymentQrCode
            // Saldo negativo = valor a pagar
            pix={balance < 0 ? generatePixMP(balance.toFixed(2), userId) : null}
            title={`Pix do marketplace: ${BRL.format(Math.abs(balance))}`}
            emptyMessage="Não há valores pendentes no marketplace"
          >
            {beta && userId ? <PayForSomeone kind="MP" userId={userId} /> : null}
          </PaymentQrCode>
        </div>
      </SheetContent>
    </Sheet>
  );
};

export default PayMpSheet;
