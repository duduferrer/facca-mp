import { describe, expect, it } from "vitest";
import { db } from "@/lib/prisma";
import { loginAs } from "./session";
import { balanceOf, createProduct, createUser } from "./factories";
import { addOrderToDB } from "@/app/utils/db/createTransaction";
import { getOrders } from "@/app/utils/db/getTransaction";
import getUserStatement from "@/app/utils/db/getUserStatement";
import createFinancialOp from "@/app/utils/db/createFinancialOp";
import deleteOrder from "@/app/utils/db/deleteOrder";
import { CartProduct } from "@/app/providers/cartProvider";
import { Product } from "@prisma/client";

const cartItem = (product: Product, quantity: number, overrides = {}) =>
  ({ ...product, quantity, ...overrides }) as CartProduct;

describe("compra (addOrderToDB)", () => {
  it("sem login não compra", async () => {
    const user = await createUser();
    const product = await createProduct();
    expect(await addOrderToDB([cartItem(product, 1)], user.id)).toBe(false);
    expect(await db.order.count()).toBe(0);
  });

  it("não compra na conta de outra pessoa", async () => {
    const me = await createUser();
    const other = await createUser();
    const product = await createProduct();
    loginAs(me.id);
    expect(await addOrderToDB([cartItem(product, 1)], other.id)).toBe(false);
    expect(await balanceOf(other.id)).toBe(0);
  });

  it("não membro paga o preço cheio e o estoque baixa", async () => {
    const user = await createUser({ member: false });
    const product = await createProduct({ sellPrice: 10, buyPrice: 6, stock: 5 });
    loginAs(user.id);
    expect(await addOrderToDB([cartItem(product, 2)], user.id)).toBe(true);
    expect(await balanceOf(user.id)).toBe(-20);
    const order = await db.order.findFirstOrThrow({ include: { productOrder: true } });
    expect(Number(order.finalPrice)).toBe(20);
    expect(Number(order.profit)).toBe(8);
    const after = await db.product.findUniqueOrThrow({ where: { id: product.id } });
    expect(after.stock).toBe(3);
  });

  it("membro ganha o desconto, calculado no servidor", async () => {
    const user = await createUser({ member: true });
    const product = await createProduct({ sellPrice: 10 });
    loginAs(user.id);
    expect(await addOrderToDB([cartItem(product, 2)], user.id)).toBe(true);
    // desconto de 10% (NEXT_PUBLIC_DISCOUNT_PERCENTAGE dos testes)
    expect(await balanceOf(user.id)).toBeCloseTo(-18);
  });

  it("usa o preço e o custo do banco, não os do carrinho", async () => {
    const user = await createUser();
    const product = await createProduct({ sellPrice: 10, buyPrice: 6 });
    loginAs(user.id);
    const fake = cartItem(product, 1, { sellPrice: 0.01, buyPrice: 0 });
    expect(await addOrderToDB([fake], user.id)).toBe(true);
    expect(await balanceOf(user.id)).toBe(-10);
    const line = await db.productOrder.findFirstOrThrow();
    expect(Number(line.buyPrice)).toBe(6);
  });

  it("ignora itens zerados e recusa quantidade negativa ou quebrada", async () => {
    const user = await createUser();
    const a = await createProduct({ sellPrice: 10 });
    const b = await createProduct({ sellPrice: 5 });
    loginAs(user.id);
    expect(await addOrderToDB([cartItem(a, 1), cartItem(b, 0)], user.id)).toBe(true);
    expect(await balanceOf(user.id)).toBe(-10);
    expect(await addOrderToDB([cartItem(a, -3)], user.id)).toBe(false);
    expect(await addOrderToDB([cartItem(a, 1.5)], user.id)).toBe(false);
    expect(await addOrderToDB([], user.id)).toBe(false);
    expect(await balanceOf(user.id)).toBe(-10);
  });
});

describe("ver compras e extrato", () => {
  it("cada um vê só as próprias compras; gerente vê de qualquer um", async () => {
    const me = await createUser();
    const other = await createUser();
    const master = await createUser({ role: "MASTER" });
    const product = await createProduct();
    loginAs(other.id);
    await addOrderToDB([cartItem(product, 1)], other.id);

    const range = { from: new Date(Date.now() - 86400000), to: new Date(Date.now() + 86400000) };
    loginAs(me.id);
    expect(await getOrders(range, me.id)).toEqual([]);
    expect(await getOrders(range, other.id)).toBeUndefined();
    expect(await getOrders(range, undefined)).toBeUndefined();

    loginAs(other.id);
    expect(await getOrders(range, other.id)).toHaveLength(1);

    loginAs(master.id);
    expect(await getOrders(range, other.id)).toHaveLength(1);
  });

  it("extrato: só o próprio usuário ou gerente", async () => {
    const me = await createUser();
    const other = await createUser();
    const master = await createUser({ role: "MASTER" });
    loginAs(master.id);
    await createFinancialOp({
      userId: other.id,
      type: "REFUND",
      value: 30,
      observation: "pix",
      transactionBy: "ignorado",
    });
    loginAs(me.id);
    expect(await getUserStatement(other.id)).toEqual([]);
    loginAs(other.id);
    expect(await getUserStatement(other.id)).toHaveLength(1);
    loginAs(master.id);
    expect(await getUserStatement(other.id)).toHaveLength(1);
    // Os mais recentes aparecem primeiro
    await createFinancialOp({
      userId: other.id,
      type: "PAYMENT",
      value: 10,
      observation: "depois",
      transactionBy: "ignorado",
    });
    expect((await getUserStatement(other.id)).map((op) => op.observation)).toEqual([
      "depois",
      "pix",
    ]);
  });
});

describe("saldo pelo gerente", () => {
  it("crédito soma, pagamento desconta e quem lançou é o gerente logado", async () => {
    const user = await createUser();
    const master = await createUser({ role: "MASTER" });
    loginAs(master.id);
    expect(
      await createFinancialOp({ userId: user.id, type: "REFUND", value: 50, observation: "", transactionBy: "outro" }),
    ).toBe(true);
    expect(
      await createFinancialOp({ userId: user.id, type: "PAYMENT", value: 20, observation: "", transactionBy: "outro" }),
    ).toBe(true);
    expect(await balanceOf(user.id)).toBe(30);
    const ops = await db.financialOperation.findMany();
    expect(ops.every((op) => op.transactionBy == master.id)).toBe(true);
  });

  it("apagar compra devolve o valor e o estoque", async () => {
    const user = await createUser();
    const master = await createUser({ role: "MASTER" });
    const product = await createProduct({ sellPrice: 10, stock: 5 });
    loginAs(user.id);
    await addOrderToDB([cartItem(product, 2)], user.id);
    const order = await db.order.findFirstOrThrow();
    loginAs(master.id);
    expect(await deleteOrder(order.id, user.id, [{ id: product.id, name: product.name, quantity: 2, price: 10 }])).toBe(true);
    expect(await balanceOf(user.id)).toBe(0);
    // a devolução do estoque roda sem esperar; dá um tempo para terminar
    await new Promise((resolve) => setTimeout(resolve, 200));
    expect((await db.product.findUniqueOrThrow({ where: { id: product.id } })).stock).toBe(5);
  });
});
