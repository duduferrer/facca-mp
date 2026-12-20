"use server";
import { getBetaUser } from "@/lib/beta";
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
  /** Última mudança nos saldos (ISO), ou null se ainda não houve nenhuma. */
  faccaUpdatedAt: string | null;
  mpUpdatedAt: string | null;
}

const latest = (...dates: (Date | null | undefined)[]) => {
  const times = dates.filter((d): d is Date => !!d).map((d) => d.getTime());
  return times.length ? new Date(Math.max(...times)).toISOString() : null;
};

/**
 * Quando os saldos mudaram pela última vez. FACCA: pagamento, extra, saldo
 * inicial, afastamento aprovado ou afastamento longo lançado. MP: compra ou
 * lançamento no extrato.
 */
const lastUpdates = async () => {
  const [payment, extra, opening, absence, pause, operation, order] = await Promise.all([
    db.faccaPayment.aggregate({ _max: { createdAt: true } }),
    db.faccaExtra.aggregate({ _max: { createdAt: true } }),
    db.faccaOpening.aggregate({ _max: { createdAt: true } }),
    db.faccaAbsence.aggregate({ where: { status: "APPROVED" }, _max: { reviewedAt: true } }),
    db.faccaPause.aggregate({ _max: { createdAt: true } }),
    db.financialOperation.aggregate({ _max: { timeStamp: true } }),
    db.order.aggregate({ _max: { timeStamp: true } }),
  ]);
  return {
    faccaUpdatedAt: latest(
      payment._max.createdAt,
      extra._max.createdAt,
      opening._max.createdAt,
      absence._max.reviewedAt,
      pause._max.createdAt,
    ),
    mpUpdatedAt: latest(operation._max.timeStamp, order._max.timeStamp),
  };
};

/**
 * Quem está devendo na FACCA e no marketplace, do maior para o menor.
 * Qualquer pessoa logada vê. Só nome e valor.
 */
export const getDebtorsLists = async (): Promise<DebtorsLists | null> => {
  const user = await getBetaUser();
  if (!user) return null;
  const [facca, mpUsers, updates] = await Promise.all([
    allFaccaBalances(),
    db.user.findMany({
      where: { balance: { lt: 0 } },
      orderBy: { balance: "asc" },
      select: { id: true, name: true, email: true, balance: true },
    }),
    lastUpdates(),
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
    ...updates,
  };
};

/** Saldo da FACCA de quem está logado, ou null se não for membro. */
export const getMyFaccaBalance = async (): Promise<number | null> => {
  const user = await getBetaUser();
  if (!user) return null;
  const balances = await allFaccaBalances();
  return balances.find((m) => m.userId == user.id)?.balance ?? null;
};
