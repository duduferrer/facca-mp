import { db } from "@/lib/prisma";
import { parseDay } from "@/lib/faccaFees";

export type ActionResult = { ok: true } | { ok: false; error: string };

/** "2027-03" → 1º de março de 2027 (UTC), ou null. */
export const parseMonth = (value: string): Date | null =>
  /^\d{4}-\d{2}$/.test(value?.trim() ?? "") ? parseDay(`${value.trim()}-01`) : null;

/** Valida um período de afastamento vindo de um formulário. */
export const parseRange = (
  begin: string,
  end: string,
): { beginDate: Date; endDate: Date } | { error: string } => {
  const beginDate = parseDay(begin);
  const endDate = parseDay(end);
  if (!beginDate || !endDate) return { error: "Informe as datas de início e fim." };
  if (endDate < beginDate) return { error: "A data final é antes da inicial." };
  const days = (endDate.getTime() - beginDate.getTime()) / 86400000 + 1;
  if (days > 366) return { error: "O afastamento pode ter no máximo um ano." };
  const year = beginDate.getUTCFullYear();
  if (year < 2020 || year > 2100) return { error: "Ano inválido." };
  return { beginDate, endDate };
};

export const cleanText = (value: string | undefined | null, max = 200) => {
  const text = (value ?? "").replace(/\s+/g, " ").trim().slice(0, max);
  return text || null;
};

/** Valores da mensalidade de cada mês do ano (só os que foram definidos). */
export const getFeeMap = async (year: number) => {
  const rows = await db.faccaMonthlyFee.findMany({ where: { year } });
  return Object.fromEntries(rows.map((r) => [r.month, Number(r.value)]));
};
