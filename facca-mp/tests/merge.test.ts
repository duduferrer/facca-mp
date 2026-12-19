import { describe, expect, it } from "vitest";
import { db } from "@/lib/prisma";
import { loginAs } from "./session";
import { balanceOf, createProduct, createUser } from "./factories";
import { getMergePreview, mergeUsers } from "@/app/utils/db/mergeUsers";
import { addOrderToDB } from "@/app/utils/db/createTransaction";
import createFinancialOp from "@/app/utils/db/createFinancialOp";
import { CartProduct } from "@/app/providers/cartProvider";

const addGoogleLogin = (userId: string, providerAccountId: string) =>
  db.account.create({
    data: { userId, type: "oauth", provider: "google", providerAccountId },
  });

describe("juntar contas (mergeUsers)", () => {
  it("leva logins, compras e extrato para a conta base e soma os saldos", async () => {
    const master = await createUser({ role: "MASTER" });
    const base = await createUser({ name: "Ana", email: "ana@test.com", member: true, balance: -10 });
    const other = await createUser({ name: "Ana 2", email: "ana2@test.com", member: false });
    await addGoogleLogin(base.id, "google-ana");
    await addGoogleLogin(other.id, "google-ana2");

    const product = await createProduct({ sellPrice: 10 });
    loginAs(other.id);
    await addOrderToDB([{ ...product, quantity: 3 } as CartProduct], other.id); // -30
    loginAs(master.id);
    await createFinancialOp({ userId: other.id, type: "REFUND", value: 5, observation: "pix", transactionBy: "" }); // +5

    const orderBefore = await db.order.findFirstOrThrow();
    const opBefore = await db.financialOperation.findFirstOrThrow();
    await new Promise((resolve) => setTimeout(resolve, 20));

    const preview = await getMergePreview(base.id, other.id);
    expect(preview?.other).toMatchObject({ balance: -25, orders: 1, operations: 1, googleLogins: 1 });

    expect(await mergeUsers(base.id, other.id)).toEqual({ ok: true });

    // a outra conta some e tudo passa para a base
    expect(await db.user.findUnique({ where: { id: other.id } })).toBeNull();
    expect(await balanceOf(base.id)).toBe(-35);
    const accounts = await db.account.findMany({ where: { userId: base.id } });
    expect(accounts.map((a) => a.providerAccountId).sort()).toEqual(["google-ana", "google-ana2"]);
    expect(await db.order.count({ where: { userID: base.id } })).toBe(1);
    expect(await db.financialOperation.count({ where: { userID: base.id } })).toBe(1);

    // a base mantém os próprios dados
    const after = await db.user.findUniqueOrThrow({ where: { id: base.id } });
    expect(after).toMatchObject({ name: "Ana", email: "ana@test.com", member: true });

    // datas das compras e operações não mudam
    const orderAfter = await db.order.findFirstOrThrow();
    const opAfter = await db.financialOperation.findFirstOrThrow();
    expect(orderAfter.timeStamp.getTime()).toBe(orderBefore.timeStamp.getTime());
    expect(opAfter.timeStamp.getTime()).toBe(opBefore.timeStamp.getTime());
  });

  it("quem lançou operações com a outra conta passa a ser a conta base", async () => {
    const master = await createUser({ role: "MASTER" });
    const otherMaster = await createUser({ role: "MASTER" });
    const client = await createUser();
    loginAs(otherMaster.id);
    await createFinancialOp({ userId: client.id, type: "REFUND", value: 5, observation: "", transactionBy: "" });
    loginAs(master.id);
    expect((await mergeUsers(master.id, otherMaster.id)).ok).toBe(true);
    const op = await db.financialOperation.findFirstOrThrow();
    expect(op.transactionBy).toBe(master.id);
  });

  it("não junta a conta logada nem uma conta com ela mesma", async () => {
    const master = await createUser({ role: "MASTER" });
    const other = await createUser();
    loginAs(master.id);
    expect((await mergeUsers(other.id, master.id)).ok).toBe(false);
    expect((await mergeUsers(other.id, other.id)).ok).toBe(false);
    expect(await db.user.count()).toBe(2);
  });

  it("conta que não existe não muda nada", async () => {
    const master = await createUser({ role: "MASTER" });
    const base = await createUser({ balance: 10 });
    loginAs(master.id);
    expect((await mergeUsers(base.id, "nao-existe")).ok).toBe(false);
    expect(await balanceOf(base.id)).toBe(10);
  });
});
