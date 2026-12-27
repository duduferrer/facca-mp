import { db } from "@/lib/prisma";
import { Role } from "@prisma/client";

/** Apaga todos os dados do banco de teste. */
export const resetDb = async () => {
  await db.$executeRawUnsafe(`
    TRUNCATE "ProductOrder", "Order", "ProductLosses", "Product", "Category",
      "FinancialOperation", "FACCAOperation", "Absence",
      "FaccaAbsence", "FaccaOpening", "FaccaPayment", "FaccaPayerName",
      "FaccaPause", "FaccaExtra", "FaccaLinkRequest", "RefundRequest", "PayIntent", "AuditLog", "Notice", "PushSubscription", "MacDevice", "MacRouter", "AppSetting",
      "FaccaMember", "FaccaMonthlyFee",
      accounts, sessions, verificationtokens, users
    RESTART IDENTITY CASCADE
  `);
};

let counter = 0;

export const createUser = async (data: {
  name?: string;
  email?: string;
  role?: Role;
  member?: boolean;
  balance?: number;
} = {}) => {
  counter++;
  return db.user.create({
    data: {
      name: data.name ?? `Usuário ${counter}`,
      email: data.email ?? `user${counter}@test.com`,
      role: data.role ?? "USER",
      member: data.member ?? false,
      balance: data.balance ?? 0,
    },
  });
};

export const createCategory = async () => {
  counter++;
  return db.category.create({
    data: { name: "Doces", slug: `doces-${counter}` },
  });
};

export const createProduct = async (data: {
  name?: string;
  sellPrice?: number;
  buyPrice?: number;
  stock?: number;
  categoryID?: string;
  isVisible?: boolean;
} = {}) => {
  counter++;
  const categoryID = data.categoryID ?? (await createCategory()).id;
  return db.product.create({
    data: {
      name: data.name ?? `Produto ${counter}`,
      slug: `produto-${counter}`,
      sellPrice: data.sellPrice ?? 10,
      buyPrice: data.buyPrice ?? 6,
      stock: data.stock ?? 20,
      categoryID,
      isVisible: data.isVisible ?? true,
    },
  });
};

export const balanceOf = async (userId: string) =>
  Number((await db.user.findUniqueOrThrow({ where: { id: userId } })).balance);
