"use client";

import { useContext, useEffect, useState } from "react";
import { useSession } from "next-auth/react";
import { CartContext } from "@/app/providers/cartProvider";
import { getMyBetaAccess } from "@/app/utils/db/beta";

// Quantos itens há no carrinho (soma das quantidades).
export const useCartCount = () => {
  const { products } = useContext(CartContext);
  return products.reduce((acc, prod) => acc + prod.quantity, 0);
};

// A pessoa logada vê as funções beta? Uma consulta por sessão do navegador,
// dividida entre o cabeçalho, o menu de baixo e os atalhos.
let betaCache: { userId: string; promise: Promise<boolean> } | null = null;
export const useBetaAccess = () => {
  const { status, data } = useSession();
  const userId = data?.user?.id ?? "";
  const [beta, setBeta] = useState(false);
  useEffect(() => {
    if (status != "authenticated" || !userId) {
      setBeta(false);
      return;
    }
    if (!betaCache || betaCache.userId != userId) {
      betaCache = { userId, promise: getMyBetaAccess().catch(() => false) };
    }
    let alive = true;
    betaCache.promise.then((on) => alive && setBeta(on));
    return () => {
      alive = false;
    };
  }, [status, userId]);
  return beta;
};

// Iniciais para o avatar, como "EF" para "Eduardo Ferrer".
export const initialsOf = (name?: string | null) => {
  const parts = (name ?? "").trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return "";
  const first = parts[0][0] ?? "";
  const last = parts.length > 1 ? parts[parts.length - 1][0] ?? "" : "";
  return (first + last).toUpperCase();
};

// Páginas da loja, onde a busca filtra a lista na hora.
export const isStorePath = (pathname: string | null) =>
  pathname == "/mp" || !!pathname?.startsWith("/mp/category/");
