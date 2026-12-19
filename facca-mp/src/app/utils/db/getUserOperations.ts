"use server";
import { db } from "@/lib/prisma";
import { getManager } from "@/lib/auth";

export interface UserOperation {
  id: string;
  date: Date;
  type: "REFUND" | "PAYMENT";
  value: number;
  observation: string | null;
  transactionBy: string;
}

export interface UserOperations {
  balance: number;
  operations: UserOperation[];
  hasMore: boolean;
}

/**
 * Últimos lançamentos do extrato de um usuário (créditos e débitos de
 * saldo), do mais novo para o mais antigo. Só gerentes.
 * transactionBy vem com o nome de quem lançou, quando for uma conta do site.
 */
const getUserOperations = async (
  userId: string,
  limit: number = 50,
): Promise<UserOperations | undefined> => {
  const manager = await getManager();
  if (!manager) return undefined;
  const take = Math.min(Math.max(1, Math.floor(limit)), 500);

  const user = await db.user.findUnique({
    where: { id: userId },
    select: { balance: true },
  });
  if (!user) return undefined;

  const ops = await db.financialOperation.findMany({
    where: { userID: userId },
    orderBy: { timeStamp: "desc" },
    take: take + 1,
  });
  const page = ops.slice(0, take);

  // Troca o id de quem lançou pelo nome, quando for uma conta do site
  const ids = Array.from(new Set(page.map((op) => op.transactionBy)));
  const launchers = await db.user.findMany({
    where: { id: { in: ids } },
    select: { id: true, name: true, email: true },
  });
  const names = new Map(
    launchers.map((u) => [u.id, u.name ?? u.email ?? u.id]),
  );

  return {
    balance: Number(user.balance),
    hasMore: ops.length > take,
    operations: page.map((op) => ({
      id: op.id,
      date: op.timeStamp,
      type: op.type,
      value: Number(op.value),
      observation: op.observation,
      transactionBy: names.get(op.transactionBy) ?? op.transactionBy,
    })),
  };
};

export default getUserOperations;
