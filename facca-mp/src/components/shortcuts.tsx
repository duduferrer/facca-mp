"use client";
import {
  ArrowLeftRightIcon,
  ChevronRightIcon,
  CircleDollarSignIcon,
  HandCoinsIcon,
  ListOrderedIcon,
  LogInIcon,
  ReceiptIcon,
  ShieldCheckIcon,
  ShoppingBagIcon,
  WifiIcon,
} from "lucide-react";
import Link from "next/link";
import { forwardRef, ReactNode } from "react";
import { signIn, useSession } from "next-auth/react";
import PayMpSheet from "./payMpSheet";
import { BRL } from "@/app/utils/convertAsCurrency";
import { canManage } from "@/lib/roles";
import { useBetaAccess } from "@/hooks/use-app-shell";

const circleClass =
  "grid size-14 place-items-center rounded-full border bg-card text-primary shadow-sm transition-colors group-hover:bg-accent dark:text-highlight";

type ItemProps = { icon: ReactNode; label: string };

const ShortcutInner = ({ icon, label }: ItemProps) => (
  <>
    <span className={circleClass}>{icon}</span>
    <span className="w-16 text-center text-xs leading-tight">{label}</span>
  </>
);

const itemClass = "group flex shrink-0 flex-col items-center gap-1.5";

const ShortcutLink = ({ href, ...props }: ItemProps & { href: string }) => (
  <Link href={href} className={itemClass}>
    <ShortcutInner {...props} />
  </Link>
);

const ShortcutButton = forwardRef<
  HTMLButtonElement,
  ItemProps & React.ButtonHTMLAttributes<HTMLButtonElement>
>(({ icon, label, ...rest }, ref) => (
  <button ref={ref} type="button" className={itemClass} {...rest}>
    <ShortcutInner icon={icon} label={label} />
  </button>
));
ShortcutButton.displayName = "ShortcutButton";

const iconClass = "size-6";

// Faixa da loja abaixo das abas: o saldo em destaque (como a faixa "meli+")
// e os atalhos em círculos com rótulo.
const Shortcuts = () => {
  const { status, data } = useSession();
  const beta = useBetaAccess();
  if (status == "loading") return <div className="h-[7.5rem]" />;

  if (status != "authenticated") {
    return (
      <button
        type="button"
        onClick={() => signIn()}
        className="mt-3 flex w-full items-center gap-3 rounded-full bg-highlight px-4 py-2.5 text-left text-sm font-semibold text-highlight-foreground"
      >
        <LogInIcon className="size-5" />
        <span className="flex-1">Entre para comprar e ver seu saldo</span>
        <ChevronRightIcon className="size-5" />
      </button>
    );
  }

  const balance = Number(data?.user.balance ?? 0);
  return (
    <>
      <PayMpSheet>
        <button
          type="button"
          className="mt-3 flex w-full items-center gap-3 rounded-full bg-highlight px-4 py-2.5 text-left text-sm text-highlight-foreground"
        >
          <span className="font-display text-base font-semibold">Saldo MP</span>
          <span className="flex-1 font-bold">{BRL.format(balance)}</span>
          <span className="font-semibold">{balance < 0 ? "Pagar" : "Ver Pix"}</span>
          <ChevronRightIcon className="size-5" />
        </button>
      </PayMpSheet>
      <div className="-mx-3 mt-4 flex gap-3 overflow-x-auto px-3 pb-1 [scrollbar-width:none] md:mx-0 md:px-0 [&::-webkit-scrollbar]:hidden">
        <PayMpSheet>
          <ShortcutButton
            icon={<CircleDollarSignIcon className={iconClass} />}
            label="Pagar MP"
          />
        </PayMpSheet>
        {beta ? (
          <>
            <ShortcutLink
              href="/pix/facca"
              icon={<HandCoinsIcon className={iconClass} />}
              label="Pagar FACCA"
            />
            <ShortcutLink
              href="/facca/devedores"
              icon={<ListOrderedIcon className={iconClass} />}
              label="Quem deve"
            />
            <ShortcutLink
              href="/facca/transferir"
              icon={<ArrowLeftRightIcon className={iconClass} />}
              label="Transferir"
            />
            <ShortcutLink
              href="/facca/reembolso"
              icon={<ReceiptIcon className={iconClass} />}
              label="Reembolso"
            />
            <ShortcutLink
              href="/mp/dispositivos"
              icon={<WifiIcon className={iconClass} />}
              label="Wi-Fi"
            />
          </>
        ) : (
          <></>
        )}
        <ShortcutLink
          href="/mp/purchases"
          icon={<ShoppingBagIcon className={iconClass} />}
          label="Compras"
        />
        {canManage(data?.user.role) ? (
          <ShortcutLink
            href="/mp/manager"
            icon={<ShieldCheckIcon className={iconClass} />}
            label="Gerência"
          />
        ) : (
          <></>
        )}
      </div>
    </>
  );
};

export default Shortcuts;
