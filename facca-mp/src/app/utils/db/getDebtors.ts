"use server";
import { db } from "@/lib/prisma";
import { getManager } from "@/lib/auth";

export interface Debtor {
  id: string;
  name: string;
  email: string | null;
  member: boolean;
  debt: number; // valor que a pessoa deve, sempre positivo
}

/**
 * Lista quem está com saldo negativo no marketplace, do maior devedor
 * para o menor. Só gerentes.
 */
const getDebtors = async (): Promise<Debtor[] | undefined> => {
  const manager = await getManager();
  if (!manager) return undefined;
  try {
    const users = await db.user.findMany({
      where: { balance: { lt: 0 } },
      orderBy: { balance: "asc" },
      select: { id: true, name: true, email: true, member: true, balance: true },
    });
    return users.map((user) => ({
      id: user.id,
      name: user.name ?? user.email ?? "Sem nome",
      email: user.email,
      member: user.member,
      debt: -Number(user.balance),
    }));
  } catch (e) {
    console.error("Erro ao buscar devedores " + e);
    return undefined;
  }
};

export default getDebtors;
