import { describe, expect, it } from "vitest";
import { db } from "@/lib/prisma";
import { loginAs } from "./session";
import { createCategory, createProduct, createUser } from "./factories";
import {
  applyShoppingList,
  getFaccaExpenses,
  previewShoppingList,
} from "@/app/utils/db/facca/shopping";

describe("FACCA: lista de compras", () => {
  it("só gerentes leem e lançam a lista", async () => {
    const user = await createUser();
    loginAs(user.id);
    expect(await previewShoppingList([{ name: "Café", quantity: 1, total: 10 }])).toBeUndefined();
    expect(
      await applyShoppingList([{ name: "Café", quantity: 1, total: 10, isMP: false }]),
    ).toMatchObject({ ok: false });
    expect(await getFaccaExpenses()).toBeUndefined();
    expect(await db.fACCAOperation.count()).toBe(0);
  });

  it("sugere o produto do site parecido com cada item", async () => {
    const manager = await createUser({ role: "MASTER" });
    loginAs(manager.id);
    const ouro = await createProduct({ name: "Ouro Branco" });
    const preview = await previewShoppingList([
      { name: "Bombom Ouro Branco Lacta Pacote De 1 Kg", quantity: 1, total: 69.99 },
      { name: "Papel Toalha", quantity: 1, total: 26.39 },
    ]);
    expect(preview?.suggestions).toEqual([ouro.id, null]);
    expect(preview?.categories.length).toBeGreaterThan(0);
  });

  it("lança gastos da FACCA e do MP, soma estoque e cadastra produto novo", async () => {
    const manager = await createUser({ role: "MASTER" });
    loginAs(manager.id);
    const ouro = await createProduct({ name: "Ouro Branco", stock: 5, buyPrice: 1 });
    const category = await createCategory();
    const result = await applyShoppingList([
      { name: "Papel Toalha", quantity: 1, total: 26.39, isMP: false },
      {
        name: "Bombom Ouro Branco 1 Kg",
        quantity: 1,
        total: 69.99,
        isMP: true,
        productId: ouro.id,
        stockQuantity: 50,
        updateCost: true,
      },
      {
        name: "Amendoim Pacote 60 Un",
        quantity: 1,
        total: 56.99,
        isMP: true,
        newProduct: { name: "Amendoim Grelhaditos", categoryId: category.id, sellPrice: 2 },
        stockQuantity: 60,
      },
    ]);
    expect(result).toEqual({ ok: true, expenses: 3, products: 1, created: 1, discount: 0 });

    const ops = await db.fACCAOperation.findMany({ orderBy: { value: "asc" } });
    expect(ops.map((o) => [Number(o.value), o.isMP, o.type])).toEqual([
      [26.39, false, "OUTCOME"],
      [56.99, true, "OUTCOME"],
      [69.99, true, "OUTCOME"],
    ]);
    expect(ops[0].transactionBy).toBe(manager.id);

    const updated = await db.product.findUniqueOrThrow({ where: { id: ouro.id } });
    expect(updated.stock).toBe(55);
    expect(Number(updated.buyPrice)).toBe(1.4); // 69,99 / 50

    const amendoim = await db.product.findFirstOrThrow({
      where: { name: "Amendoim Grelhaditos" },
    });
    expect(amendoim).toMatchObject({ stock: 60, slug: "amendoim-grelhaditos" });
    expect(Number(amendoim.buyPrice)).toBe(0.95);
    expect(Number(amendoim.sellPrice)).toBe(2);

    expect((await getFaccaExpenses())?.length).toBe(3);
  });

  it("não muda o custo se não pedir", async () => {
    const manager = await createUser({ role: "MASTER" });
    loginAs(manager.id);
    const cafe = await createProduct({ name: "Café", stock: 1, buyPrice: 3 });
    await applyShoppingList([
      { name: "Café", quantity: 1, total: 100, isMP: true, productId: cafe.id, stockQuantity: 10 },
    ]);
    const updated = await db.product.findUniqueOrThrow({ where: { id: cafe.id } });
    expect(updated.stock).toBe(11);
    expect(Number(updated.buyPrice)).toBe(3);
  });

  it("se um item tem erro, nada é gravado", async () => {
    const manager = await createUser({ role: "MASTER" });
    loginAs(manager.id);
    expect(
      await applyShoppingList([
        { name: "Papel", quantity: 1, total: 10, isMP: false },
        { name: "Café", quantity: 1, total: 10, isMP: true, productId: "nao-existe", stockQuantity: 1 },
      ]),
    ).toMatchObject({ ok: false });
    expect(
      await applyShoppingList([
        { name: "Café", quantity: 1, total: 10, isMP: true, stockQuantity: 0 },
      ]),
    ).toMatchObject({ ok: false });
    expect(
      await applyShoppingList([
        {
          name: "Novo",
          quantity: 1,
          total: 10,
          isMP: true,
          stockQuantity: 1,
          newProduct: { name: "Novo", categoryId: "", sellPrice: 2 },
        },
      ]),
    ).toMatchObject({ ok: false });
    expect(await db.fACCAOperation.count()).toBe(0);
  });
});

describe("FACCA: foto do produto novo", () => {
  it("salva a foto escolhida e recusa endereço que não é https", async () => {
    const manager = await createUser({ role: "MASTER" });
    loginAs(manager.id);
    const category = await createCategory();
    const line = (imageURL: string) => ({
      name: "Bala",
      quantity: 1,
      total: 10,
      isMP: true,
      stockQuantity: 10,
      newProduct: { name: "Bala", categoryId: category.id, sellPrice: 2, imageURL },
    });
    expect(await applyShoppingList([line("javascript:alert(1)")])).toMatchObject({ ok: false });
    expect(await applyShoppingList([line("https://exemplo.com/bala.jpg")])).toMatchObject({
      ok: true,
    });
    const product = await db.product.findFirstOrThrow({ where: { name: "Bala" } });
    expect(product.imageURL).toBe("https://exemplo.com/bala.jpg");
  });

  it("atualiza o preço de venda quando pedido", async () => {
    const manager = await createUser({ role: "MASTER" });
    loginAs(manager.id);
    const bis = await createProduct({ name: "Bis", stock: 0, buyPrice: 0.5 });
    const line = (extra: object) => ({
      name: "Chocolate Bis Caixa c/ 20 unidades",
      quantity: 1,
      total: 20,
      isMP: true,
      productId: bis.id,
      stockQuantity: 20,
      updateCost: true,
      ...extra,
    });
    expect(await applyShoppingList([line({ newSellPrice: 0 })])).toMatchObject({ ok: false });
    expect(await applyShoppingList([line({ newSellPrice: 2.5 })])).toMatchObject({ ok: true });
    let updated = await db.product.findUniqueOrThrow({ where: { id: bis.id } });
    expect([updated.stock, Number(updated.buyPrice), Number(updated.sellPrice)]).toEqual([
      20, 1, 2.5,
    ]);
    // sem newSellPrice, o preço fica como está
    await applyShoppingList([line({})]);
    updated = await db.product.findUniqueOrThrow({ where: { id: bis.id } });
    expect(Number(updated.sellPrice)).toBe(2.5);
  });
});
