import { describe, expect, it } from "vitest";
import { db } from "@/lib/prisma";
import { loginAs } from "./session";
import { createCategory, createProduct, createUser } from "./factories";
import createProductDB from "@/app/utils/db/createProduct";
import updateProductDB from "@/app/utils/db/updateProduct";
import setProductNotVisible from "@/app/utils/db/setProductNotVisible";
import updateUserDB from "@/app/utils/db/updateUser";
import productsFiltered from "@/app/utils/db/filterProducts";

describe("produtos pelo gerente", () => {
  it("cria, edita e esconde produto", async () => {
    const master = await createUser({ role: "MASTER" });
    const category = await createCategory();
    loginAs(master.id);
    expect(
      await createProductDB({
        name: " Paçoca ",
        buyPrice: 0.5,
        sellPrice: 1,
        barcode: null,
        imageURL: null,
        stock: 10,
        category: category.id,
      }),
    ).toBe(true);
    const product = await db.product.findFirstOrThrow();
    expect(product.name).toBe("Paçoca");

    expect(
      await updateProductDB({
        productId: product.id,
        name: "Paçoca",
        buyPrice: 0.6,
        sellPrice: 1.5,
        barcode: null,
        stockLoss: 2,
        imageURL: null,
        stock: 8,
      }),
    ).toBe(true);
    const updated = await db.product.findUniqueOrThrow({ where: { id: product.id } });
    expect(Number(updated.sellPrice)).toBe(1.5);
    expect(await db.productLosses.count()).toBe(1);

    expect(await setProductNotVisible(product.id)).toBe(true);
    expect((await db.product.findUniqueOrThrow({ where: { id: product.id } })).isVisible).toBe(false);
  });

  it("gerente muda tipo e membro de um usuário", async () => {
    const master = await createUser({ role: "MASTER" });
    const user = await createUser();
    loginAs(master.id);
    expect(
      await updateUserDB({ id: user.id, name: "Novo Nome", role: "ADMIN", member: true, urlPhoto: "" }),
    ).toBe(true);
    expect(await db.user.findUniqueOrThrow({ where: { id: user.id } })).toMatchObject({
      name: "Novo Nome",
      role: "ADMIN",
      member: true,
    });
  });
});

describe("lista de produtos da loja (productsFiltered)", () => {
  it("mostra só os visíveis e busca sem ligar para acento e maiúscula", async () => {
    const category = await createCategory();
    await createProduct({ name: "Açaí", categoryID: category.id });
    await createProduct({ name: "Batata Ruffles", categoryID: category.id });
    await createProduct({ name: "Escondido", categoryID: category.id, isVisible: false });

    const all = await productsFiltered("all", 1, 30);
    expect(all.products.map((p) => p.name)).toEqual(["Açaí", "Batata Ruffles"]);

    const search = await productsFiltered("all", 1, 30, "ACAI");
    expect(search.products.map((p) => p.name)).toEqual(["Açaí"]);
  });

  it("pagina os resultados", async () => {
    const category = await createCategory();
    for (let i = 0; i < 5; i++) {
      await createProduct({ name: `Produto ${i}`, categoryID: category.id });
    }
    const page1 = await productsFiltered("all", 1, 2);
    const page3 = await productsFiltered("all", 3, 2);
    expect(page1).toMatchObject({ total: 5, hasMore: true });
    expect(page1.products).toHaveLength(2);
    expect(page3).toMatchObject({ hasMore: false });
    expect(page3.products).toHaveLength(1);
  });
});
