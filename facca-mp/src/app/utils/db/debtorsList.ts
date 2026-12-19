"use server";
import { getCurrentUser } from "@/lib/auth";
import { db } from "@/lib/prisma";
import { roundMoney } from "@/lib/faccaFees";
import { allFaccaBalances } from "./facca/balances";

export interface PublicDebtor {
  name: string;
  debt: number; // sempre positivo
  isMe: boolean;
}

export interface DebtorsLists {
  facca: PublicDebtor[];
  mp: PublicDebtor[];
}

/**
 * Quem está devendo na FACCA e no marketplace, do maior para o menor.
 * Qualquer pessoa logada vê. Só nome e valor.
 */
export const getDebtorsLists = async (): Promise<DebtorsLists | null> => {
  const user = await getCurrentUser();
  if (!user) return null;
  const [facca, mpUsers] = await Promise.all([
    allFaccaBalances(),
    db.user.findMany({
      where: { balance: { lt: 0 } },
      orderBy: { balance: "asc" },
      select: { id: true, name: true, email: true, balance: true },
    }),
  ]);
  return {
    facca: facca
      .filter((m) => m.balance < 0)
      .sort((a, b) => a.balance - b.balance)
      .map((m) => ({
        name: m.name,
        debt: roundMoney(-m.balance),
        isMe: m.userId == user.id,
      })),
    mp: mpUsers.map((u) => ({
      name: u.name ?? u.email?.split("@")[0] ?? "Sem nome",
      debt: roundMoney(-Number(u.balance)),
      isMe: u.id == user.id,
    })),
  };
};

/** Saldo da FACCA de quem está logado, ou null se não for membro. */
export const getMyFaccaBalance = async (): Promise<number | null> => {
  const user = await getCurrentUser();
  if (!user) return null;
  const balances = await allFaccaBalances();
  return balances.find((m) => m.userId == user.id)?.balance ?? null;
};
