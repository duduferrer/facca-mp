import { describe, expect, it } from "vitest";
import { db } from "@/lib/prisma";
import { loginAs } from "./session";
import { createProduct, createUser } from "./factories";
import updateUserDB from "@/app/utils/db/updateUser";
import createProductDB from "@/app/utils/db/createProduct";
import updateProductDB from "@/app/utils/db/updateProduct";
import setProductNotVisible from "@/app/utils/db/setProductNotVisible";
import createFinancialOp from "@/app/utils/db/createFinancialOp";
import getUsers from "@/app/utils/db/getUsers";
import deleteOrder from "@/app/utils/db/deleteOrder";
import getDebtors from "@/app/utils/db/getDebtors";
import {
  getStatementUsers,
  importStatementPayments,
} from "@/app/utils/db/statementImport";
import { mergeUsers, getMergeUsers } from "@/app/utils/db/mergeUsers";

// Roda a mesma checagem para: sem login, USER e ADMIN
const asNonManagers = async (check: () => Promise<void>) => {
  for (const role of [null, "USER", "ADMIN"] as const) {
    if (role) {
      const user = await createUser({ role });
      loginAs(user.id);
    } else {
      loginAs(null);
    }
    await check();
  }
};

describe("funções de gerente recusam quem não é MASTER", () => {
  it("mudar usuário (ex.: virar MASTER)", async () => {
    const target = await createUser({ role: "USER" });
    await asNonManagers(async () => {
      const ok = await updateUserDB({
        id: target.id,
        name: "Hacker",
        role: "MASTER",
        member: true,
        urlPhoto: "",
      });
      expect(ok).toBe(false);
    });
    const after = await db.user.findUniqueOrThrow({ where: { id: target.id } });
    expect(after.role).toBe("USER");
    expect(after.name).not.toBe("Hacker");
  });

  it("criar, editar e esconder produto", async () => {
    const product = await createProduct({ sellPrice: 10 });
    await asNonManagers(async () => {
      expect(
        await createProductDB({
          name: "Novo",
          buyPrice: 1,
          sellPrice: 2,
          barcode: null,
          imageURL: null,
          stock: 1,
          category: product.categoryID,
        }),
      ).toBe(false);
      expect(
        await updateProductDB({
          productId: product.id,
          name: "Grátis",
          buyPrice: 0,
          sellPrice: 0,
          barcode: null,
          stockLoss: 0,
          imageURL: null,
          stock: 999,
        }),
      ).toBe(false);
      expect(await setProductNotVisible(product.id)).toBe(false);
    });
    const after = await db.product.findUniqueOrThrow({ where: { id: product.id } });
    expect(Number(after.sellPrice)).toBe(10);
    expect(after.isVisible).toBe(true);
    expect(await db.product.count()).toBe(1);
  });

  it("mexer em saldo", async () => {
    const target = await createUser({ balance: 0 });
    await asNonManagers(async () => {
      expect(
        await createFinancialOp({
          userId: target.id,
          type: "REFUND",
          value: 100,
          observation: "",
          transactionBy: target.id,
        }),
      ).toBe(false);
    });
    expect(Number((await db.user.findUniqueOrThrow({ where: { id: target.id } })).balance)).toBe(0);
  });

  it("listas de usuários e de quem deve", async () => {
    await createUser({ balance: -10 });
    await asNonManagers(async () => {
      expect(await getUsers()).toBeUndefined();
      expect(await getDebtors()).toBeUndefined();
      expect(await getStatementUsers()).toEqual([]);
      expect(await getMergeUsers()).toEqual([]);
    });
  });

  it("apagar compra, lançar extrato e juntar contas", async () => {
    const a = await createUser();
    const b = await createUser();
    await asNonManagers(async () => {
      expect(await deleteOrder("qualquer", a.id, [])).toBe(false);
      expect(
        await importStatementPayments([{ key: "k", userId: a.id, value: 50 }]),
      ).toBeUndefined();
      expect((await mergeUsers(a.id, b.id)).ok).toBe(false);
    });
    expect(await db.user.count()).toBeGreaterThanOrEqual(2);
    expect(await db.financialOperation.count()).toBe(0);
  });
});
