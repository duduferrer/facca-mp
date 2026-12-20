import { describe, expect, it } from "vitest";
import { db } from "@/lib/prisma";
import { loginAs } from "./session";
import { createUser } from "./factories";
import { annualRow, AnnualInput } from "@/lib/faccaAnnual";
import { memberBalance, parseDay, todayInBrazil } from "@/lib/faccaFees";
import { createFaccaMembers } from "@/app/utils/db/facca/members";
import { createFaccaPayment } from "@/app/utils/db/facca/payments";
import { createFaccaExtra } from "@/app/utils/db/facca/extras";
import { getFaccaAnnualSummary } from "@/app/utils/db/facca/annual";
import { allFaccaBalances } from "@/app/utils/db/facca/balances";

const d = (s: string) => parseDay(s)!;
const range = (a: string, b: string) => ({ beginDate: d(a), endDate: d(b) });

const base = (over: Partial<AnnualInput> = {}): AnnualInput => ({
  member: { activeFrom: d("2020-01-01"), activeUntil: null },
  ranges: [],
  feesByYear: {},
  opening: null,
  payments: [],
  extras: [],
  today: { year: 2026, month: 12 },
  ...over,
});

describe("FACCA: resumo anual (cálculo)", () => {
  it("monta a linha como a planilha: mensalidade, pagamento, afastamento e extras", () => {
    // Exemplo da planilha de 2026 (A. FRANCO)
    const row = annualRow(
      base({
        ranges: [
          range("2026-01-01", "2026-01-14"),
          range("2026-06-01", "2026-06-03"),
          range("2026-07-01", "2026-07-03"),
          range("2026-10-01", "2026-10-08"),
          range("2026-12-01", "2026-12-16"),
        ],
        opening: { year: 2026, value: 92.66, openingDay: "2026-01-01" },
        payments: [
          { date: d("2026-03-05"), value: 120 },
          { date: d("2026-04-10"), value: 50 },
          { date: d("2026-09-02"), value: 200 },
          { date: d("2026-09-20"), value: 40 },
        ],
      }),
      2026,
    )!;
    expect(row.months.map((m) => m.fee)).toEqual([
      26.67, 50, 50, 50, 50, 45, 45, 50, 50, 36.67, 50, 23.33,
    ]);
    expect(row.months.map((m) => m.absentDays)).toEqual([14, 0, 0, 0, 0, 3, 3, 0, 0, 8, 0, 16]);
    expect(row.months[8]).toMatchObject({
      paid: 240,
      payments: [
        { date: "2026-09-02", value: 200 },
        { date: "2026-09-20", value: 40 },
      ],
    });
    expect(row.paid).toBe(410);
    expect(row.due).toBe(526.67);
    expect(row.extrasIn).toBe(92.66);
    expect(row.extrasInItems[0]).toMatchObject({ date: null, value: 92.66 });
    expect(row.extrasOut).toBe(0);
    expect(row.balance).toBe(-24.01);
  });

  it("leva o saldo final do ano para os extras do ano seguinte e bate com o saldo do site", () => {
    const input = base({
      opening: { year: 2025, value: -10, openingDay: "2025-01-02" },
      payments: [
        { date: d("2025-05-01"), value: 300 },
        { date: d("2026-02-01"), value: 100 },
      ],
      extras: [
        { date: d("2026-03-01"), type: "CREDIT", value: 20, description: "Reembolso" },
        { date: d("2026-04-01"), type: "DEBIT", value: 5, description: null },
      ],
    });
    const y2025 = annualRow(input, 2025)!;
    expect(y2025.extrasOutItems).toMatchObject([{ value: 10 }]);
    expect(y2025.balance).toBe(-10 + 300 - 600);

    const y2026 = annualRow(input, 2026)!;
    expect(y2026.extrasOutItems).toEqual([
      { date: null, description: "Saldo final de 2025", value: 310 },
      { date: "2026-04-01", description: "Débito", value: 5 },
    ]);
    expect(y2026.extrasInItems).toEqual([
      { date: "2026-03-01", description: "Reembolso", value: 20 },
    ]);
    const site = memberBalance({
      member: input.member,
      absences: [],
      feesByYear: {},
      opening: { year: 2025, value: -10 },
      payments: 300 + 100 + 20 - 5,
      today: input.today,
    });
    expect(y2026.balance).toBe(site);
    // O ano antes do saldo inicial aparece (o membro já pagava em 2024) e
    // termina no saldo inicial; antes dele, o membro não aparece
    expect(annualRow(input, 2024)!.balance).toBe(-10);
    expect(annualRow(input, 2023)).toBeNull();
  });

  it("pagamento feito depois do saldo inicial, mas antes do ano, entra no ano anterior e no saldo", () => {
    const input = base({
      opening: { year: 2027, value: 0, openingDay: "2026-12-19" },
      payments: [
        { date: d("2026-12-10"), value: 50 }, // já está na planilha
        { date: d("2026-12-20"), value: 30 },
      ],
      today: { year: 2027, month: 1 },
    });
    const y2026 = annualRow(input, 2026)!;
    expect(y2026.months[11].paid).toBe(80);
    expect(y2026.balance).toBe(30);
    const row = annualRow(input, 2027)!;
    expect(row.extrasInItems).toMatchObject([{ description: "Saldo final de 2026", value: 30 }]);
    expect(row.balance).toBe(30 - 50);
  });

  it("mostra o ano antes do saldo inicial, como a tela de Mensalidades, e bate com o saldo do site", () => {
    // Saldo inicial de 2027 = saldo final de 2026 na planilha, trazido em
    // 19/12/2026; mensalidade de dezembro de 2026 lançada no site
    const input = base({
      member: { activeFrom: d("2026-12-01"), activeUntil: null },
      opening: { year: 2027, value: 138, openingDay: "2026-12-19" },
      payments: [
        { date: d("2026-12-01"), value: 50 }, // já está na planilha
        { date: d("2026-12-20"), value: 30 }, // depois: conta no saldo
      ],
      extras: [{ date: d("2026-12-21"), type: "DEBIT", value: 5, description: "Multa" }],
    });
    const y2026 = annualRow(input, 2026)!;
    expect(y2026.months.map((m) => m.fee)).toEqual([...Array(11).fill(null), 50]);
    expect(y2026.months[11]).toMatchObject({
      paid: 80,
      payments: [
        { date: "2026-12-01", value: 50 },
        { date: "2026-12-20", value: 30 },
      ],
    });
    expect(y2026.paid).toBe(80);
    expect(y2026.due).toBe(50);
    // 138 − 50 (pagamento que já está na planilha) + 50 (dezembro)
    expect(y2026.extrasInItems).toEqual([
      { date: null, description: "Saldo anterior (planilha de 2026)", value: 138 },
    ]);
    expect(y2026.extrasOutItems).toMatchObject([{ description: "Multa", value: 5 }]);
    const site = (today: { year: number; month: number }, payments: number) =>
      memberBalance({
        member: input.member,
        absences: [],
        feesByYear: {},
        opening: { year: 2027, value: 138 },
        payments,
        today,
      });
    expect(y2026.balance).toBe(163);
    expect(y2026.balance).toBe(site(input.today, 30 - 5));

    // No ano seguinte, o saldo de 2026 vira o saldo trazido, sem contar duas vezes
    const next = { ...input, today: { year: 2027, month: 1 } };
    const y2027 = annualRow(next, 2027)!;
    expect(y2027.extrasInItems).toEqual([
      { date: null, description: "Saldo final de 2026", value: 163 },
    ]);
    expect(y2027.extrasOutItems).toEqual([]);
    expect(y2027.paid).toBe(0);
    expect(y2027.balance).toBe(113);
    expect(y2027.balance).toBe(site(next.today, 30 - 5));
    expect(annualRow(next, 2025)).toBeNull();
  });
});

describe("FACCA: resumo anual (tela do gerente)", () => {
  it("só gerente vê, e o saldo do ano atual bate com o saldo do site", async () => {
    const user = await createUser();
    loginAs(user.id);
    expect(await getFaccaAnnualSummary(2026)).toBeUndefined();

    const manager = await createUser({ role: "MASTER" });
    loginAs(manager.id);
    await createFaccaMembers("ANA\nBRUNO", "2026-01");
    const ana = await db.faccaMember.findUniqueOrThrow({ where: { name: "ANA" } });
    const bruno = await db.faccaMember.findUniqueOrThrow({ where: { name: "BRUNO" } });
    expect(await createFaccaPayment(ana.id, "2026-03-10", 80)).toMatchObject({ ok: true });
    expect(await createFaccaExtra(bruno.id, -5, "Multa", "2026-02-01")).toEqual({ ok: true });

    const summary = (await getFaccaAnnualSummary(2026))!;
    expect(summary.rows.map((r) => r.name)).toEqual(["ANA", "BRUNO"]);
    const anaRow = summary.rows[0];
    expect(anaRow.months[2]).toMatchObject({ paid: 80, payments: [{ date: "2026-03-10", value: 80 }] });
    expect(summary.rows[1].extrasOutItems).toMatchObject([{ description: "Multa", value: 5 }]);

    const balances = await allFaccaBalances();
    const currentYear = summary.years[0];
    if (currentYear == 2026) {
      for (const row of summary.rows) {
        expect(row.balance).toBe(balances.find((b) => b.id == row.id)!.balance);
      }
    }
    expect(summary.years).toContain(2026);
  });

  it("com saldo inicial do ano que vem, mostra o ano atual e bate com o saldo do site", async () => {
    const manager = await createUser({ role: "MASTER" });
    loginAs(manager.id);
    const today = todayInBrazil();
    const month = `${today.year}-${String(today.month).padStart(2, "0")}`;
    await createFaccaMembers("ALFA\nBETA", month);
    const alfa = await db.faccaMember.findUniqueOrThrow({ where: { name: "ALFA" } });
    const beta = await db.faccaMember.findUniqueOrThrow({ where: { name: "BETA" } });
    expect(await createFaccaPayment(alfa.id, `${month}-01`, 50)).toMatchObject({ ok: true });
    for (const [m, value] of [[alfa, 138], [beta, -24]] as const) {
      await db.faccaOpening.create({
        data: {
          memberId: m.id,
          year: today.year + 1,
          value,
          createdById: manager.id,
          createdAt: new Date(Date.UTC(today.year, today.month - 1, 1) - 1),
        },
      });
    }

    const summary = (await getFaccaAnnualSummary())!;
    expect(summary.year).toBe(today.year);
    expect(summary.rows.map((r) => r.name)).toEqual(["ALFA", "BETA"]);
    expect(summary.rows[0].months[today.month - 1]).toMatchObject({ fee: 50, paid: 50 });
    const balances = await allFaccaBalances();
    for (const row of summary.rows) {
      expect(row.balance).toBe(balances.find((b) => b.id == row.id)!.balance);
    }
  });
});
