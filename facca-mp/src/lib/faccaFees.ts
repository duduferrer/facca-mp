// Regras da mensalidade da FACCA, as mesmas da planilha:
// mensalidade do mês = (valor do mês / 30) × (30 − dias afastado),
// cobrada só nos meses em que a pessoa é membro e só depois que o mês
// começou. Afastamento que cobre o mês inteiro conta como 30 dias.

export const DEFAULT_MONTHLY_FEE = 50;
export const MONTHS = [
  "Janeiro",
  "Fevereiro",
  "Março",
  "Abril",
  "Maio",
  "Junho",
  "Julho",
  "Agosto",
  "Setembro",
  "Outubro",
  "Novembro",
  "Dezembro",
];

const DAY = 24 * 60 * 60 * 1000;

export interface DateRange {
  beginDate: Date;
  endDate: Date;
}

export interface YearMonth {
  year: number;
  month: number; // 1 a 12
}

/** Data (dia, sem hora) como número de dias desde 1970, em UTC. */
const dayNumber = (date: Date) =>
  Math.floor(
    Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()) /
      DAY,
  );

/** "2027-03-15" → Date em UTC, ou null se não for uma data válida. */
export const parseDay = (value: string): Date | null => {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value?.trim() ?? "");
  if (!match) return null;
  const [y, m, d] = match.slice(1).map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  if (date.getUTCFullYear() != y || date.getUTCMonth() != m - 1) return null;
  return date;
};

/** Date → "2027-03-15" */
export const formatDay = (date: Date) => date.toISOString().slice(0, 10);

/** Date → "15/03/2027" */
export const formatDayBR = (date: Date) =>
  formatDay(date).split("-").reverse().join("/");

export const firstDayOfMonth = ({ year, month }: YearMonth) =>
  new Date(Date.UTC(year, month - 1, 1));

/** Dias de afastamento dentro do mês (sem contar duas vezes o mesmo dia). */
export const absentDaysInMonth = (
  absences: DateRange[],
  { year, month }: YearMonth,
) => {
  const first = dayNumber(new Date(Date.UTC(year, month - 1, 1)));
  const last = dayNumber(new Date(Date.UTC(year, month, 0)));
  const days = new Set<number>();
  for (const absence of absences) {
    const begin = Math.max(dayNumber(absence.beginDate), first);
    const end = Math.min(dayNumber(absence.endDate), last);
    for (let d = begin; d <= end; d++) days.add(d);
  }
  if (days.size == last - first + 1) return 30; // mês inteiro
  return Math.min(days.size, 30);
};

export const roundMoney = (value: number) => Math.round(value * 100) / 100;

export const feeForMonth = (monthlyValue: number, absentDays: number) =>
  roundMoney((monthlyValue / 30) * (30 - Math.min(absentDays, 30)));

export interface MemberPeriod {
  activeFrom: Date;
  activeUntil: Date | null;
}

/** A pessoa é membro (paga mensalidade) nesse mês? */
export const isActiveInMonth = (member: MemberPeriod, ym: YearMonth) => {
  const month = dayNumber(firstDayOfMonth(ym));
  const from = dayNumber(
    firstDayOfMonth({
      year: member.activeFrom.getUTCFullYear(),
      month: member.activeFrom.getUTCMonth() + 1,
    }),
  );
  if (month < from) return false;
  if (!member.activeUntil) return true;
  const until = dayNumber(
    firstDayOfMonth({
      year: member.activeUntil.getUTCFullYear(),
      month: member.activeUntil.getUTCMonth() + 1,
    }),
  );
  return month <= until;
};

const compare = (a: YearMonth, b: YearMonth) =>
  a.year * 12 + a.month - (b.year * 12 + b.month);

export interface MonthFee {
  month: number;
  absentDays: number;
  fee: number | null; // null = não cobra (não é membro ou o mês não começou)
}

/**
 * Mensalidades de um membro no ano. `absences` deve ter só os afastamentos
 * aprovados. `fees` traz o valor de cada mês (1 a 12); sem valor, usa o
 * padrão.
 */
export const memberYearFees = ({
  member,
  absences,
  fees,
  year,
  today,
}: {
  member: MemberPeriod;
  absences: DateRange[];
  fees: Record<number, number>;
  year: number;
  today: YearMonth;
}): MonthFee[] =>
  MONTHS.map((_, i) => {
    const ym = { year, month: i + 1 };
    const absentDays = absentDaysInMonth(absences, ym);
    const charged = compare(ym, today) <= 0 && isActiveInMonth(member, ym);
    return {
      month: ym.month,
      absentDays,
      fee: charged
        ? feeForMonth(fees[ym.month] ?? DEFAULT_MONTHLY_FEE, absentDays)
        : null,
    };
  });

export const sumFees = (months: MonthFee[]) =>
  roundMoney(months.reduce((sum, m) => sum + (m.fee ?? 0), 0));

/** Ano, mês e dia de hoje no horário de Brasília. */
export const todayInBrazil = (now = new Date()) => {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Sao_Paulo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
  const [year, month, day] = parts.split("-").map(Number);
  return { year, month, day };
};

/** Hoje (horário de Brasília) como Date à meia-noite UTC, para campos @db.Date. */
export const todayDateInBrazil = (now = new Date()) => {
  const t = todayInBrazil(now);
  return new Date(Date.UTC(t.year, t.month - 1, t.day));
};

/**
 * Saldo do membro até hoje: saldo inicial + pagamentos − mensalidades.
 * As mensalidades contam a partir do ano do saldo inicial (ou do ano em
 * que a pessoa entrou, se não houver saldo inicial). Negativo = deve.
 */
export const memberBalance = ({
  member,
  absences,
  feesByYear,
  opening,
  payments = 0,
  today,
}: {
  member: MemberPeriod;
  absences: DateRange[];
  feesByYear: Record<number, Record<number, number>>;
  opening: { year: number; value: number } | null;
  payments?: number;
  today: YearMonth;
}) => {
  const startYear = opening?.year ?? member.activeFrom.getUTCFullYear();
  let fees = 0;
  for (let year = startYear; year <= today.year; year++) {
    fees += sumFees(
      memberYearFees({
        member,
        absences,
        fees: feesByYear[year] ?? {},
        year,
        today,
      }),
    );
  }
  return roundMoney((opening?.value ?? 0) + payments - fees);
};
