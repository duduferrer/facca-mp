"use server";
import { audit } from "@/lib/audit";
import { db } from "@/lib/prisma";
import { getManager } from "@/lib/auth";
import { getBetaUser } from "@/lib/beta";
import { formatDay, parseDay, roundMoney, todayInBrazil } from "@/lib/faccaFees";
import { buildCashLines, CashLine, cashTotals, CashTotals, CashOp } from "@/lib/faccaCash";
import { ActionResult, cleanText } from "./shared";

const MAX_VALUE = 100000;

const validYear = (year?: number) =>
  year && Number.isInteger(year) && year >= 2020 && year <= 2100 ? year : todayInBrazil().year;

const yearRange = (year: number) => ({
  gte: new Date(Date.UTC(year, 0, 1)),
  lt: new Date(Date.UTC(year + 1, 0, 1)),
});

/** Gastos, entradas, mensalidades pagas e saldo do caixa no ano. */
const loadTotals = async (year: number): Promise<CashTotals> => {
  const [ops, fees] = await Promise.all([
    db.fACCAOperation.groupBy({
      by: ["type"],
      where: { date: yearRange(year) },
      _sum: { value: true },
    }),
    db.faccaPayment.aggregate({ where: { date: yearRange(year) }, _sum: { value: true } }),
  ]);
  return cashTotals(
    ops.map((o) => ({ type: o.type, value: Number(o._sum.value ?? 0) })),
    Number(fees._sum.value ?? 0),
  );
};

/**
 * Totais do caixa no ano, para todos que veem o /facca: mensalidades pagas,
 * entradas, gastos e saldo.
 */
export const getFaccaCashTotals = async (year?: number): Promise<CashTotals | null> => {
  const user = await getBetaUser();
  if (!user) return null;
  return loadTotals(validYear(year));
};

export interface CashBook {
  year: number;
  years: number[];
  lines: CashLine[];
  totals: CashTotals;
}

/** Lista do caixa do ano (compras do dia somadas) e totais. Só gerentes. */
export const getFaccaCashBook = async (year?: number): Promise<CashBook | undefined> => {
  const manager = await getManager();
  if (!manager) return undefined;
  const y = validYear(year);
  const [ops, totals, bounds] = await Promise.all([
    db.fACCAOperation.findMany({
      where: { date: yearRange(y) },
      include: { paidBy: { select: { id: true, name: true } } },
      orderBy: [{ date: "desc" }, { timeStamp: "desc" }],
    }),
    loadTotals(y),
    db.fACCAOperation.aggregate({ _min: { date: true }, _max: { date: true } }),
  ]);
  const checkerIds = [...new Set(ops.map((o) => o.reimbursedById).filter(Boolean))] as string[];
  const checkers = checkerIds.length
    ? await db.user.findMany({ where: { id: { in: checkerIds } }, select: { id: true, name: true } })
    : [];
  const checkerName = new Map(checkers.map((u) => [u.id, u.name]));
  const list: CashOp[] = ops.map((o) => ({
    id: o.id,
    date: formatDay(o.date),
    type: o.type,
    value: Number(o.value),
    observation: o.observation,
    isMP: o.isMP,
    isPurchase: o.isPurchase,
    paidBy: o.paidBy,
    reimbursedAt: o.reimbursedAt?.toISOString() ?? null,
    reimbursedBy: o.reimbursedById ? checkerName.get(o.reimbursedById) ?? null : null,
  }));
  const years = new Set<number>([todayInBrazil().year, y]);
  const first = bounds._min.date?.getUTCFullYear();
  const last = bounds._max.date?.getUTCFullYear();
  if (first && last) for (let i = first; i <= last; i++) years.add(i);
  return {
    year: y,
    years: [...years].sort((a, b) => b - a),
    lines: buildCashLines(list),
    totals,
  };
};

export interface CashEntryInput {
  type: "INCOME" | "OUTCOME";
  date: string; // "2027-03-15"
  value: number;
  description: string;
  paidByMemberId?: string | null;
}

const validateEntry = async (
  input: CashEntryInput,
): Promise<
  | { ok: true; data: { type: "INCOME" | "OUTCOME"; date: Date; value: number; observation: string; paidByMemberId: string | null } }
  | { ok: false; error: string }
> => {
  if (input?.type != "INCOME" && input?.type != "OUTCOME") {
    return { ok: false, error: "Escolha gasto ou entrada." };
  }
  const date = parseDay(String(input.date ?? ""));
  if (!date || date.getUTCFullYear() < 2020 || date.getUTCFullYear() > 2100) {
    return { ok: false, error: "Data inválida." };
  }
  const value = roundMoney(Number(input.value));
  if (!Number.isFinite(value) || value <= 0 || value > MAX_VALUE) {
    return { ok: false, error: "Informe um valor maior que zero." };
  }
  const observation = cleanText(input.description, 200);
  if (!observation) return { ok: false, error: "Escreva uma descrição." };
  let paidByMemberId: string | null = null;
  if (input.paidByMemberId) {
    const member = await db.faccaMember.findUnique({ where: { id: String(input.paidByMemberId) } });
    if (!member) return { ok: false, error: "Membro não encontrado." };
    paidByMemberId = member.id;
  }
  return { ok: true, data: { type: input.type, date, value, observation, paidByMemberId } };
};

const entryDetails = (d: { type: string; date: Date; value: number; observation: string | null }) => ({
  tipo: d.type == "INCOME" ? "entrada" : "gasto",
  data: formatDay(d.date),
  valor: d.value,
  descricao: d.observation,
});

/** Lança um gasto ou uma entrada à mão. Só gerentes. */
export const createFaccaCashEntry = async (input: CashEntryInput): Promise<ActionResult> => {
  const manager = await getManager();
  if (!manager) return { ok: false, error: "Sem permissão." };
  const valid = await validateEntry(input);
  if (!valid.ok) return valid;
  const op = await db.fACCAOperation.create({
    data: { ...valid.data, isMP: false, isPurchase: false, transactionBy: manager.id },
  });
  await audit({
    action: "caixa.lancar",
    target: { type: "caixa", id: op.id, name: "FACCA" },
    details: entryDetails(valid.data),
  });
  return { ok: true };
};

const findEntry = async (id: string) => {
  const op = await db.fACCAOperation.findUnique({ where: { id: String(id) } });
  if (!op) return { error: "Lançamento não encontrado." } as const;
  if (op.isPurchase) {
    return { error: "Itens da lista de compras não são editados aqui." } as const;
  }
  return { op } as const;
};

/** Corrige um lançamento feito à mão (não os da lista de compras). Só gerentes. */
export const updateFaccaCashEntry = async (
  id: string,
  input: CashEntryInput,
): Promise<ActionResult> => {
  const manager = await getManager();
  if (!manager) return { ok: false, error: "Sem permissão." };
  const found = await findEntry(id);
  if ("error" in found) return { ok: false, error: found.error! };
  const valid = await validateEntry(input);
  if (!valid.ok) return valid;
  await db.fACCAOperation.update({ where: { id: found.op.id }, data: valid.data });
  await audit({
    action: "caixa.editar",
    target: { type: "caixa", id: found.op.id, name: found.op.isMP ? "MP" : "FACCA" },
    details: {
      antes: entryDetails({ ...found.op, value: Number(found.op.value) }),
      depois: entryDetails(valid.data),
    },
  });
  return { ok: true };
};

/** Apaga um lançamento feito à mão (não os da lista de compras). Só gerentes. */
export const deleteFaccaCashEntry = async (id: string): Promise<ActionResult> => {
  const manager = await getManager();
  if (!manager) return { ok: false, error: "Sem permissão." };
  const found = await findEntry(id);
  if ("error" in found) return { ok: false, error: found.error! };
  await db.fACCAOperation.delete({ where: { id: found.op.id } });
  await audit({
    action: "caixa.apagar",
    target: { type: "caixa", id: found.op.id, name: found.op.isMP ? "MP" : "FACCA" },
    details: entryDetails({ ...found.op, value: Number(found.op.value) }),
  });
  return { ok: true };
};

/**
 * Marca ou desmarca o check de reembolso. key = id do lançamento, ou
 * "compra:AAAA-MM-DD" para todas as compras do dia. Só controle: não mexe
 * em saldo nenhum. Só gerentes.
 */
export const setFaccaCashReimbursed = async (
  key: string,
  reimbursed: boolean,
): Promise<ActionResult> => {
  const manager = await getManager();
  if (!manager) return { ok: false, error: "Sem permissão." };
  const data = reimbursed
    ? { reimbursedAt: new Date(), reimbursedById: manager.id }
    : { reimbursedAt: null, reimbursedById: null };
  const purchaseDay = /^compra:(\d{4}-\d{2}-\d{2})$/.exec(String(key ?? ""));
  let count = 0;
  if (purchaseDay) {
    const day = parseDay(purchaseDay[1]);
    if (!day) return { ok: false, error: "Data inválida." };
    const result = await db.fACCAOperation.updateMany({
      where: { date: day, isPurchase: true, type: "OUTCOME" },
      data,
    });
    count = result.count;
  } else {
    const result = await db.fACCAOperation.updateMany({
      where: { id: String(key ?? ""), type: "OUTCOME", isPurchase: false },
      data,
    });
    count = result.count;
  }
  if (!count) return { ok: false, error: "Gasto não encontrado." };
  await audit({
    action: reimbursed ? "caixa.reembolso.marcar" : "caixa.reembolso.desmarcar",
    target: { type: "caixa", id: purchaseDay ? null : String(key), name: "FACCA" },
    details: purchaseDay ? { comprasDoDia: purchaseDay[1], itens: count } : {},
  });
  return { ok: true };
};
