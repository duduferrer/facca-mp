import { describe, expect, it } from "vitest";
import { db } from "@/lib/prisma";
import { loginAs } from "./session";
import { balanceOf, createUser } from "./factories";
import {
  createPayIntent,
  getOpenPayIntents,
  getPayTargets,
  rememberPayTarget,
} from "@/app/utils/db/payIntents";
import { importStatementPayments } from "@/app/utils/db/statementImport";
import { importFaccaPayments } from "@/app/utils/db/facca/payments";
import { createFaccaMembers, updateFaccaMember } from "@/app/utils/db/facca/members";
import { applyOpeningBalances } from "@/app/utils/db/facca/opening";
import { matchIntents } from "@/lib/matchIntents";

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

    expect(await createPayIntent("MP", bia.id, 25, true)).toEqual({ ok: true, total: 35 });
    targets = await getPayTargets("MP");
    expect(targets?.lastTargetId).toBe(bia.id);
    expect(await createPayIntent("MP", ana.id, 5, false)).toMatchObject({ ok: false });
    expect(await createPayIntent("MP", bia.id, 0, false)).toMatchObject({ ok: false });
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

    // a escolha mais recente vale mais que um Pix antigo
    await createPayIntent("MP", bia.id, 25, false);
    expect((await getPayTargets("MP"))?.lastTargetId).toBe(bia.id);
    await rememberPayTarget("MP", caio.id);
    expect((await getPayTargets("MP"))?.lastTargetId).toBe(caio.id);

    // MP e FACCA são guardados separados; FACCA sem escolha fica vazio
    expect((await getPayTargets("FACCA"))?.lastTargetId).toBeNull();

    // não aceita a própria pessoa nem quem não existe; vazio apaga
    expect(await rememberPayTarget("MP", ana.id)).toMatchObject({ ok: false });
    expect(await rememberPayTarget("MP", "nao-existe")).toMatchObject({ ok: false });
    expect(await rememberPayTarget("MP", "")).toEqual({ ok: true });
    expect((await getPayTargets("MP"))?.lastTargetId).toBe(bia.id); // volta para o último Pix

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

  it("liga cada entrada a um pedido só, pela pessoa e pelo total", () => {
    const intents = [
      { id: "a", payerId: "u1", total: 35 },
      { id: "b", payerId: "u1", total: 35 },
      { id: "c", payerId: "u2", total: 10 },
    ];
    expect(
      matchIntents(
        [
          { key: "1", payerId: "u1", value: 35 },
          { key: "2", payerId: "u1", value: 35.005 },
          { key: "3", payerId: "u1", value: 35 },
          { key: "4", payerId: "u2", value: 11 },
        ],
        intents,
      ),
    ).toEqual({ "1": intents[0], "2": intents[1] });
  });
});

describe("pagar para alguém: importação", () => {
  it("no MP, a parte da outra pessoa vai para ela e mostra quem pagou", async () => {
    const manager = await createUser({ role: "MASTER" });
    const ana = await createUser({ name: "Ana", balance: -10 });
    const bia = await createUser({ name: "Bia", balance: -25 });
    loginAs(ana.id);
    await createPayIntent("MP", bia.id, 25, true);
    loginAs(manager.id);
    const [intent] = (await getOpenPayIntents("MP"))!;
    expect(intent).toMatchObject({ payerName: "Ana", targetName: "Bia", total: 35 });

    // Pagamento de outra pessoa não usa o pedido da Ana
    const other = await createUser();
    await importStatementPayments([
      { key: "01/12 | X | 35", userId: other.id, value: 35, intentId: intent.id },
    ]);
    expect(await balanceOf(bia.id)).toBe(-25);

    await importStatementPayments([
      { key: "02/12 | ANA | 35", userId: ana.id, value: 35, intentId: intent.id },
    ]);
    expect(await balanceOf(ana.id)).toBe(0);
    expect(await balanceOf(bia.id)).toBe(0);
    const op = await db.financialOperation.findFirstOrThrow({ where: { userID: bia.id } });
    expect(op.observation).toBe("Pago por Ana");
    expect(await getOpenPayIntents("MP")).toEqual([]);

    // Não aplica duas vezes
    await importStatementPayments([
      { key: "03/12 | ANA | 35", userId: ana.id, value: 35, intentId: intent.id },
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
    expect(await createPayIntent("FACCA", bruno.id, 30, true)).toEqual({ ok: true, total: 50 });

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
          intentId: intent.id,
        },
      ]),
    ).toEqual({ ok: true, created: 1, skipped: 0 });
    const extras = await db.faccaExtra.findMany({ orderBy: { type: "asc" } });
    expect(extras.map((e) => [e.memberId, e.type, Number(e.value), e.description])).toEqual([
      [bruno.id, "CREDIT", 30, "Pago por ANA"],
      [anaM.id, "DEBIT", 30, "Pago para BRUNO"],
    ]);
  });
});
