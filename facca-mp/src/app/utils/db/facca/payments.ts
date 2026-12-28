"use server";
import { db } from "@/lib/prisma";
import { getManager } from "@/lib/auth";
import { nameKey } from "@/lib/faccaSheet";
import { parseDay, roundMoney } from "@/lib/faccaFees";
import { StatementEntry } from "@/lib/nubankStatement";
import { ActionResult, cleanText } from "./shared";
import { applyPayIntent } from "../payIntentsApply";
import { audit, memberTarget } from "@/lib/audit";
import { notifyBalanceChange } from "@/lib/balanceNotice";

export interface StatementPreview extends StatementEntry {
  imported: string | null; // nome do membro, se já foi lançado
  suggestedMemberId: string | null;
}

/**
 * Confere as entradas do extrato: quais já foram lançadas e para qual
 * membro cada pagamento deve ir (pelo nome lembrado, pelo nome da conta do
 * site ligada ao membro ou pelo nome do membro). Só gerentes.
 */
export const previewFaccaStatement = async (
  entries: StatementEntry[],
): Promise<StatementPreview[] | undefined> => {
  const manager = await getManager();
  if (!manager || !Array.isArray(entries) || entries.length > 2000) return undefined;
  const incoming = entries.filter((e) => Number(e.value) > 0);
  const [imported, aliases, members] = await Promise.all([
    db.faccaPayment.findMany({
      where: { externalId: { in: incoming.map((e) => String(e.externalId)) } },
      select: { externalId: true, member: { select: { name: true } } },
    }),
    db.faccaPayerName.findMany(),
    db.faccaMember.findMany({ include: { user: { select: { name: true } } } }),
  ]);
  const importedMap = new Map(imported.map((p) => [p.externalId, p.member.name]));
  const byAlias = new Map(aliases.map((a) => [a.key, a.memberId]));
  const byName = new Map<string, string>();
  for (const m of members) {
    byName.set(nameKey(m.name), m.id);
    if (m.user?.name) byName.set(nameKey(m.user.name), m.id);
  }
  return incoming.map((entry) => {
    const key = entry.payerName ? nameKey(String(entry.payerName)) : "";
    return {
      ...entry,
      imported: importedMap.get(String(entry.externalId)) ?? null,
      suggestedMemberId: key ? byAlias.get(key) ?? byName.get(key) ?? null : null,
    };
  });
};

/**
 * Lança os pagamentos escolhidos. Ignora os que já foram lançados e lembra
 * o nome de quem pagou para as próximas vezes. Só gerentes.
 */
export const importFaccaPayments = async (
  rows: (StatementEntry & { memberId: string; intentIds?: string[] })[],
): Promise<{ ok: true; created: number; skipped: number } | { ok: false; error: string }> => {
  const manager = await getManager();
  if (!manager) return { ok: false, error: "Sem permissão." };
  if (!Array.isArray(rows) || !rows.length || rows.length > 2000) {
    return { ok: false, error: "Escolha pelo menos um pagamento." };
  }
  const memberIds = new Set(
    (await db.faccaMember.findMany({ select: { id: true } })).map((m) => m.id),
  );
  const clean: {
    memberId: string;
    date: Date;
    value: number;
    externalId: string;
    payerName: string | null;
    description: string | null;
    intentIds: string[];
  }[] = [];
  for (const row of rows) {
    const date = parseDay(String(row?.date ?? ""));
    const value = Number(row?.value);
    const externalId = cleanText(row?.externalId, 300);
    if (!date || !Number.isFinite(value) || value <= 0 || value > 100000 || !externalId) {
      return { ok: false, error: "Há um lançamento inválido no extrato." };
    }
    if (!memberIds.has(row.memberId)) {
      return { ok: false, error: "Escolha o membro de cada pagamento." };
    }
    clean.push({
      memberId: row.memberId,
      date,
      value: roundMoney(value),
      externalId,
      payerName: cleanText(row.payerName, 120),
      description: cleanText(row.description, 300),
      intentIds: Array.isArray(row.intentIds) ? row.intentIds.map(String).slice(0, 50) : [],
    });
  }

  const applied: { memberId: string; value: number; externalId: string; intents: string[] }[] = [];
  try {
    const result = await db.$transaction(async (tx) => {
      const existing = new Set(
        (
          await tx.faccaPayment.findMany({
            where: { externalId: { in: clean.map((c) => c.externalId) } },
            select: { externalId: true },
          })
        ).map((p) => p.externalId),
      );
      let created = 0;
      let skipped = 0;
      for (const row of clean) {
        if (existing.has(row.externalId)) {
          skipped++;
          continue;
        }
        existing.add(row.externalId);
        const { intentIds, ...payment } = row;
        await tx.faccaPayment.create({ data: { ...payment, createdById: manager.id } });
        const done: string[] = [];
        for (const intentId of intentIds) {
          if (await applyPayIntent(tx, intentId, { memberId: row.memberId }, manager.id)) {
            done.push(intentId);
          }
        }
        applied.push({ memberId: row.memberId, value: row.value, externalId: row.externalId, intents: done });
        created++;
        if (row.payerName) {
          const key = nameKey(row.payerName);
          await tx.faccaPayerName.upsert({
            where: { key },
            create: { key, memberId: row.memberId },
            update: { memberId: row.memberId },
          });
        }
      }
      return { ok: true as const, created, skipped };
    });
    for (const a of applied) {
      await audit({
        action: "facca.pagamento.importar",
        target: await memberTarget(a.memberId),
        details: { valor: a.value, extrato: a.externalId, pagarParaAlguem: a.intents },
      });
    }
    return result;
  } catch (e) {
    console.error("Erro ao lançar pagamentos da FACCA " + e);
    await audit({ action: "facca.pagamento.importar", error: e, details: { linhas: clean.length } });
    return { ok: false, error: "Não foi possível lançar os pagamentos." };
  }
};

/** Lança um pagamento à mão (dinheiro, outro banco). Só gerentes. */
export const createFaccaPayment = async (
  memberId: string,
  date: string,
  value: number,
  description?: string,
  intentIds: string[] = [],
): Promise<ActionResult> => {
  const manager = await getManager();
  if (!manager) return { ok: false, error: "Sem permissão." };
  const day = parseDay(date);
  const amount = Number(value);
  if (!day) return { ok: false, error: "Informe a data." };
  if (!Number.isFinite(amount) || amount <= 0 || amount > 100000) {
    return { ok: false, error: "Informe um valor maior que zero." };
  }
  const member = await db.faccaMember.findUnique({ where: { id: memberId } });
  if (!member) return { ok: false, error: "Escolha o membro." };
  const ids = Array.isArray(intentIds) ? intentIds.map(String).slice(0, 50) : [];
  const done: string[] = [];
  try {
    await db.$transaction(async (tx) => {
      await tx.faccaPayment.create({
        data: {
          memberId,
          date: day,
          value: roundMoney(amount),
          description: cleanText(description, 300),
          createdById: manager.id,
        },
      });
      for (const intentId of ids) {
        if (await applyPayIntent(tx, intentId, { memberId }, manager.id)) done.push(intentId);
      }
    });
  } catch (e) {
    console.error("Erro ao lançar pagamento da FACCA " + e);
    await audit({
      action: "facca.pagamento.lancar",
      target: { type: "membro", id: memberId, name: member.name },
      error: e,
    });
    return { ok: false, error: "Não foi possível lançar o pagamento." };
  }
  await audit({
    action: "facca.pagamento.lancar",
    target: { type: "membro", id: memberId, name: member.name },
    details: { valor: roundMoney(amount), data: date, pagarParaAlguem: done },
  });
  // Push e aviso na xícara com o saldo novo da FACCA
  await notifyBalanceChange("FACCA", [memberId]);
  return { ok: true };
};

export interface ManagedPayment {
  id: string;
  memberName: string;
  date: string;
  value: number;
  payerName: string | null;
  description: string | null;
}

/** Últimos pagamentos lançados. Só gerentes. */
export const getFaccaPayments = async (
  limit = 50,
): Promise<ManagedPayment[] | undefined> => {
  const manager = await getManager();
  if (!manager) return undefined;
  const payments = await db.faccaPayment.findMany({
    orderBy: [{ date: "desc" }, { createdAt: "desc" }],
    take: Math.min(Math.max(1, Math.floor(Number(limit)) || 50), 500),
    include: { member: { select: { name: true } } },
  });
  return payments.map((p) => ({
    id: p.id,
    memberName: p.member.name,
    date: p.date.toISOString().slice(0, 10),
    value: Number(p.value),
    payerName: p.payerName,
    description: p.description,
  }));
};

/** Apaga um pagamento lançado por engano. Só gerentes. */
export const deleteFaccaPayment = async (id: string): Promise<ActionResult> => {
  const manager = await getManager();
  if (!manager) return { ok: false, error: "Sem permissão." };
  const payment = await db.faccaPayment.findUnique({ where: { id: String(id) } });
  if (!payment) return { ok: false, error: "Pagamento não encontrado." };
  await db.faccaPayment.delete({ where: { id: payment.id } });
  await audit({
    action: "facca.pagamento.apagar",
    target: await memberTarget(payment.memberId),
    details: { valor: Number(payment.value), data: payment.date.toISOString().slice(0, 10) },
  });
  return { ok: true };
};
