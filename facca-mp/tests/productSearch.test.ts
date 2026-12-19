import { describe, expect, it } from "vitest";
import { db } from "@/lib/prisma";
import { createCategory, createProduct, createUser } from "./factories";
import productsFiltered from "@/app/utils/db/filterProducts";
import { normalizeSearch, searchTokens } from "@/lib/searchTerms";

const buy = async (userId: string, productId: string, quantity: number, daysAgo = 0) => {
  const order = await db.order.create({
    data: { userID: userId, discount: 0, productsSum: 1, finalPrice: 1, profit: 0 },
  });
  await db.productOrder.create({
    data: { orderID: order.id, productID: productId, price: 1, buyPrice: 1, quantity },
  });
  if (daysAgo) {
    const when = new Date(Date.now() - daysAgo * 86_400_000);
    await db.$executeRaw`UPDATE "Order" SET "timeStamp" = ${when} WHERE id = ${order.id}`;
  }
};

const names = (r: { products: { name: string }[] }) => r.products.map((p) => p.name);

describe("busca de produtos", () => {
  it("prepara o texto: sem acento, pontuação ou espaços extras", () => {
    expect(normalizeSearch("  Pão-de-Queijo  ÇÃO! ")).toBe("pao de queijo cao");
    expect(searchTokens("coca coca  zero")).toEqual(["coca", "zero"]);
  });

  it("acha por pedaços do nome, em qualquer ordem, sem acento", async () => {
    const c = await createCategory();
    await createProduct({ name: "Coca-Cola Zero 350ml", categoryID: c.id });
    await createProduct({ name: "Coca-Cola 600ml", categoryID: c.id });
    await createProduct({ name: "Pão de Queijo", categoryID: c.id });
    await createProduct({ name: "Água com gás", categoryID: c.id });

    expect(names(await productsFiltered("all", 1, 30, "zero coca"))).toEqual(["Coca-Cola Zero 350ml"]);
    expect(names(await productsFiltered("all", 1, 30, "PAO QUEIJ"))).toEqual(["Pão de Queijo"]);
    expect(names(await productsFiltered("all", 1, 30, "agua gas"))).toEqual(["Água com gás"]);
    expect(names(await productsFiltered("all", 1, 30, "coca-cola"))).toHaveLength(2);
    expect(names(await productsFiltered("all", 1, 30, "100%"))).toEqual([]);
  });

  it("acha pelo código de barras e põe primeiro quem começa com o texto", async () => {
    const c = await createCategory();
    await createProduct({ name: "Bolo de chocolate", categoryID: c.id });
    await createProduct({ name: "Chocolate Bis", categoryID: c.id });
    const p = await createProduct({ name: "Paçoca", categoryID: c.id });
    await db.product.update({ where: { id: p.id }, data: { barcode: "7891234567890" } });

    expect(names(await productsFiltered("all", 1, 30, "7891234567890"))).toEqual(["Paçoca"]);
    expect(names(await productsFiltered("all", 1, 30, "choco"))).toEqual(["Chocolate Bis", "Bolo de chocolate"]);
  });
});

describe("ordem pelo consumo", () => {
  it("primeiro o que a pessoa mais compra, depois os mais vendidos, depois o nome", async () => {
    const c = await createCategory();
    const agua = await createProduct({ name: "Água", categoryID: c.id });
    const bala = await createProduct({ name: "Bala", categoryID: c.id });
    const cafe = await createProduct({ name: "Café", categoryID: c.id });
    await createProduct({ name: "Doce", categoryID: c.id });
    const ana = await createUser({ name: "Ana" });
    const bia = await createUser({ name: "Bia" });

    await buy(ana.id, cafe.id, 5);
    await buy(ana.id, bala.id, 2);
    await buy(bia.id, agua.id, 10);
    await buy(ana.id, agua.id, 50, 400); // compra antiga não conta

    expect(names(await productsFiltered("all", 1, 30, "", ana.id))).toEqual(["Café", "Bala", "Água", "Doce"]);
    // Quem nunca comprou vê os mais vendidos de todos
    const caio = await createUser({ name: "Caio" });
    expect(names(await productsFiltered("all", 1, 30, "", caio.id))).toEqual(["Água", "Café", "Bala", "Doce"]);
    expect(names(await productsFiltered("all", 1, 30))).toEqual(["Água", "Café", "Bala", "Doce"]);

    // A paginação segue a mesma ordem
    const p1 = await productsFiltered("all", 1, 2, "", ana.id);
    const p2 = await productsFiltered("all", 2, 2, "", ana.id);
    expect([...names(p1), ...names(p2)]).toEqual(["Café", "Bala", "Água", "Doce"]);
  });
});
