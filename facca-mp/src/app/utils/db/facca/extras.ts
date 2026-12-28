"use server";
import { audit, memberTarget, userTarget } from "@/lib/audit";
import { db } from "@/lib/prisma";
import { getManager } from "@/lib/auth";
import { formatDay, parseDay, roundMoney, todayInBrazil } from "@/lib/faccaFees";
import { nameKey } from "@/lib/faccaSheet";
import { toNumber } from "@/lib/faccaSheet";
import { ActionResult, cleanText } from "./shared";
import { notifyBalanceChange } from "@/lib/balanceNotice";

const today = () => {
  const t = todayInBrazil();
  return new Date(Date.UTC(t.year, t.month - 1, t.day));
};

/**
 * Lança um crédito (valor positivo) ou débito (valor negativo) extra no
 * saldo do membro. Só gerentes.
 */
export const createFaccaExtra = async (
  memberId: string,
  value: number,
  description?: string,
  date?: string,
): Promise<ActionResult> => {
  const manager = await getManager();
  if (!manager) return { ok: false, error: "Sem permissão." };
  const amount = roundMoney(Number(value));
  if (!Number.isFinite(amount) || amount == 0 || Math.abs(amount) > 100000) {
    return { ok: false, error: "Informe um valor diferente de zero." };
  }
  const day = date ? parseDay(date) : today();
  if (!day) return { ok: false, error: "Data inválida." };
  const member = await db.faccaMember.findUnique({ where: { id: memberId } });
  if (!member) return { ok: false, error: "Escolha o membro." };
  await db.faccaExtra.create({
    data: {
      memberId,
      type: amount > 0 ? "CREDIT" : "DEBIT",
      value: Math.abs(amount),
      description: cleanText(description, 200),
      date: day,
      createdById: manager.id,
    },
  });
  await audit({
    action: amount > 0 ? "facca.extra.credito" : "facca.extra.debito",
    target: { type: "membro", id: member.id, name: member.name },
    details: { valor: amount, descricao: cleanText(description, 200) },
  });
  // Push e aviso na xícara com o saldo novo da FACCA
  await notifyBalanceChange("FACCA", [memberId]);
  return { ok: true };
};

/**
 * Lança vários extras colados, um por linha: "NOME; valor; descrição"
 * (valor negativo = débito). Só lança se todas as linhas estiverem certas.
 */
export const createFaccaExtrasFromText = async (
  text: string,
): Promise<{ ok: true; created: number } | { ok: false; error: string }> => {
  const manager = await getManager();
  if (!manager) return { ok: false, error: "Sem permissão." };
  const members = await db.faccaMember.findMany({ select: { id: true, name: true } });
  const byKey = new Map(members.map((m) => [nameKey(m.name), m.id]));
  const rows: { memberId: string; value: number; description: string | null }[] = [];
  for (const line of (text ?? "").split(/\r?\n/)) {
    if (!line.trim()) continue;
    const [name, rawValue, ...rest] = line.split(/\t|;/);
    const memberId = byKey.get(nameKey(name ?? ""));
    const value = toNumber(rawValue);
    if (!memberId) return { ok: false, error: `Membro não encontrado: "${name?.trim()}".` };
    if (value === null || value == 0) {
      return { ok: false, error: `Valor inválido na linha de ${name?.trim()}.` };
    }
    rows.push({ memberId, value: roundMoney(value), description: cleanText(rest.join(" "), 200) });
  }
  if (!rows.length) return { ok: false, error: "Escreva uma linha por extra: nome; valor; descrição." };
  if (rows.length > 500) return { ok: false, error: "No máximo 500 linhas por vez." };
  const date = today();
  await db.faccaExtra.createMany({
    data: rows.map((r) => ({
      memberId: r.memberId,
      type: r.value > 0 ? ("CREDIT" as const) : ("DEBIT" as const),
      value: Math.abs(r.value),
      description: r.description,
      date,
      createdById: manager.id,
    })),
  });
  const names = new Map(members.map((m) => [m.id, m.name]));
  for (const r of rows) {
    await audit({
      action: r.value > 0 ? "facca.extra.credito" : "facca.extra.debito",
      target: { type: "membro", id: r.memberId, name: names.get(r.memberId) },
      details: { valor: r.value, descricao: r.description, emLote: true },
    });
  }
  await notifyBalanceChange("FACCA", rows.map((r) => r.memberId));
  return { ok: true, created: rows.length };
};

export interface ManagedExtra {
  id: string;
  memberName: string;
  date: string;
  value: number; // negativo = débito
  description: string | null;
}

/** Últimos extras lançados. Só gerentes. */
export const getFaccaExtras = async (): Promise<ManagedExtra[] | undefined> => {
  const manager = await getManager();
  if (!manager) return undefined;
  const extras = await db.faccaExtra.findMany({
    include: { member: { select: { name: true } } },
    orderBy: [{ date: "desc" }, { createdAt: "desc" }],
    take: 100,
  });
  return extras.map((e) => ({
    id: e.id,
    memberName: e.member.name,
    date: formatDay(e.date),
    value: (e.type == "CREDIT" ? 1 : -1) * Number(e.value),
    description: e.description,
  }));
};

/** Apaga um extra lançado por engano. Só gerentes. */
export const deleteFaccaExtra = async (id: string): Promise<ActionResult> => {
  const manager = await getManager();
  if (!manager) return { ok: false, error: "Sem permissão." };
  const extra = await db.faccaExtra.findUnique({ where: { id: String(id) } });
  if (!extra) return { ok: false, error: "Extra não encontrado." };
  await db.faccaExtra.delete({ where: { id: extra.id } });
  await audit({
    action: "facca.extra.apagar",
    target: await memberTarget(extra.memberId),
    details: { tipo: extra.type, valor: Number(extra.value), descricao: extra.description },
  });
  return { ok: true };
};
