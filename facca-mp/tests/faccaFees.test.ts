import { describe, expect, it } from "vitest";
import {
  absentDaysInMonth,
  feeForMonth,
  isActiveInMonth,
  memberYearFees,
  parseDay,
  sumFees,
  todayInBrazil,
} from "@/lib/faccaFees";

const d = (s: string) => parseDay(s)!;
const range = (a: string, b: string) => ({ beginDate: d(a), endDate: d(b) });

describe("regras da mensalidade da FACCA", () => {
  it("valor proporcional aos dias afastado, como na planilha", () => {
    expect(feeForMonth(50, 0)).toBe(50);
    expect(feeForMonth(50, 14)).toBe(26.67);
    expect(feeForMonth(50, 10)).toBe(33.33);
    expect(feeForMonth(50, 30)).toBe(0);
    expect(feeForMonth(50, 31)).toBe(0);
  });

  it("conta os dias de afastamento dentro de cada mês", () => {
    const abs = [range("2027-01-20", "2027-02-05")];
    expect(absentDaysInMonth(abs, { year: 2027, month: 1 })).toBe(12);
    expect(absentDaysInMonth(abs, { year: 2027, month: 2 })).toBe(5);
    expect(absentDaysInMonth(abs, { year: 2027, month: 3 })).toBe(0);
  });

  it("mês inteiro afastado conta 30 dias, mesmo em fevereiro ou em mês de 31", () => {
    expect(
      absentDaysInMonth([range("2027-02-01", "2027-02-28")], { year: 2027, month: 2 }),
    ).toBe(30);
    expect(
      absentDaysInMonth([range("2026-12-15", "2027-02-10")], { year: 2027, month: 1 }),
    ).toBe(30);
    // 30 de 31 dias: também 30
    expect(
      absentDaysInMonth([range("2027-01-02", "2027-01-31")], { year: 2027, month: 1 }),
    ).toBe(30);
  });

  it("afastamentos que se sobrepõem não contam o mesmo dia duas vezes", () => {
    const abs = [range("2027-03-01", "2027-03-10"), range("2027-03-05", "2027-03-12")];
    expect(absentDaysInMonth(abs, { year: 2027, month: 3 })).toBe(12);
  });

  it("só cobra nos meses em que a pessoa é membro", () => {
    const member = { activeFrom: d("2027-03-01"), activeUntil: d("2027-06-01") };
    expect(isActiveInMonth(member, { year: 2027, month: 2 })).toBe(false);
    expect(isActiveInMonth(member, { year: 2027, month: 3 })).toBe(true);
    expect(isActiveInMonth(member, { year: 2027, month: 6 })).toBe(true);
    expect(isActiveInMonth(member, { year: 2027, month: 7 })).toBe(false);
    const forever = { activeFrom: d("2027-01-01"), activeUntil: null };
    expect(isActiveInMonth(forever, { year: 2030, month: 12 })).toBe(true);
  });

  it("calcula o ano: não cobra meses que ainda não começaram e usa o valor de cada mês", () => {
    const months = memberYearFees({
      member: { activeFrom: d("2027-02-01"), activeUntil: null },
      absences: [range("2027-03-01", "2027-03-15")],
      fees: { 4: 60 },
      year: 2027,
      today: { year: 2027, month: 4 },
    });
    expect(months.map((m) => m.fee)).toEqual([
      null, 50, 25, 60, null, null, null, null, null, null, null, null,
    ]);
    expect(sumFees(months)).toBe(135);
  });

  it("aceita só datas válidas", () => {
    expect(parseDay("2027-02-30")).toBeNull();
    expect(parseDay("27/02/2027")).toBeNull();
    expect(parseDay("2027-02-28")?.toISOString()).toBe("2027-02-28T00:00:00.000Z");
  });

  it("hoje é calculado no horário de Brasília", () => {
    // 1º de janeiro, 01:00 UTC ainda é 31 de dezembro em Brasília
    expect(todayInBrazil(new Date("2027-01-01T01:00:00Z"))).toEqual({
      year: 2026,
      month: 12,
      day: 31,
    });
  });
});
