"use server";
import { audit, memberTarget, userTarget } from "@/lib/audit";
import { db } from "@/lib/prisma";
import { getManager } from "@/lib/auth";
import { DEFAULT_MONTHLY_FEE, roundMoney } from "@/lib/faccaFees";
import { ActionResult, getFeeMap } from "./shared";

const validYear = (year: number) =>
  Number.isInteger(year) && year >= 2020 && year <= 2100;

/** Valor da mensalidade de cada mês do ano (12 valores). Só gerentes. */
export const getMonthlyFees = async (
  year: number,
): Promise<number[] | undefined> => {
  const manager = await getManager();
  if (!manager || !validYear(year)) return undefined;
  const map = await getFeeMap(year);
  return Array.from({ length: 12 }, (_, i) => map[i + 1] ?? DEFAULT_MONTHLY_FEE);
};

/** Define o valor da mensalidade de cada mês do ano. Só gerentes. */
export const setMonthlyFees = async (
  year: number,
  values: number[],
): Promise<ActionResult> => {
  const manager = await getManager();
  if (!manager) return { ok: false, error: "Sem permissão." };
  if (!validYear(year)) return { ok: false, error: "Ano inválido." };
  if (
    !Array.isArray(values) ||
    values.length != 12 ||
    values.some((v) => typeof v != "number" || !Number.isFinite(v) || v < 0 || v > 10000)
  ) {
    return { ok: false, error: "Informe 12 valores entre 0 e 10.000." };
  }
  await db.$transaction(
    values.map((value, i) =>
      db.faccaMonthlyFee.upsert({
        where: { year_month: { year, month: i + 1 } },
        create: { year, month: i + 1, value: roundMoney(value) },
        update: { value: roundMoney(value) },
      }),
    ),
  );
  await audit({
    action: "facca.mensalidade.definir",
    target: { type: "facca", name: String(year) },
    details: { ano: year, valores: values.map(roundMoney) },
  });
  return { ok: true };
};
