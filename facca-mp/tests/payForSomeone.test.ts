import { describe, expect, it } from "vitest";
import { db } from "@/lib/prisma";
import { loginAs } from "./session";
import { balanceOf, createUser } from "./factories";
import {
  addPayListItem,
  deletePayIntent,
  getMyPayList,
  getOpenPayIntents,
  getPayTargets,
  rememberPayTarget,
  removePayListItem,
} from "@/app/utils/db/payIntents";
import createFinancialOp from "@/app/utils/db/createFinancialOp";
import { importStatementPayments } from "@/app/utils/db/statementImport";
import { createFaccaPayment, importFaccaPayments } from "@/app/utils/db/facca/payments";
import { createFaccaMembers, updateFaccaMember } from "@/app/utils/db/facca/members";
import { applyOpeningBalances } from "@/app/utils/db/facca/opening";
import { optionsFor, pickIntents } from "@/lib/matchIntents";

describe("pagar para alguém: escolha e Pix", () => {
  it("lista as pessoas com quanto devem e lembra a última escolhida", async () => {
    const ana = await createUser({ name: "Ana", balance: -10 });
    const bia = await createUser({ name: "Bia", balance: -25 });
    await createUser({ name: "Caio", balance: 5 });
    loginAs(ana.id);
    let targets = await getPayTargets("MP");
    expect(targets?.myDebt).toBe(10);
    expect(targets?.targets.map((t) => [t.name, t.debt])).toEqual([
      ["Bia", 25],
      ["Caio", 0],
    ]);
    expect(targets?.lastTargetId).toBeNull();

    expect(await addPayListItem("MP", bia.id, 25)).toEqual({ ok: true });
    targets = await getPayTargets("MP");
    expect(targets?.lastTargetId).toBe(bia.id);
    expect(await addPayListItem("MP", ana.id, 5)).toMatchObject({ ok: false });
    expect(await addPayListItem("MP", bia.id, 0)).toMatchObject({ ok: false });
    loginAs(null);
    expect(await getPayTargets("MP")).toBeNull();
  });

  it("guarda a pessoa na conta ao escolher, sem precisar gerar o Pix", async () => {
    const ana = await createUser({ name: "Ana", balance: -10 });
    const bia = await createUser({ name: "Bia", balance: -25 });
    const caio = await createUser({ name: "Caio", balance: 5 });
    loginAs(ana.id);
    expect(await rememberPayTarget("MP", caio.id)).toEqual({ ok: true });
    expect((await getPayTargets("MP"))?.lastTargetId).toBe(caio.id);

    // a escolha mais recente vale mais que um item antigo da lista
    await addPayListItem("MP", bia.id, 25);
    expect((await getPayTargets("MP"))?.lastTargetId).toBe(bia.id);
    await rememberPayTarget("MP", caio.id);
    expect((await getPayTargets("MP"))?.lastTargetId).toBe(caio.id);

    // MP e FACCA são guardados separados; FACCA sem escolha fica vazio
    expect((await getPayTargets("FACCA"))?.lastTargetId).toBeNull();

    // não aceita a própria pessoa nem quem não existe; vazio apaga
    expect(await rememberPayTarget("MP", ana.id)).toMatchObject({ ok: false });
    expect(await rememberPayTarget("MP", "nao-existe")).toMatchObject({ ok: false });
    expect(await rememberPayTarget("MP", "")).toEqual({ ok: true });
    expect((await getPayTargets("MP"))?.lastTargetId).toBe(bia.id); // volta para o último item

    loginAs(null);
    expect(await rememberPayTarget("MP", caio.id)).toMatchObject({ ok: false });
  });

  it("FACCA: guarda o membro escolhido, nunca o próprio", async () => {
    const manager = await createUser({ role: "MASTER" });
    const ana = await createUser({ name: "Ana" });
    loginAs(manager.id);
    const year = new Date().getUTCFullYear() + 1;
    await createFaccaMembers("ANA\nBRUNO", `${year}-01`);
    const anaM = await db.faccaMember.findUniqueOrThrow({ where: { name: "ANA" } });
    const bruno = await db.faccaMember.findUniqueOrThrow({ where: { name: "BRUNO" } });
    await updateFaccaMember(anaM.id, { name: "ANA", activeFrom: `${year}-01`, activeUntil: "", userId: ana.id });

    loginAs(ana.id);
    expect(await rememberPayTarget("FACCA", anaM.id)).toMatchObject({ ok: false });
    expect(await rememberPayTarget("FACCA", bruno.id)).toEqual({ ok: true });
    expect((await getPayTargets("FACCA"))?.lastTargetId).toBe(bruno.id);
    expect((await getPayTargets("MP"))?.lastTargetId).toBeNull();
  });

  it("sugere os itens do mais antigo para o mais novo enquanto o valor cobre", () => {
    const intents = [
      { id: "a", payerId: "u1", amount: 20 },
      { id: "b", payerId: "u1", amount: 30 },
      { id: "c", payerId: "u1", amount: 5 },
      { id: "d", payerId: "u2", amount: 10 },
    ];
    const picked = pickIntents(
      [
        { key: "1", payerId: "u1", value: 25.01 },
        { key: "2", payerId: "u1", value: 30 },
        { key: "3", payerId: "u2", value: 9 },
      ],
      intents,
    );
    // 20 + 5 cabem em 25,01; o de 30 fica para a segunda entrada
    expect(Object.fromEntries(Object.entries(picked).map(([k, v]) => [k, v.map((i) => i.id)]))).toEqual({
      "1": ["a", "c"],
      "2": ["b"],
    });
    // cada entrada mostra os seus e os da pessoa que não foram para outra
    expect(optionsFor("1", "u1", intents, picked).map((i) => i.id)).toEqual(["a", "c"]);
    expect(optionsFor("3", "u2", intents, picked).map((i) => i.id)).toEqual(["d"]);
  });

  it("a pessoa monta a lista e tira itens enquanto estão pendentes", async () => {
    const manager = await createUser({ role: "MASTER" });
    const ana = await createUser({ name: "Ana", balance: -10 });
    const bia = await createUser({ name: "Bia", balance: -25 });
    const caio = await createUser({ name: "Caio" });
    loginAs(ana.id);
    await addPayListItem("MP", bia.id, 25);
    await addPayListItem("MP", caio.id, 7);
    let list = await getMyPayList("MP");
    expect(list?.map((i) => [i.targetName, i.value])).toEqual([
      ["Bia", 25],
      ["Caio", 7],
    ]);
    expect(await getMyPayList("FACCA")).toEqual([]);

    // outra pessoa não apaga item da Ana
    loginAs(caio.id);
    expect(await removePayListItem(list![1].id)).toMatchObject({ ok: false });
    loginAs(ana.id);
    expect(await removePayListItem(list![1].id)).toEqual({ ok: true });
    list = await getMyPayList("MP");
    expect(list?.map((i) => i.targetName)).toEqual(["Bia"]);

    // o gerente apaga; quem não é gerente não
    expect(await deletePayIntent(list![0].id)).toMatchObject({ ok: false });
    loginAs(manager.id);
    expect(await deletePayIntent(list![0].id)).toEqual({ ok: true });
    expect(await getOpenPayIntents("MP")).toEqual([]);

    // o registro guarda quem fez o quê
    const logs = await db.auditLog.findMany({ orderBy: { createdAt: "asc" } });
    expect(logs.map((l) => [l.action, l.actorName])).toEqual([
      ["pagar-para-alguem.adicionar.mp", "Ana"],
      ["pagar-para-alguem.adicionar.mp", "Ana"],
      ["pagar-para-alguem.apagar.mp", "Ana"],
      ["pagar-para-alguem.apagar-gerente.mp", manager.name],
    ]);
  });

  it("item pendente não vence com o tempo", async () => {
    const manager = await createUser({ role: "MASTER" });
    const ana = await createUser({ name: "Ana" });
    const bia = await createUser({ name: "Bia" });
    loginAs(ana.id);
    await addPayListItem("MP", bia.id, 10);
    await db.payIntent.updateMany({ data: { createdAt: new Date("2020-01-01") } });
    loginAs(manager.id);
    expect((await getOpenPayIntents("MP"))?.length).toBe(1);
  });
});

describe("pagar para alguém: importação", () => {
  it("no MP, a parte da outra pessoa vai para ela e mostra quem pagou", async () => {
    const manager = await createUser({ role: "MASTER" });
    const ana = await createUser({ name: "Ana", balance: -10 });
    const bia = await createUser({ name: "Bia", balance: -25 });
    loginAs(ana.id);
    await addPayListItem("MP", bia.id, 25);
    loginAs(manager.id);
    const [intent] = (await getOpenPayIntents("MP"))!;
    expect(intent).toMatchObject({ payerName: "Ana", targetName: "Bia", total: 25 });

    // Pagamento de outra pessoa não usa o pedido da Ana
    const other = await createUser();
    await importStatementPayments([
      { key: "01/12 | X | 35", userId: other.id, value: 35, intentIds: [intent.id] },
    ]);
    expect(await balanceOf(bia.id)).toBe(-25);

    await importStatementPayments([
      { key: "02/12 | ANA | 35", userId: ana.id, value: 35, intentIds: [intent.id] },
    ]);
    expect(await balanceOf(ana.id)).toBe(0);
    expect(await balanceOf(bia.id)).toBe(0);
    const op = await db.financialOperation.findFirstOrThrow({ where: { userID: bia.id } });
    expect(op.observation).toBe("Pago por Ana");
    expect(await getOpenPayIntents("MP")).toEqual([]);

    // Não aplica duas vezes
    await importStatementPayments([
      { key: "03/12 | ANA | 35", userId: ana.id, value: 35, intentIds: [intent.id] },
    ]);
    expect(await balanceOf(bia.id)).toBe(0);
    expect(await balanceOf(ana.id)).toBe(35);
  });

  it("na FACCA, vira débito de quem pagou e crédito de quem recebeu", async () => {
    const manager = await createUser({ role: "MASTER" });
    const ana = await createUser({ name: "Ana" });
    loginAs(manager.id);
    const year = new Date().getUTCFullYear() + 1;
    await createFaccaMembers("ANA\nBRUNO", `${year}-01`);
    const anaM = await db.faccaMember.findUniqueOrThrow({ where: { name: "ANA" } });
    const bruno = await db.faccaMember.findUniqueOrThrow({ where: { name: "BRUNO" } });
    await updateFaccaMember(anaM.id, { name: "ANA", activeFrom: `${year}-01`, activeUntil: "", userId: ana.id });
    await applyOpeningBalances(year, [
      { name: "ANA", balance: -20, create: false },
      { name: "BRUNO", balance: -30, create: false },
    ]);

    loginAs(ana.id);
    const targets = await getPayTargets("FACCA");
    expect(targets?.myDebt).toBe(20);
    expect(targets?.targets).toEqual([{ id: bruno.id, name: "BRUNO", debt: 30 }]);
    expect(await addPayListItem("FACCA", bruno.id, 30)).toEqual({ ok: true });

    loginAs(manager.id);
    const [intent] = (await getOpenPayIntents("FACCA"))!;
    expect(intent.payerMemberId).toBe(anaM.id);
    expect(
      await importFaccaPayments([
        {
          date: `${year}-01-05`,
          value: 50,
          externalId: "nubank:x1",
          description: "Pix - ANA",
          payerName: "ANA",
          memberId: anaM.id,
          intentIds: [intent.id],
        },
      ]),
    ).toEqual({ ok: true, created: 1, skipped: 0 });
    const extras = await db.faccaExtra.findMany({ orderBy: { type: "asc" } });
    expect(extras.map((e) => [e.memberId, e.type, Number(e.value), e.description])).toEqual([
      [bruno.id, "CREDIT", 30, "Pago por ANA"],
      [anaM.id, "DEBIT", 30, "Pago para BRUNO"],
    ]);
  });

  it("lançamento à mão dá baixa nos itens marcados, no MP e na FACCA", async () => {
    const manager = await createUser({ role: "MASTER" });
    const ana = await createUser({ name: "Ana", balance: -10 });
    const bia = await createUser({ name: "Bia", balance: -25 });
    const caio = await createUser({ name: "Caio", balance: -7 });
    loginAs(ana.id);
    await addPayListItem("MP", bia.id, 25);
    await addPayListItem("MP", caio.id, 7);
    loginAs(manager.id);
    const [toBia, toCaio] = (await getOpenPayIntents("MP"))!;
    expect(
      await createFinancialOp({
        userId: ana.id,
        type: "REFUND",
        value: 35,
        observation: "dinheiro",
        transactionBy: manager.id,
        intentIds: [toBia.id],
      }),
    ).toBe(true);
    expect(await balanceOf(ana.id)).toBe(0);
    expect(await balanceOf(bia.id)).toBe(0);
    expect(await balanceOf(caio.id)).toBe(-7);
    expect((await getOpenPayIntents("MP"))?.map((i) => i.id)).toEqual([toCaio.id]);

    // FACCA
    const year = new Date().getUTCFullYear() + 1;
    await createFaccaMembers("ANA\nBRUNO", `${year}-01`);
    const anaM = await db.faccaMember.findUniqueOrThrow({ where: { name: "ANA" } });
    const bruno = await db.faccaMember.findUniqueOrThrow({ where: { name: "BRUNO" } });
    await updateFaccaMember(anaM.id, { name: "ANA", activeFrom: `${year}-01`, activeUntil: "", userId: ana.id });
    loginAs(ana.id);
    await addPayListItem("FACCA", bruno.id, 12);
    loginAs(manager.id);
    const [toBruno] = (await getOpenPayIntents("FACCA"))!;
    expect(
      await createFaccaPayment(anaM.id, `${year}-01-10`, 12, "dinheiro", [toBruno.id]),
    ).toEqual({ ok: true });
    expect(await getOpenPayIntents("FACCA")).toEqual([]);
    const credit = await db.faccaExtra.findFirstOrThrow({ where: { memberId: bruno.id } });
    expect([credit.type, Number(credit.value)]).toEqual(["CREDIT", 12]);

    const actions = (await db.auditLog.findMany()).map((l) => l.action);
    expect(actions).toContain("mp.saldo.adicionar");
    expect(actions).toContain("facca.pagamento.lancar");
  });
});
