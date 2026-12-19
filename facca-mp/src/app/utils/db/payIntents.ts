"use server";
import { getBetaUser } from "@/lib/beta";
import { db } from "@/lib/prisma";
import { getManager } from "@/lib/auth";
import { roundMoney } from "@/lib/faccaFees";
import { allFaccaBalances } from "./facca/balances";

type Kind = "MP" | "FACCA";

export interface PayTarget {
  id: string; // MP: id do usuário; FACCA: id do membro
  name: string;
  debt: number; // quanto deve (0 se não deve)
}

export interface PayTargets {
  targets: PayTarget[];
  lastTargetId: string | null; // última pessoa escolhida
  myDebt: number;
}

/**
 * Pessoas para quem dá para pagar, com quanto cada uma deve, e a última
 * escolhida por quem está logado.
 */
export const getPayTargets = async (kind: Kind): Promise<PayTargets | null> => {
  const user = await getBetaUser();
  if (!user || (kind != "MP" && kind != "FACCA")) return null;
  const last = await db.payIntent.findFirst({
    where: { payerUserId: user.id, kind },
    orderBy: { createdAt: "desc" },
  });
  if (kind == "MP") {
    const users = await db.user.findMany({
      select: { id: true, name: true, email: true, balance: true },
    });
    const me = users.find((u) => u.id == user.id);
    return {
      targets: users
        .filter((u) => u.id != user.id)
        .map((u) => ({
          id: u.id,
          name: u.name ?? u.email?.split("@")[0] ?? "Sem nome",
          debt: Math.max(0, roundMoney(-Number(u.balance))),
        }))
        .sort((a, b) => a.name.localeCompare(b.name, "pt-BR")),
      lastTargetId: last?.targetUserId ?? null,
      myDebt: Math.max(0, roundMoney(-Number(me?.balance ?? 0))),
    };
  }
  const balances = await allFaccaBalances();
  const me = balances.find((m) => m.userId == user.id);
  return {
    targets: balances
      .filter((m) => m.userId != user.id)
      .map((m) => ({ id: m.id, name: m.name, debt: Math.max(0, roundMoney(-m.balance)) }))
      .sort((a, b) => a.name.localeCompare(b.name, "pt-BR")),
    lastTargetId: last?.targetMemberId ?? null,
    myDebt: Math.max(0, roundMoney(-(me?.balance ?? 0))),
  };
};

/**
 * Registra que a pessoa vai pagar "value" para outra (e, se quiser, a
 * própria dívida junto). Devolve o total do Pix.
 */
export const createPayIntent = async (
  kind: Kind,
  targetId: string,
  value: number,
  includeOwn: boolean,
): Promise<{ ok: true; total: number } | { ok: false; error: string }> => {
  const user = await getBetaUser();
  if (!user) return { ok: false, error: "Faça login." };
  const amount = roundMoney(Number(value));
  if (!Number.isFinite(amount) || amount <= 0 || amount > 9999.99) {
    return { ok: false, error: "Informe um valor maior que zero." };
  }
  const targets = await getPayTargets(kind);
  if (!targets) return { ok: false, error: "Opção inválida." };
  const target = targets.targets.find((t) => t.id == targetId);
  if (!target) return { ok: false, error: "Escolha para quem vai pagar." };
  const ownValue = includeOwn ? targets.myDebt : 0;
  await db.payIntent.create({
    data: {
      payerUserId: user.id,
      kind,
      targetUserId: kind == "MP" ? target.id : null,
      targetMemberId: kind == "FACCA" ? target.id : null,
      value: amount,
      ownValue,
    },
  });
  return { ok: true, total: roundMoney(amount + ownValue) };
};

export interface OpenIntent {
  id: string;
  payerUserId: string;
  payerMemberId: string | null;
  payerName: string;
  targetId: string;
  targetName: string;
  value: number;
  ownValue: number;
  total: number;
}

/** "Pagar para alguém" ainda não usados (últimos 45 dias). Só gerentes. */
export const getOpenPayIntents = async (kind: Kind): Promise<OpenIntent[] | undefined> => {
  const manager = await getManager();
  if (!manager) return undefined;
  const since = new Date(Date.now() - 45 * 86400000);
  const intents = await db.payIntent.findMany({
    where: { kind, usedAt: null, createdAt: { gte: since } },
    include: { payer: { select: { name: true, email: true, faccaMember: true } } },
    orderBy: { createdAt: "asc" },
  });
  const ids = intents.map((i) => (kind == "MP" ? i.targetUserId : i.targetMemberId) ?? "");
  const names = new Map<string, string>(
    kind == "MP"
      ? (await db.user.findMany({ where: { id: { in: ids } } })).map((u) => [
          u.id,
          u.name ?? u.email ?? "Sem nome",
        ])
      : (await db.faccaMember.findMany({ where: { id: { in: ids } } })).map((m) => [
          m.id,
          m.name,
        ]),
  );
  return intents.map((i) => {
    const targetId = (kind == "MP" ? i.targetUserId : i.targetMemberId) ?? "";
    return {
      id: i.id,
      payerUserId: i.payerUserId,
      payerMemberId: i.payer.faccaMember?.id ?? null,
      payerName: i.payer.name ?? i.payer.email ?? "Sem nome",
      targetId,
      targetName: names.get(targetId) ?? "?",
      value: Number(i.value),
      ownValue: Number(i.ownValue),
      total: roundMoney(Number(i.value) + Number(i.ownValue)),
    };
  });
};
