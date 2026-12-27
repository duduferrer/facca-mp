"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { FaccaSymbol } from "./faccaLogo";
import CountBadge from "./cartBadge";
import { getMyUnreadNoticeCount } from "@/app/utils/db/notices";
import { useBetaAccess } from "@/hooks/use-app-shell";
import { cn } from "@/lib/utils";

// Evento que a página Avisos dispara depois de marcar tudo como lido
export const NOTICES_READ_EVENT = "facca:avisos-lidos";
const POLL_MS = 60_000;

// A xícara da FACCA no cabeçalho funciona de sino: mostra quantos avisos não
// foram lidos e abre a página Avisos. Balança ao abrir o site (se houver aviso
// não lido) e quando chega aviso novo; o vapor sobe enquanto houver não lidos.
// Sem acesso aos avisos (fora do beta ou sem login), volta a ser só o logo que
// leva ao início (no computador, some).
const NoticesButton = ({ desktop = false }: { desktop?: boolean }) => {
  const beta = useBetaAccess();
  const pathname = usePathname();
  const [count, setCount] = useState(0);
  const [ring, setRing] = useState(0); // muda a chave para tocar de novo
  const lastCount = useRef<number | null>(null);

  useEffect(() => {
    if (!beta) return;
    let alive = true;
    const load = () =>
      getMyUnreadNoticeCount()
        .then((n) => {
          if (!alive || n === null) return;
          const before = lastCount.current;
          lastCount.current = n;
          setCount(n);
          // primeira leitura com aviso, ou chegou aviso novo
          if ((before === null && n > 0) || (before !== null && n > before)) {
            setRing((r) => r + 1);
          }
        })
        .catch(() => {});
    load();
    const timer = setInterval(load, POLL_MS);
    const onFocus = () => document.visibilityState == "visible" && load();
    const onRead = () => {
      lastCount.current = 0;
      setCount(0);
    };
    document.addEventListener("visibilitychange", onFocus);
    window.addEventListener(NOTICES_READ_EVENT, onRead);
    return () => {
      alive = false;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onFocus);
      window.removeEventListener(NOTICES_READ_EVENT, onRead);
    };
  }, [beta, pathname]);

  if (!beta) {
    return desktop ? (
      <></>
    ) : (
      <Link href="/mp" aria-label="FACCA, página inicial" className="shrink-0">
        <FaccaSymbol className="h-9 w-auto" />
      </Link>
    );
  }

  return (
    <Link
      href="/mp/avisos"
      aria-label={count ? `Avisos, ${count} não lidos` : "Avisos"}
      className="relative shrink-0 p-0.5"
    >
      <span
        key={ring}
        className={cn("block", ring > 0 && "facca-cup-ring", count > 0 && "facca-cup-steaming")}
      >
        <FaccaSymbol className={desktop ? "h-7 w-auto" : "h-9 w-auto"} />
      </span>
      <CountBadge count={count} max={9} />
    </Link>
  );
};

export default NoticesButton;
