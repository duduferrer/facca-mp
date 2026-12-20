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
      pauses: { orderBy: { beginDate: "desc" } },
      extras: { orderBy: { date: "desc" } },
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

/** Dia (AAAA-MM-DD) de um instante, no horário de Brasília. */
export const dayInBrazil = (date: Date) =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(date);

// Fim usado para um afastamento longo que ainda não acabou
const OPEN_END = new Date(Date.UTC(2100, 11, 31));

/**
 * Dias que descontam da mensalidade: afastamentos aprovados e afastamentos
 * longos (que vão até hoje e além enquanto o membro não volta).
 */
export const discountRanges = (member: LoadedMember) => [
  ...member.absences.filter((a) => a.status == "APPROVED"),
  ...member.pauses.map((p) => ({
    beginDate: p.beginDate,
    endDate: p.endDate ?? OPEN_END,
  })),
];

/**
 * Saldo de hoje do membro: saldo inicial + pagamentos + créditos extras −
 * débitos extras − mensalidades.
 */
export const balanceOf = (
  member: LoadedMember,
  feesByYear: Record<number, Record<number, number>>,
  today: YearMonth = todayInBrazil(),
) => {
  const opening = member.opening
    ? { year: member.opening.year, value: Number(member.opening.value) }
    : null;
  // Pagamentos contam a partir do ano do saldo inicial (os anteriores já
  // estão nele), e também os feitos a partir do dia em que o saldo inicial
  // foi trazido para o site: esses já não estão na planilha.
  const startYear = opening?.year ?? 0;
  const openingDay = member.opening ? dayInBrazil(member.opening.createdAt) : null;
  const payments = roundMoney(
    member.payments
      .filter(
        (p) =>
          p.date.getUTCFullYear() >= startYear ||
          (openingDay !== null && p.date.toISOString().slice(0, 10) >= openingDay),
      )
      .reduce((sum, p) => sum + Number(p.value), 0) +
      // Extras são sempre lançados pelo site (a planilha só traz o saldo
      // final), então todos contam, qualquer que seja a data
      member.extras.reduce(
          (sum, e) => sum + (e.type == "CREDIT" ? 1 : -1) * Number(e.value),
          0,
        ),
  );
  return memberBalance({
    member,
    absences: discountRanges(member),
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
