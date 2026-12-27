import { describe, expect, it } from "vitest";
import { db } from "@/lib/prisma";
import { loginAs } from "./session";
import { createUser } from "./factories";
import { applyShoppingList } from "@/app/utils/db/facca/shopping";
import {
  createFaccaCashEntry,
  deleteFaccaCashEntry,
  getFaccaCashBook,
  getFaccaCashTotals,
  setFaccaCashReimbursed,
  updateFaccaCashEntry,
} from "@/app/utils/db/facca/cash";
import { buildCashLines, cashTotals, CashOp } from "@/lib/faccaCash";
import { formatDay, todayInBrazil } from "@/lib/faccaFees";

const op = (data: Partial<CashOp>): CashOp => ({
  id: Math.random().toString(36).slice(2),
  date: "2027-03-10",
  type: "OUTCOME",
  value: 10,
  observation: null,
  isMP: false,
  isPurchase: false,
  paidBy: null,
  reimbursedAt: null,
  reimbursedBy: null,
  ...data,
});

describe("Caixa da FACCA: linhas e totais", () => {
  it("soma as compras do mesmo dia (FACCA e MP) numa linha só", () => {
    const lines = buildCashLines([
      op({ isPurchase: true, value: 26.39, observation: "Compra: Papel Toalha (1x)" }),
      op({ isPurchase: true, value: 69.99, isMP: true, observation: "Compra: Ouro Branco (1x)" }),
      op({ isPurchase: true, value: 5, date: "2027-03-11", observation: "Compra: Sal (1x)" }),
      op({ value: 80, observation: "Gás de cozinha" }),
      op({ type: "INCOME", value: 100, observation: "Rifa", date: "2027-03-09" }),
    ]);
    expect(lines.map((l) => [l.date, l.kind, l.value])).toEqual([
      ["2027-03-11", "purchase", 5],
      ["2027-03-10", "purchase", 96.38],
      ["2027-03-10", "entry", 80],
      ["2027-03-09", "entry", 100],
    ]);
    const day = lines[1];
    expect(day.description).toBe("Compras do mercado (2 itens)");
    expect(day.items.map((i) => [i.name, i.isMP])).toEqual([
      ["Papel Toalha (1x)", false],
      ["Ouro Branco (1x)", true],
    ]);
  });

  it("a linha do dia só conta como reembolsada com todos os itens marcados", () => {
    const at = "2027-03-12T12:00:00.000Z";
    const [half] = buildCashLines([
      op({ isPurchase: true, reimbursedAt: at }),
      op({ isPurchase: true }),
    ]);
    expect(half.reimbursed).toBeNull();
    const [all] = buildCashLines([
      op({ isPurchase: true, reimbursedAt: at, reimbursedBy: "Dudu" }),
      op({ isPurchase: true, reimbursedAt: at, reimbursedBy: "Dudu" }),
    ]);
    expect(all.reimbursed).toEqual({ at, by: "Dudu" });
  });

  it("saldo = mensalidades + entradas − gastos", () => {
    expect(
      cashTotals(
        [
          { type: "INCOME", value: 100 },
          { type: "OUTCOME", value: 96.38 },
          { type: "OUTCOME", value: 80 },
        ],
        500,
      ),
    ).toEqual({ fees: 500, income: 100, expenses: 176.38, balance: 423.62 });
  });
});

describe("Caixa da FACCA: no banco", () => {
  it("só gerentes leem e lançam; todos logados veem os totais", async () => {
    const user = await createUser();
    loginAs(user.id);
    expect(await getFaccaCashBook()).toBeUndefined();
    expect(
      await createFaccaCashEntry({
        type: "OUTCOME",
        date: "2027-03-10",
        value: 10,
        description: "Gás",
      }),
    ).toMatchObject({ ok: false });
    expect(await setFaccaCashReimbursed("compra:2027-03-10", true)).toMatchObject({ ok: false });
    expect(await getFaccaCashTotals(2027)).toEqual({ fees: 0, income: 0, expenses: 0, balance: 0 });
    loginAs(null);
    expect(await getFaccaCashTotals(2027)).toBeNull();
  });

  it("lança, corrige, marca o check e apaga um gasto à mão", async () => {
    const manager = await createUser({ role: "MASTER", name: "Dudu" });
    loginAs(manager.id);
    const member = await db.faccaMember.create({
      data: { name: "EDUARDO", activeFrom: new Date(Date.UTC(2027, 0, 1)) },
    });
    expect(
      await createFaccaCashEntry({
        type: "OUTCOME",
        date: "2027-03-10",
        value: 80,
        description: "Gás de cozinha",
        paidByMemberId: member.id,
      }),
    ).toEqual({ ok: true });
    expect(
      await createFaccaCashEntry({ type: "INCOME", date: "2027-03-09", value: 0, description: "x" }),
    ).toMatchObject({ ok: false });
    let book = await getFaccaCashBook(2027);
    const line = book!.lines[0];
    expect(line).toMatchObject({ kind: "entry", value: 80, paidBy: { name: "EDUARDO" } });

    expect(
      await updateFaccaCashEntry(line.key, {
        type: "OUTCOME",
        date: "2027-03-11",
        value: 85.5,
        description: "Gás de cozinha (13 kg)",
        paidByMemberId: member.id,
      }),
    ).toEqual({ ok: true });
    expect(await setFaccaCashReimbursed(line.key, true)).toEqual({ ok: true });
    book = await getFaccaCashBook(2027);
    expect(book!.lines[0]).toMatchObject({
      date: "2027-03-11",
      value: 85.5,
      reimbursed: { by: "Dudu" },
    });
    expect(book!.totals).toMatchObject({ expenses: 85.5, balance: -85.5 });

    // Entrada não tem check
    await createFaccaCashEntry({ type: "INCOME", date: "2027-03-09", value: 100, description: "Rifa" });
    book = await getFaccaCashBook(2027);
    const income = book!.lines.find((l) => l.type == "INCOME")!;
    expect(await setFaccaCashReimbursed(income.key, true)).toMatchObject({ ok: false });

    expect(await deleteFaccaCashEntry(line.key)).toEqual({ ok: true });
    expect(await db.fACCAOperation.count()).toBe(1);
    expect(await db.auditLog.count({ where: { action: { startsWith: "caixa." } } })).toBe(5);
  });

  it("compras da lista entram somadas no dia, com check do dia inteiro", async () => {
    const manager = await createUser({ role: "MASTER" });
    loginAs(manager.id);
    await applyShoppingList([
      { name: "Papel Toalha", quantity: 1, total: 26.39, isMP: false },
      { name: "Detergente", quantity: 2, total: 7.98, isMP: false },
    ]);
    const today = todayInBrazil();
    const ops = await db.fACCAOperation.findMany();
    expect(ops.every((o) => o.isPurchase && formatDay(o.date).startsWith(String(today.year)))).toBe(
      true,
    );
    let book = await getFaccaCashBook(today.year);
    expect(book!.lines).toHaveLength(1);
    const day = book!.lines[0];
    expect(day).toMatchObject({ kind: "purchase", value: 34.37 });
    // Itens da lista não são editados nem apagados no caixa
    expect(await deleteFaccaCashEntry(day.items[0].id)).toMatchObject({ ok: false });

    expect(await setFaccaCashReimbursed(day.key, true)).toEqual({ ok: true });
    book = await getFaccaCashBook(today.year);
    expect(book!.lines[0].reimbursed).not.toBeNull();
    expect(await db.fACCAOperation.count({ where: { reimbursedAt: null } })).toBe(0);

    expect(await setFaccaCashReimbursed(day.key, false)).toEqual({ ok: true });
    expect(await db.fACCAOperation.count({ where: { reimbursedAt: null } })).toBe(2);
  });

  it("o desconto da lista diminui só o total do dia, sem mudar os itens", async () => {
    const manager = await createUser({ role: "MASTER" });
    loginAs(manager.id);
    const result = await applyShoppingList(
      [
        { name: "Papel Toalha", quantity: 1, total: 26.39, isMP: false },
        { name: "Detergente", quantity: 2, total: 7.98, isMP: false },
      ],
      4.37,
    );
    expect(result).toMatchObject({ ok: true, expenses: 2, discount: 4.37 });
    const today = todayInBrazil();
    const book = await getFaccaCashBook(today.year);
    expect(book!.lines).toHaveLength(1);
    const day = book!.lines[0];
    expect(day).toMatchObject({
      kind: "purchase",
      value: 30,
      description: "Compras do mercado (2 itens, com desconto)",
    });
    expect(day.items.map((i) => [i.name, i.value, i.discount])).toEqual(
      expect.arrayContaining([
        ["Papel Toalha (1x)", 26.39, false],
        ["Detergente (2x)", 7.98, false],
        ["Desconto da compra", -4.37, true],
      ]),
    );
    expect(book!.totals.expenses).toBe(30);
    // O check do dia marca o desconto junto
    expect(await setFaccaCashReimbursed(day.key, true)).toEqual({ ok: true });
    expect(await db.fACCAOperation.count({ where: { reimbursedAt: null } })).toBe(0);
  });

  it("não aceita desconto negativo nem maior que o total da compra", async () => {
    const manager = await createUser({ role: "MASTER" });
    loginAs(manager.id);
    const items = [{ name: "Sal", quantity: 1, total: 5, isMP: false }];
    expect(await applyShoppingList(items, 5.01)).toMatchObject({ ok: false });
    expect(await applyShoppingList(items, -1)).toMatchObject({ ok: false });
    expect(await db.fACCAOperation.count()).toBe(0);
    expect(await applyShoppingList(items, 0)).toMatchObject({ ok: true, discount: 0 });
    expect(await db.fACCAOperation.count()).toBe(1);
  });

  it("os totais contam as mensalidades pagas no ano", async () => {
    const manager = await createUser({ role: "MASTER" });
    loginAs(manager.id);
    const member = await db.faccaMember.create({
      data: { name: "ANA", activeFrom: new Date(Date.UTC(2027, 0, 1)) },
    });
    await db.faccaPayment.createMany({
      data: [
        { memberId: member.id, date: new Date(Date.UTC(2027, 1, 5)), value: 50, createdById: manager.id },
        { memberId: member.id, date: new Date(Date.UTC(2026, 11, 5)), value: 50, createdById: manager.id },
      ],
    });
    await createFaccaCashEntry({ type: "INCOME", date: "2027-04-01", value: 30, description: "Rifa" });
    await createFaccaCashEntry({ type: "OUTCOME", date: "2027-04-02", value: 20, description: "Gás" });
    expect(await getFaccaCashTotals(2027)).toEqual({
      fees: 50,
      income: 30,
      expenses: 20,
      balance: 60,
    });
  });
});
