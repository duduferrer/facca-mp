"use server";
import { getBetaUser } from "@/lib/beta";
import { db } from "@/lib/prisma";
import { getManager } from "@/lib/auth";
import { roundMoney } from "@/lib/faccaFees";
import { allFaccaBalances } from "./facca/balances";
import { audit } from "@/lib/audit";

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
  // Última pessoa: a salva ao escolher; se não houver, a do último Pix gerado
  const saved = await db.user.findUnique({
    where: { id: user.id },
    select: { payLastMp: true, payLastFacca: true },
  });
  const last = await db.payIntent.findFirst({
    where: { payerUserId: user.id, kind },
    orderBy: { createdAt: "desc" },
  });
  const pickLast = (targets: PayTarget[], ...ids: (string | null | undefined)[]) =>
    ids.find((id) => id && targets.some((t) => t.id == id)) ?? null;
  if (kind == "MP") {
    const users = await db.user.findMany({
      select: { id: true, name: true, email: true, balance: true },
    });
    const me = users.find((u) => u.id == user.id);
    const targets = users
      .filter((u) => u.id != user.id)
      .map((u) => ({
        id: u.id,
        name: u.name ?? u.email?.split("@")[0] ?? "Sem nome",
        debt: Math.max(0, roundMoney(-Number(u.balance))),
      }))
      .sort((a, b) => a.name.localeCompare(b.name, "pt-BR"));
    return {
      targets,
      lastTargetId: pickLast(targets, saved?.payLastMp, last?.targetUserId),
      myDebt: Math.max(0, roundMoney(-Number(me?.balance ?? 0))),
    };
  }
  const balances = await allFaccaBalances();
  const me = balances.find((m) => m.userId == user.id);
  const targets = balances
    .filter((m) => m.userId != user.id)
    .map((m) => ({ id: m.id, name: m.name, debt: Math.max(0, roundMoney(-m.balance)) }))
    .sort((a, b) => a.name.localeCompare(b.name, "pt-BR"));
  return {
    targets,
    lastTargetId: pickLast(targets, saved?.payLastFacca, last?.targetMemberId),
    myDebt: Math.max(0, roundMoney(-(me?.balance ?? 0))),
  };
};

/**
 * Guarda na conta a pessoa escolhida em "Pagar para alguém", logo ao
 * escolher, para ela já vir marcada na próxima vez (em qualquer aparelho).
 * targetId vazio apaga a escolha.
 */
export const rememberPayTarget = async (
  kind: Kind,
  targetId: string,
): Promise<{ ok: true } | { ok: false; error: string }> => {
  const user = await getBetaUser();
  if (!user) return { ok: false, error: "Faça login." };
  if (kind != "MP" && kind != "FACCA") return { ok: false, error: "Opção inválida." };
  const id = String(targetId ?? "");
  if (id) {
    const exists =
      kind == "MP"
        ? id != user.id && !!(await db.user.findUnique({ where: { id }, select: { id: true } }))
        : !!(await db.faccaMember.findFirst({
            where: { id, OR: [{ userId: null }, { userId: { not: user.id } }] },
            select: { id: true },
          }));
    if (!exists) return { ok: false, error: "Pessoa não encontrada." };
  }
  await db.user.update({
    where: { id: user.id },
    data: kind == "MP" ? { payLastMp: id || null } : { payLastFacca: id || null },
  });
  return { ok: true };
};

export interface PayListItem {
  id: string;
  targetId: string;
  targetName: string;
  value: number;
  createdAt: string;
}

const targetNames = async (kind: Kind, ids: string[]) =>
  new Map<string, string>(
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

/** Lista de quem a pessoa está pagando, ainda pendente. */
export const getMyPayList = async (kind: Kind): Promise<PayListItem[] | null> => {
  const user = await getBetaUser();
  if (!user || (kind != "MP" && kind != "FACCA")) return null;
  const items = await db.payIntent.findMany({
    where: { payerUserId: user.id, kind, usedAt: null },
    orderBy: { createdAt: "asc" },
  });
  const ids = items.map((i) => (kind == "MP" ? i.targetUserId : i.targetMemberId) ?? "");
  const names = await targetNames(kind, ids);
  return items.map((i, n) => ({
    id: i.id,
    targetId: ids[n],
    targetName: names.get(ids[n]) ?? "?",
    value: Number(i.value),
    createdAt: i.createdAt.toISOString(),
  }));
};

/**
 * Põe uma pessoa na lista de quem está pagando, com o valor. Fica pendente
 * até o gerente dar baixa ou apagar, ou a própria pessoa apagar.
 */
export const addPayListItem = async (
  kind: Kind,
  targetId: string,
  value: number,
): Promise<{ ok: true } | { ok: false; error: string }> => {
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
  const item = await db.payIntent.create({
    data: {
      payerUserId: user.id,
      kind,
      targetUserId: kind == "MP" ? target.id : null,
      targetMemberId: kind == "FACCA" ? target.id : null,
      value: amount,
    },
  });
  await db.user.update({
    where: { id: user.id },
    data: kind == "MP" ? { payLastMp: target.id } : { payLastFacca: target.id },
  });
  await audit({
    action: `pagar-para-alguem.adicionar.${kind.toLowerCase()}`,
    target: { type: kind == "MP" ? "usuario" : "membro", id: target.id, name: target.name },
    details: { itemId: item.id, valor: amount },
  });
  return { ok: true };
};

/** A pessoa tira um item pendente da própria lista. */
export const removePayListItem = async (
  id: string,
): Promise<{ ok: true } | { ok: false; error: string }> => {
  const user = await getBetaUser();
  if (!user) return { ok: false, error: "Faça login." };
  const item = await db.payIntent.findFirst({
    where: { id: String(id), payerUserId: user.id },
  });
  if (!item) return { ok: false, error: "Item não encontrado." };
  if (item.usedAt) return { ok: false, error: "Esse pagamento já foi lançado." };
  await db.payIntent.delete({ where: { id: item.id } });
  await auditRemoved(item, "pagar-para-alguem.apagar");
  return { ok: true };
};

/** O gerente apaga um item pendente de qualquer pessoa. */
export const deletePayIntent = async (
  id: string,
): Promise<{ ok: true } | { ok: false; error: string }> => {
  const manager = await getManager();
  if (!manager) return { ok: false, error: "Sem permissão." };
  const item = await db.payIntent.findUnique({ where: { id: String(id) } });
  if (!item) return { ok: false, error: "Item não encontrado." };
  if (item.usedAt) return { ok: false, error: "Esse pagamento já foi lançado." };
  await db.payIntent.delete({ where: { id: item.id } });
  await auditRemoved(item, "pagar-para-alguem.apagar-gerente");
  return { ok: true };
};

const auditRemoved = async (
  item: { id: string; kind: Kind; payerUserId: string; targetUserId: string | null; targetMemberId: string | null; value: unknown },
  action: string,
) => {
  const kind = item.kind;
  const targetId = (kind == "MP" ? item.targetUserId : item.targetMemberId) ?? "";
  const names = await targetNames(kind, [targetId]);
  const payer = await db.user.findUnique({ where: { id: item.payerUserId } });
  await audit({
    action: `${action}.${kind.toLowerCase()}`,
    target: { type: "usuario", id: item.payerUserId, name: payer?.name ?? payer?.email ?? null },
    details: { itemId: item.id, para: names.get(targetId) ?? targetId, valor: Number(item.value) },
  });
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
  createdAt: string;
}

/** Itens de "pagar para alguém" ainda pendentes, mais antigos primeiro. Só gerentes. */
export const getOpenPayIntents = async (kind: Kind): Promise<OpenIntent[] | undefined> => {
  const manager = await getManager();
  if (!manager) return undefined;
  const intents = await db.payIntent.findMany({
    where: { kind, usedAt: null },
    include: { payer: { select: { name: true, email: true, faccaMember: true } } },
    orderBy: { createdAt: "asc" },
  });
  const ids = intents.map((i) => (kind == "MP" ? i.targetUserId : i.targetMemberId) ?? "");
  const names = await targetNames(kind, ids);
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
      createdAt: i.createdAt.toISOString(),
    };
  });
};
