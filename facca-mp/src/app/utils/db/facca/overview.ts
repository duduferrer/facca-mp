"use server";
import { getBetaUser } from "@/lib/beta";
import { canManage } from "@/lib/roles";
import { memberYearFees, sumFees, todayInBrazil } from "@/lib/faccaFees";
import {
  balanceOf,
  discountRanges,
  loadFaccaMembers,
  loadFeesByYear,
} from "./balances";

export interface OverviewMember {
  id: string;
  name: string;
  fees: (number | null)[]; // 12 meses; null = não cobra
  total: number;
  balance: number; // saldo até hoje; negativo = deve
  payments: { date: string; value: number }[]; // pagamentos do ano
}

export interface FaccaOverview {
  year: number;
  /** Anos que dá para escolher (com mensalidade, pagamento ou extra). */
  years: number[];
  isManager: boolean;
  members: OverviewMember[];
  me: {
    memberId: string;
    name: string;
    fees: (number | null)[];
    total: number;
    balance: number;
    opening: { year: number; value: number } | null;
    pausedSince: string | null; // afastado (fora da FACCA) desde
    extras: { id: string; date: string; value: number; description: string | null }[];
    payments: { id: string; date: string; value: number }[]; // do ano
    absences: {
      id: string;
      beginDate: string;
      endDate: string;
      observation: string | null;
    }[];
  } | null;
}

/**
 * Mensalidades do ano de todos os membros, e os dados de quem está logado.
 * Precisa estar logado. Só os afastamentos aprovados descontam.
 * A lista de afastamentos da própria pessoa não diz se já foi aprovado.
 */
export const getFaccaOverview = async (
  year?: number,
): Promise<FaccaOverview | null> => {
  const user = await getBetaUser();
  if (!user) return null;
  const today = todayInBrazil();
  const y =
    year && Number.isInteger(year) && year >= 2020 && year <= 2100
      ? year
      : today.year;

  const [members, feesByYear] = await Promise.all([
    loadFaccaMembers(),
    loadFeesByYear(),
  ]);
  const feeMap = feesByYear[y] ?? {};

  members.sort((a, b) => a.name.localeCompare(b.name, "pt-BR"));
  let me: FaccaOverview["me"] = null;
  const list = members.map((member) => {
    const approved = discountRanges(member);
    const opening = member.opening
      ? { year: member.opening.year, value: Number(member.opening.value) }
      : null;
    const balance = balanceOf(member, feesByYear, today);
    const months = memberYearFees({
      member,
      absences: approved,
      fees: feeMap,
      year: y,
      today,
    });
    const fees = months.map((m) => m.fee);
    const total = sumFees(months);
    if (member.userId == user.id) {
      me = {
        memberId: member.id,
        name: member.name,
        fees,
        total,
        balance,
        opening,
        pausedSince:
          member.pauses
            .find((p) => !p.endDate)
            ?.beginDate.toISOString()
            .slice(0, 10) ?? null,
        extras: member.extras
          .filter((e) => e.date.getUTCFullYear() == y)
          .map((e) => ({
            id: e.id,
            date: e.date.toISOString().slice(0, 10),
            value: (e.type == "CREDIT" ? 1 : -1) * Number(e.value),
            description: e.description,
          })),
        payments: member.payments
          .filter((p) => p.date.getUTCFullYear() == y)
          .map((p) => ({
            id: p.id,
            date: p.date.toISOString().slice(0, 10),
            value: Number(p.value),
          })),
        absences: member.absences.map((a) => ({
          id: a.id,
          beginDate: a.beginDate.toISOString().slice(0, 10),
          endDate: a.endDate.toISOString().slice(0, 10),
          observation: a.observation,
        })),
      };
    }
    const payments = member.payments
      .filter((p) => p.date.getUTCFullYear() == y)
      .map((p) => ({ date: p.date.toISOString().slice(0, 10), value: Number(p.value) }))
      .sort((a, b) => a.date.localeCompare(b.date));
    return { id: member.id, name: member.name, fees, total, balance, payments };
  });

  const years = new Set<number>([today.year, y, ...Object.keys(feesByYear).map(Number)]);
  for (const member of members) {
    if (member.userId != user.id) continue;
    member.payments.forEach((p) => years.add(p.date.getUTCFullYear()));
    member.extras.forEach((e) => years.add(e.date.getUTCFullYear()));
  }

  return {
    year: y,
    years: [...years].sort((a, b) => b - a),
    isManager: canManage(user.role),
    members: list.filter((m) => m.fees.some((f) => f !== null)),
    me,
  };
};
