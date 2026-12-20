"use server";
import { getManager } from "@/lib/auth";
import { todayInBrazil } from "@/lib/faccaFees";
import {
  AnnualRow,
  annualRow,
  annualRowHasData,
  annualStartYear,
  AnnualInput,
} from "@/lib/faccaAnnual";
import {
  dayInBrazil,
  discountRanges,
  LoadedMember,
  loadFaccaMembers,
  loadFeesByYear,
} from "./balances";

export interface AnnualSummary {
  year: number;
  years: number[];
  rows: ({ id: string; name: string } & AnnualRow)[];
}

const inputOf = (
  member: LoadedMember,
  feesByYear: Record<number, Record<number, number>>,
  today: ReturnType<typeof todayInBrazil>,
): AnnualInput => ({
  member,
  ranges: discountRanges(member),
  feesByYear,
  opening: member.opening
    ? {
        year: member.opening.year,
        value: Number(member.opening.value),
        openingDay: dayInBrazil(member.opening.createdAt),
      }
    : null,
  payments: member.payments.map((p) => ({ date: p.date, value: Number(p.value) })),
  extras: member.extras.map((e) => ({
    date: e.date,
    type: e.type,
    value: Number(e.value),
    description: e.description,
  })),
  today,
});

/**
 * Resumo do ano de todos os membros (tela de gerente, como a aba
 * MENSALIDADES da planilha). Só gerentes.
 */
export const getFaccaAnnualSummary = async (
  year?: number,
): Promise<AnnualSummary | undefined> => {
  const manager = await getManager();
  if (!manager) return undefined;
  const today = todayInBrazil();
  const y =
    year && Number.isInteger(year) && year >= 2020 && year <= 2100 ? year : today.year;

  const [members, feesByYear] = await Promise.all([loadFaccaMembers(), loadFeesByYear()]);
  members.sort((a, b) => a.name.localeCompare(b.name, "pt-BR"));

  const years = new Set<number>([today.year, y]);
  const rows: AnnualSummary["rows"] = [];
  for (const member of members) {
    const input = inputOf(member, feesByYear, today);
    const start = Math.max(annualStartYear(input), 2020);
    for (let v = start; v <= today.year; v++) years.add(v);
    member.payments.forEach((p) => years.add(p.date.getUTCFullYear()));
    member.extras.forEach((e) => years.add(e.date.getUTCFullYear()));
    const row = annualRow(input, y);
    if (row && annualRowHasData(row)) rows.push({ id: member.id, name: member.name, ...row });
  }

  return {
    year: y,
    years: [...years].filter((v) => v >= 2020 && v <= 2100).sort((a, b) => b - a),
    rows,
  };
};
