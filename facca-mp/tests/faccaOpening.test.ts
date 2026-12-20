import { describe, expect, it } from "vitest";
import { db } from "@/lib/prisma";
import { loginAs } from "./session";
import { createUser } from "./factories";
import { applyOpeningBalances, matchOpeningBalances } from "@/app/utils/db/facca/opening";
import { createFaccaMembers, updateFaccaMember } from "@/app/utils/db/facca/members";
import { createAbsence } from "@/app/utils/db/facca/absences";
import { getFaccaOverview } from "@/app/utils/db/facca/overview";
import { memberBalance, parseDay } from "@/lib/faccaFees";

describe("FACCA: saldo inicial do ano", () => {
  it("só gerentes conferem e gravam saldos", async () => {
    const user = await createUser();
    loginAs(user.id);
    expect(await matchOpeningBalances([{ name: "A", balance: 1 }])).toBeUndefined();
    expect(
      await applyOpeningBalances(2027, [{ name: "A", balance: 1, create: true }]),
    ).toMatchObject({ ok: false });
    expect(await db.faccaMember.count()).toBe(0);
  });

  it("confere os nomes da planilha com os membros do site", async () => {
    const manager = await createUser({ role: "MASTER" });
    loginAs(manager.id);
    await createFaccaMembers("JOÃO\nMARIA", "2026-01");
    const result = await matchOpeningBalances([
      { name: "joao", balance: -10 },
      { name: "PEDRO", balance: 5 },
    ]);
    expect(result?.matches).toMatchObject([
      { name: "joao", memberName: "JOÃO", current: null },
      { name: "PEDRO", memberId: null },
    ]);
    expect(result?.missing).toEqual(["MARIA"]);
  });

  it("grava os saldos, cadastra só os novos marcados e pode ser refeito", async () => {
    const manager = await createUser({ role: "MASTER" });
    loginAs(manager.id);
    await createFaccaMembers("JOÃO", "2026-01");
    expect(
      await applyOpeningBalances(2027, [
        { name: "joao", balance: -10, create: false },
        { name: "PEDRO", balance: 5, create: true },
        { name: "SAIU", balance: 0, create: false },
      ]),
    ).toEqual({ ok: true, updated: 2, created: 1 });
    const pedro = await db.faccaMember.findUniqueOrThrow({
      where: { name: "PEDRO" },
      include: { opening: true },
    });
    expect(pedro.activeFrom.toISOString().slice(0, 10)).toBe("2027-01-01");
    expect(Number(pedro.opening?.value)).toBe(5);
    expect(await db.faccaMember.findUnique({ where: { name: "SAIU" } })).toBeNull();

    expect(
      await applyOpeningBalances(2027, [{ name: "JOÃO", balance: -20, create: false }]),
    ).toEqual({ ok: true, updated: 1, created: 0 });
    const openings = await db.faccaOpening.findMany();
    expect(openings).toHaveLength(2);
    expect(openings.map((o) => Number(o.value)).sort((a, b) => a - b)).toEqual([-20, 5]);
  });

  it("recusa ano ou valores inválidos", async () => {
    const manager = await createUser({ role: "MASTER" });
    loginAs(manager.id);
    expect(
      await applyOpeningBalances(1999, [{ name: "A", balance: 1, create: true }]),
    ).toMatchObject({ ok: false });
    expect(
      await applyOpeningBalances(2027, [{ name: "A", balance: NaN, create: true }]),
    ).toMatchObject({ ok: false });
    expect(await applyOpeningBalances(2027, [])).toMatchObject({ ok: false });
  });

  it("o saldo de hoje é o saldo inicial menos as mensalidades desde aquele ano", () => {
    const member = { activeFrom: parseDay("2025-01-01")!, activeUntil: null };
    const balance = memberBalance({
      member,
      absences: [{ beginDate: parseDay("2027-02-01")!, endDate: parseDay("2027-02-28")! }],
      feesByYear: { 2027: { 3: 60 } },
      opening: { year: 2027, value: -10 },
      today: { year: 2027, month: 3 },
    });
    // janeiro 50 + fevereiro 0 (afastado) + março 60 = 110
    expect(balance).toBe(-120);
    expect(
      memberBalance({
        member,
        absences: [],
        feesByYear: {},
        opening: { year: 2027, value: 0 },
        payments: 100,
        today: { year: 2027, month: 1 },
      }),
    ).toBe(50);
  });

  it("a página da FACCA mostra o saldo de cada um", async () => {
    const manager = await createUser({ role: "MASTER" });
    const user = await createUser();
    loginAs(manager.id);
    await createFaccaMembers("ANA", "2020-01");
    const ana = await db.faccaMember.findUniqueOrThrow({ where: { name: "ANA" } });
    await updateFaccaMember(ana.id, {
      name: "ANA",
      activeFrom: "2020-01",
      activeUntil: "",
      userId: user.id,
    });
    const year = new Date().getUTCFullYear() + 1; // ano que ainda não começou
    await applyOpeningBalances(year, [{ name: "ANA", balance: -30, create: false }]);
    await createAbsence(ana.id, `${year}-01-01`, `${year}-01-31`);
    loginAs(user.id);
    const overview = await getFaccaOverview(year);
    expect(overview?.me?.balance).toBe(-30);
    expect(overview?.me?.opening).toEqual({ year, value: -30 });
  });

  it("pagamento feito depois de trazer o saldo inicial conta, mesmo no ano anterior", async () => {
    const manager = await createUser({ role: "MASTER" });
    const user = await createUser();
    loginAs(manager.id);
    await createFaccaMembers("ANA", "2020-01");
    const ana = await db.faccaMember.findUniqueOrThrow({ where: { name: "ANA" } });
    await updateFaccaMember(ana.id, {
      name: "ANA",
      activeFrom: "2020-01",
      activeUntil: "",
      userId: user.id,
    });
    const year = new Date().getUTCFullYear() + 1; // saldo trazido para o ano que vem
    await applyOpeningBalances(year, [{ name: "ANA", balance: 94.93, create: false }]);
    const today = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(
      new Date(),
    );
    const day = (iso: string) => new Date(`${iso}T00:00:00Z`);
    const longAgo = new Date(Date.UTC(year - 1, 0, 2)).toISOString().slice(0, 10);
    await db.faccaPayment.createMany({
      data: [
        // feito hoje: não está na planilha, conta
        { memberId: ana.id, date: day(today), value: 0.01, createdById: manager.id },
        // de antes do saldo inicial: já está na planilha, não conta
        { memberId: ana.id, date: day(longAgo), value: 5, createdById: manager.id },
      ],
    });
    await db.faccaExtra.create({
      data: {
        memberId: ana.id,
        type: "CREDIT",
        value: 0.01,
        date: day(today),
        createdById: manager.id,
      },
    });
    loginAs(user.id);
    expect((await getFaccaOverview(year))?.me?.balance).toBe(94.95);
  });
});
