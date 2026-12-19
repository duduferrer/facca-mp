import { describe, expect, it } from "vitest";
import { db } from "@/lib/prisma";
import { loginAs } from "./session";
import { balanceOf, createUser } from "./factories";
import {
  approveRefund,
  getMyRefunds,
  getRefunds,
  rejectRefund,
  requestRefund,
} from "@/app/utils/db/refunds";
import { getMyBalances, transferBalance } from "@/app/utils/db/transferBalance";
import { createFaccaMembers, updateFaccaMember } from "@/app/utils/db/facca/members";
import { applyOpeningBalances } from "@/app/utils/db/facca/opening";

const setup = async (mp = 0, facca = 0) => {
  const manager = await createUser({ role: "MASTER" });
  const user = await createUser({ name: "Ana", balance: mp });
  loginAs(manager.id);
  const year = new Date().getUTCFullYear() + 1; // sem mensalidade ainda
  await createFaccaMembers("ANA", `${year}-01`);
  const ana = await db.faccaMember.findUniqueOrThrow({ where: { name: "ANA" } });
  await updateFaccaMember(ana.id, { name: "ANA", activeFrom: `${year}-01`, activeUntil: "", userId: user.id });
  await applyOpeningBalances(year, [{ name: "ANA", balance: facca, create: false }]);
  loginAs(user.id);
  return { manager, user, ana };
};

describe("reembolso", () => {
  it("o usuário pede e o gerente aprova no saldo do MP", async () => {
    const { manager, user } = await setup(-10);
    expect(await requestRefund(25.5, "copos descartáveis", "MP")).toEqual({ ok: true });
    expect((await getMyRefunds())?.[0]).toMatchObject({ status: "PENDING", value: 25.5 });
    expect(await getRefunds()).toBeUndefined();
    const [refund] = await db.refundRequest.findMany();
    expect(await approveRefund(refund.id)).toMatchObject({ ok: false });

    loginAs(manager.id);
    expect(await approveRefund(refund.id)).toEqual({ ok: true });
    expect(await approveRefund(refund.id)).toMatchObject({ ok: false }); // não credita 2x
    expect(await balanceOf(user.id)).toBe(15.5);
    const op = await db.financialOperation.findFirstOrThrow({ where: { userID: user.id } });
    expect(op).toMatchObject({ type: "REFUND", observation: "Reembolso: copos descartáveis" });
  });

  it("no saldo da FACCA vira crédito extra do membro", async () => {
    const { manager, ana } = await setup();
    expect(await requestRefund(40, "café", "FACCA")).toEqual({ ok: true });
    const [refund] = await db.refundRequest.findMany();
    loginAs(manager.id);
    expect(await approveRefund(refund.id)).toEqual({ ok: true });
    const extra = await db.faccaExtra.findFirstOrThrow({ where: { memberId: ana.id } });
    expect(extra.type).toBe("CREDIT");
    expect(Number(extra.value)).toBe(40);
  });

  it("recusa pedido inválido e quem não é membro não pede na FACCA", async () => {
    await setup();
    expect(await requestRefund(0, "x", "MP")).toMatchObject({ ok: false });
    expect(await requestRefund(10, "  ", "MP")).toMatchObject({ ok: false });
    const other = await createUser();
    loginAs(other.id);
    expect(await requestRefund(10, "x", "FACCA")).toMatchObject({ ok: false });
    loginAs(null);
    expect(await requestRefund(10, "x", "MP")).toMatchObject({ ok: false });
  });

  it("gerente recusa e o saldo não muda", async () => {
    const { manager, user } = await setup(5);
    await requestRefund(10, "x", "MP");
    const [refund] = await db.refundRequest.findMany();
    loginAs(manager.id);
    expect(await rejectRefund(refund.id)).toEqual({ ok: true });
    expect(await approveRefund(refund.id)).toMatchObject({ ok: false });
    expect(await balanceOf(user.id)).toBe(5);
  });
});

describe("transferência entre saldos", () => {
  it("passa do MP para a FACCA só o que sobra", async () => {
    const { user } = await setup(30, -10);
    expect(await transferBalance("MP", 40)).toMatchObject({ ok: false });
    expect(await transferBalance("MP", 25)).toEqual({ ok: true });
    expect(await balanceOf(user.id)).toBe(5);
    expect(await getMyBalances()).toEqual({ mp: 5, facca: 15 });
  });

  it("passa da FACCA para o MP só o que sobra", async () => {
    const { user } = await setup(-20, 50);
    expect(await transferBalance("FACCA", 60)).toMatchObject({ ok: false });
    expect(await transferBalance("FACCA", 20)).toEqual({ ok: true });
    expect(await getMyBalances()).toEqual({ mp: 0, facca: 30 });
    expect(await balanceOf(user.id)).toBe(0);
  });

  it("quem não é membro ou não está logado não transfere", async () => {
    await setup(100);
    expect(await transferBalance("MP", 0)).toMatchObject({ ok: false });
    const other = await createUser({ balance: 100 });
    loginAs(other.id);
    expect(await transferBalance("MP", 10)).toMatchObject({ ok: false });
    loginAs(null);
    expect(await transferBalance("MP", 10)).toMatchObject({ ok: false });
    expect(await getMyBalances()).toBeNull();
  });
});
