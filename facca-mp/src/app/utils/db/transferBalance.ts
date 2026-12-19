"use server";
import { db } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { roundMoney, todayInBrazil } from "@/lib/faccaFees";
import { allFaccaBalances } from "./facca/balances";

type Result = { ok: true } | { ok: false; error: string };

// Erro com mensagem para mostrar à pessoa (os outros viram uma genérica)
class UserError extends Error {}

/**
 * A pessoa passa saldo que está sobrando de um lado para o outro (MP e
 * FACCA). Sem aprovação, limitado ao que sobra no saldo de onde sai.
 */
export const transferBalance = async (
  from: "MP" | "FACCA",
  value: number,
): Promise<Result> => {
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: "Faça login." };
  const amount = roundMoney(Number(value));
  if (!Number.isFinite(amount) || amount <= 0) {
    return { ok: false, error: "Informe um valor maior que zero." };
  }
  if (from != "MP" && from != "FACCA") return { ok: false, error: "Origem inválida." };
  const member = await db.faccaMember.findUnique({ where: { userId: user.id } });
  if (!member) {
    return { ok: false, error: "Sua conta não está ligada a um membro da FACCA." };
  }
  const t = todayInBrazil();
  const date = new Date(Date.UTC(t.year, t.month - 1, t.day));

  try {
    await db.$transaction(async (tx) => {
      if (from == "MP") {
        // Desconta do MP só se o saldo continuar >= 0 (checado no banco)
        const { count } = await tx.user.updateMany({
          where: { id: user.id, balance: { gte: amount } },
          data: { balance: { decrement: amount } },
        });
        if (!count) throw new UserError("Seu saldo do MP não tem esse valor sobrando.");
        await tx.financialOperation.create({
          data: {
            type: "PAYMENT",
            value: amount,
            observation: "Transferência para a FACCA",
            userID: user.id,
            transactionBy: user.id,
          },
        });
        await tx.faccaExtra.create({
          data: {
            memberId: member.id,
            type: "CREDIT",
            value: amount,
            description: "Transferência do MP",
            date,
            createdById: user.id,
          },
        });
      } else {
        const balance =
          (await allFaccaBalances()).find((m) => m.id == member.id)?.balance ?? 0;
        if (balance < amount) {
          throw new UserError("Seu saldo da FACCA não tem esse valor sobrando.");
        }
        await tx.faccaExtra.create({
          data: {
            memberId: member.id,
            type: "DEBIT",
            value: amount,
            description: "Transferência para o MP",
            date,
            createdById: user.id,
          },
        });
        await tx.financialOperation.create({
          data: {
            type: "REFUND",
            value: amount,
            observation: "Transferência da FACCA",
            userID: user.id,
            transactionBy: user.id,
          },
        });
        await tx.user.update({
          where: { id: user.id },
          data: { balance: { increment: amount } },
        });
      }
    });
    return { ok: true };
  } catch (e) {
    return {
      ok: false,
      error: e instanceof UserError ? e.message : "Não foi possível transferir.",
    };
  }
};

/** Saldo do MP e da FACCA de quem está logado (FACCA null = não é membro). */
export const getMyBalances = async (): Promise<
  { mp: number; facca: number | null } | null
> => {
  const user = await getCurrentUser();
  if (!user) return null;
  const [dbUser, balances] = await Promise.all([
    db.user.findUniqueOrThrow({ where: { id: user.id }, select: { balance: true } }),
    allFaccaBalances(),
  ]);
  return {
    mp: Number(dbUser.balance),
    facca: balances.find((m) => m.userId == user.id)?.balance ?? null,
  };
};
