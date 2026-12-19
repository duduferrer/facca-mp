"use server";
import { db } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { canManage } from "@/lib/roles";
import {
  memberBalance,
  memberYearFees,
  roundMoney,
  sumFees,
  todayInBrazil,
} from "@/lib/faccaFees";

export interface OverviewMember {
  id: string;
  name: string;
  fees: (number | null)[]; // 12 meses; null = não cobra
  total: number;
  balance: number; // saldo até hoje; negativo = deve
}

export interface FaccaOverview {
  year: number;
  isManager: boolean;
  members: OverviewMember[];
  me: {
    memberId: string;
    name: string;
    fees: (number | null)[];
    total: number;
    balance: number;
    opening: { year: number; value: number } | null;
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
  const user = await getCurrentUser();
  if (!user) return null;
  const today = todayInBrazil();
  const y =
    year && Number.isInteger(year) && year >= 2020 && year <= 2100
      ? year
      : today.year;

  const [members, feeRows] = await Promise.all([
    db.faccaMember.findMany({
      orderBy: { name: "asc" },
      include: {
        opening: true,
        payments: {
          select: { id: true, date: true, value: true },
          orderBy: { date: "desc" },
        },
        absences: {
          select: {
            id: true,
            beginDate: true,
            endDate: true,
            observation: true,
            status: true,
          },
          orderBy: { beginDate: "desc" },
        },
      },
    }),
    db.faccaMonthlyFee.findMany(),
  ]);
  const feesByYear: Record<number, Record<number, number>> = {};
  for (const row of feeRows) {
    (feesByYear[row.year] ??= {})[row.month] = Number(row.value);
  }
  const feeMap = feesByYear[y] ?? {};

  members.sort((a, b) => a.name.localeCompare(b.name, "pt-BR"));
  let me: FaccaOverview["me"] = null;
  const list = members.map((member) => {
    const approved = member.absences.filter((a) => a.status == "APPROVED");
    const opening = member.opening
      ? { year: member.opening.year, value: Number(member.opening.value) }
      : null;
    // Pagamentos contam a partir do ano do saldo inicial (os anteriores já
    // estão nele)
    const startYear = opening?.year ?? 0;
    const payments = roundMoney(
      member.payments
        .filter((p) => p.date.getUTCFullYear() >= startYear)
        .reduce((sum, p) => sum + Number(p.value), 0),
    );
    const balance = memberBalance({
      member,
      absences: approved,
      feesByYear,
      opening,
      payments,
      today,
    });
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
    return { id: member.id, name: member.name, fees, total, balance };
  });

  return {
    year: y,
    isManager: canManage(user.role),
    members: list.filter((m) => m.fees.some((f) => f !== null)),
    me,
  };
};
