// Resumo anual da FACCA por membro, como a aba MENSALIDADES da planilha:
// por mês, mensalidade, pagamentos e dias de afastamento; no ano, total
// pago, total devido, extras recebidos e devidos (com o saldo trazido do
// ano anterior) e o saldo no fim do ano.
//
// As regras são as mesmas do saldo do site (balances.ts): o saldo do
// último ano bate com o saldo de hoje.
import {
  DateRange,
  MemberPeriod,
  YearMonth,
  memberYearFees,
  roundMoney,
  sumFees,
} from "./faccaFees";

export interface AnnualPaymentInput {
  date: Date;
  value: number;
}

export interface AnnualExtraInput {
  date: Date;
  type: "CREDIT" | "DEBIT";
  value: number;
  description: string | null;
}

export interface AnnualInput {
  member: MemberPeriod;
  /** Afastamentos aprovados e afastamentos longos. */
  ranges: DateRange[];
  feesByYear: Record<number, Record<number, number>>;
  /** Saldo inicial; openingDay = dia (AAAA-MM-DD) em que foi trazido. */
  opening: { year: number; value: number; openingDay: string } | null;
  payments: AnnualPaymentInput[];
  extras: AnnualExtraInput[];
  today: YearMonth;
}

export interface AnnualExtraItem {
  date: string | null; // AAAA-MM-DD; null no saldo trazido do ano anterior
  description: string;
  value: number; // sempre positivo
}

export interface AnnualMonth {
  month: number;
  fee: number | null; // null = não cobra
  absentDays: number | null; // null quando não cobra
  paid: number;
  payments: { date: string; value: number }[];
}

export interface AnnualRow {
  months: AnnualMonth[];
  paid: number;
  due: number;
  extrasIn: number;
  extrasOut: number;
  extrasInItems: AnnualExtraItem[];
  extrasOutItems: AnnualExtraItem[];
  /** Saldo no fim do ano (até hoje, se for o ano atual). Negativo = deve. */
  balance: number;
}

const day = (date: Date) => date.toISOString().slice(0, 10);
const br = (d: string) => d.split("-").reverse().join("/");
const sum = (values: number[]) => roundMoney(values.reduce((a, b) => a + b, 0));

/**
 * Pagamentos que contam no saldo: do ano do saldo inicial em diante, e os
 * feitos a partir do dia em que o saldo inicial foi trazido (esses já não
 * estão na planilha). Sem saldo inicial, todos.
 */
const countedPayments = (input: AnnualInput) =>
  input.payments.filter(
    (p) =>
      !input.opening ||
      p.date.getUTCFullYear() >= input.opening.year ||
      day(p.date) >= input.opening.openingDay,
  );

/**
 * Ano anterior ao saldo inicial, quando o site tem dados dele (mensalidade,
 * pagamento ou extra). Ex.: saldo inicial de 2027 (saldo final de 2026 na
 * planilha) e mensalidade de dezembro de 2026 lançada no site. Esse ano
 * aparece no resumo como na tela de Mensalidades, e o saldo final dele é o
 * saldo da planilha mais o que entrou no site depois dela.
 */
export const sheetYear = (input: AnnualInput): number | null => {
  if (!input.opening) return null;
  const y = input.opening.year - 1;
  const fees = memberYearFees({
    member: input.member,
    absences: input.ranges,
    fees: input.feesByYear[y] ?? {},
    year: y,
    today: input.today,
  });
  const has =
    fees.some((m) => m.fee !== null) ||
    input.payments.some((p) => p.date.getUTCFullYear() == y) ||
    input.extras.some((e) => e.date.getUTCFullYear() == y);
  return has ? y : null;
};

/** Primeiro ano do membro no site. */
export const annualStartYear = (input: AnnualInput) => {
  if (input.opening) return sheetYear(input) ?? input.opening.year;
  const years = [
    input.member.activeFrom.getUTCFullYear(),
    ...input.payments.map((p) => p.date.getUTCFullYear()),
    ...input.extras.map((e) => e.date.getUTCFullYear()),
  ];
  return Math.min(...years);
};

/**
 * Linha do membro no ano. null se o ano é antes de o membro começar no
 * site. Pagamentos e extras com data antes do primeiro ano (mas que contam
 * no saldo) entram como extras do primeiro ano.
 */
export const annualRow = (input: AnnualInput, year: number): AnnualRow | null => {
  const startYear = annualStartYear(input);
  if (year < startYear) return null;
  const payments = countedPayments(input);
  const preYear = sheetYear(input);

  let carry: number | null = input.opening ? roundMoney(input.opening.value) : null;
  let row: AnnualRow | null = null;
  for (let y = startYear; y <= year; y++) {
    const fees = memberYearFees({
      member: input.member,
      absences: input.ranges,
      fees: input.feesByYear[y] ?? {},
      year: y,
      today: input.today,
    });
    // No ano da planilha aparecem todos os pagamentos do ano, como na tela
    // de Mensalidades (os de antes do saldo inicial já estão nele).
    const yearPayments = (y === preYear ? input.payments : payments).filter(
      (p) => p.date.getUTCFullYear() == y,
    );
    const months: AnnualMonth[] = fees.map((m) => {
      const list = yearPayments
        .filter((p) => p.date.getUTCMonth() + 1 == m.month)
        .map((p) => ({ date: day(p.date), value: roundMoney(p.value) }))
        .sort((a, b) => a.date.localeCompare(b.date));
      return {
        month: m.month,
        fee: m.fee,
        absentDays: m.fee === null ? null : m.absentDays,
        paid: sum(list.map((p) => p.value)),
        payments: list,
      };
    });

    const due = sumFees(fees);
    if (y === preYear && input.opening) {
      // Saldo de antes, tirado da planilha: o saldo final do ano na planilha
      // sem o que ela já tem dos meses que o site mostra (mensalidades e
      // pagamentos lançados antes do saldo inicial ser trazido).
      const inSheet = sum(
        yearPayments
          .filter((p) => day(p.date) < input.opening!.openingDay)
          .map((p) => p.value),
      );
      carry = roundMoney(input.opening.value - inSheet + due);
    }

    const extrasInItems: AnnualExtraItem[] = [];
    const extrasOutItems: AnnualExtraItem[] = [];
    if (carry !== null && carry != 0) {
      const item = {
        date: null,
        description:
          y === preYear
            ? `Saldo anterior (planilha de ${y})`
            : y == input.opening?.year && preYear === null
              ? `Saldo inicial (saldo final de ${y - 1} na planilha)`
              : `Saldo final de ${y - 1}`,
        value: Math.abs(carry),
      };
      (carry > 0 ? extrasInItems : extrasOutItems).push(item);
    }
    if (y == startYear) {
      for (const p of payments.filter((p) => p.date.getUTCFullYear() < startYear)) {
        extrasInItems.push({
          date: day(p.date),
          description: `Pagamento de ${br(day(p.date))}, feito depois do saldo inicial`,
          value: roundMoney(p.value),
        });
      }
    }
    for (const e of input.extras) {
      const ey = e.date.getUTCFullYear();
      if (ey != y && !(y == startYear && ey < startYear)) continue;
      (e.type == "CREDIT" ? extrasInItems : extrasOutItems).push({
        date: day(e.date),
        description: e.description || (e.type == "CREDIT" ? "Crédito" : "Débito"),
        value: roundMoney(e.value),
      });
    }
    const byDate = (a: AnnualExtraItem, b: AnnualExtraItem) =>
      (a.date ?? "").localeCompare(b.date ?? "");
    extrasInItems.sort(byDate);
    extrasOutItems.sort(byDate);

    const paid = sum(months.map((m) => m.paid));
    const extrasIn = sum(extrasInItems.map((i) => i.value));
    const extrasOut = sum(extrasOutItems.map((i) => i.value));
    const balance = roundMoney(paid + extrasIn - due - extrasOut);
    row = {
      months,
      paid,
      due,
      extrasIn,
      extrasOut,
      extrasInItems,
      extrasOutItems,
      balance,
    };
    carry = balance;
  }
  return row;
};

/** A linha tem alguma coisa no ano (mensalidade, pagamento ou extra)? */
export const annualRowHasData = (row: AnnualRow) =>
  row.months.some((m) => m.fee !== null) ||
  row.paid != 0 ||
  row.extrasIn != 0 ||
  row.extrasOut != 0;
