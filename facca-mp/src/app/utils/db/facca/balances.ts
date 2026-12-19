// Cálculo do saldo da FACCA, usado pelas páginas e pelas listas.
// Arquivo só do servidor (não é uma server action).
import { db } from "@/lib/prisma";
import { memberBalance, roundMoney, todayInBrazil, YearMonth } from "@/lib/faccaFees";

export const loadFaccaMembers = () =>
  db.faccaMember.findMany({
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
  });

export type LoadedMember = Awaited<ReturnType<typeof loadFaccaMembers>>[number];

export const loadFeesByYear = async () => {
  const rows = await db.faccaMonthlyFee.findMany();
  const feesByYear: Record<number, Record<number, number>> = {};
  for (const row of rows) {
    (feesByYear[row.year] ??= {})[row.month] = Number(row.value);
  }
  return feesByYear;
};

/** Saldo de hoje do membro: saldo inicial + pagamentos − mensalidades. */
export const balanceOf = (
  member: LoadedMember,
  feesByYear: Record<number, Record<number, number>>,
  today: YearMonth = todayInBrazil(),
) => {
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
  return memberBalance({
    member,
    absences: member.absences.filter((a) => a.status == "APPROVED"),
    feesByYear,
    opening,
    payments,
    today,
  });
};

/** Saldo de todos os membros, por id. */
export const allFaccaBalances = async () => {
  const [members, feesByYear] = await Promise.all([
    loadFaccaMembers(),
    loadFeesByYear(),
  ]);
  const today = todayInBrazil();
  return members.map((m) => ({
    id: m.id,
    name: m.name,
    userId: m.userId,
    balance: balanceOf(m, feesByYear, today),
  }));
};
