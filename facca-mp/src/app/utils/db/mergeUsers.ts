"use server";
import { audit, memberTarget, userTarget } from "@/lib/audit";
import { db } from "@/lib/prisma";
import { getManager } from "@/lib/auth";

export interface MergeUserInfo {
  id: string;
  name: string | null;
  email: string | null;
  image: string | null;
  role: string;
  member: boolean;
  balance: number;
  googleLogins: number;
  orders: number;
  operations: number;
}

const getInfo = async (id: string): Promise<MergeUserInfo | null> => {
  const user = await db.user.findUnique({
    where: { id },
    include: {
      _count: { select: { accounts: true, order: true, operations: true } },
    },
  });
  if (!user) return null;
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    image: user.image,
    role: user.role,
    member: user.member,
    balance: Number(user.balance),
    googleLogins: user._count.accounts,
    orders: user._count.order,
    operations: user._count.operations,
  };
};

/** Lista de contas para escolher, com email para diferenciar. Só gerentes. */
export const getMergeUsers = async () => {
  const manager = await getManager();
  if (!manager) return [];
  return db.user.findMany({
    select: { id: true, name: true, email: true },
    orderBy: { name: "asc" },
  });
};

/** Mostra o que cada conta tem antes de juntar. Só gerentes. */
export const getMergePreview = async (baseId: string, otherId: string) => {
  const manager = await getManager();
  if (!manager) return undefined;
  const [base, other] = await Promise.all([getInfo(baseId), getInfo(otherId)]);
  if (!base || !other) return undefined;
  return { base, other };
};

export type MergeResult =
  | { ok: true }
  | { ok: false; error: string };

/**
 * Junta a conta "other" na conta base:
 * - os logins Google da outra conta passam a entrar na conta base;
 * - compras, extrato e ausências vão para a conta base;
 * - o membro da FACCA ligado à outra conta passa para a base (se a base
 *   ainda não tiver um);
 * - o saldo da outra conta é somado ao da conta base;
 * - a conta base mantém nome, email, foto, tipo e se é membro;
 * - a outra conta é apagada.
 * Só gerentes.
 */
export const mergeUsers = async (
  baseId: string,
  otherId: string,
): Promise<MergeResult> => {
  const manager = await getManager();
  if (!manager) return { ok: false, error: "Sem permissão." };
  if (!baseId || !otherId || baseId == otherId) {
    return { ok: false, error: "Escolha duas contas diferentes." };
  }
  if (otherId == manager.id) {
    return {
      ok: false,
      error: "Você não pode juntar a conta que está usando em outra conta.",
    };
  }

  const otherBefore = await userTarget(otherId);
  try {
    await db.$transaction(async (tx) => {
      const other = await tx.user.findUnique({ where: { id: otherId } });
      const base = await tx.user.findUnique({ where: { id: baseId } });
      if (!other || !base) throw new Error("Conta não encontrada.");

      await tx.account.updateMany({
        where: { userId: otherId },
        data: { userId: baseId },
      });
      await tx.session.deleteMany({ where: { userId: otherId } });
      // SQL direto: com o Prisma, mudar a linha atualizaria o campo
      // timeStamp (@updatedAt), que é a data da compra/operação.
      await tx.$executeRaw`UPDATE "Order" SET "userID" = ${baseId} WHERE "userID" = ${otherId}`;
      await tx.$executeRaw`UPDATE "FinancialOperation" SET "userID" = ${baseId} WHERE "userID" = ${otherId}`;
      await tx.$executeRaw`UPDATE "Absence" SET "userID" = ${baseId} WHERE "userID" = ${otherId}`;
      // Quem registrou cada operação também passa a ser a conta base
      await tx.$executeRaw`UPDATE "FinancialOperation" SET "transactionBy" = ${baseId} WHERE "transactionBy" = ${otherId}`;
      await tx.$executeRaw`UPDATE "FACCAOperation" SET "transactionBy" = ${baseId} WHERE "transactionBy" = ${otherId}`;
      // Membro da FACCA: se só a outra conta estava ligada a um membro,
      // ele passa para a conta base. Se as duas estavam, fica o da base.
      const baseMember = await tx.faccaMember.findUnique({
        where: { userId: baseId },
      });
      if (!baseMember) {
        await tx.faccaMember.updateMany({
          where: { userId: otherId },
          data: { userId: baseId },
        });
      }
      // Afastamentos e aprovações registrados pela outra conta
      await tx.faccaAbsence.updateMany({
        where: { createdById: otherId },
        data: { createdById: baseId },
      });
      await tx.faccaAbsence.updateMany({
        where: { reviewedById: otherId },
        data: { reviewedById: baseId },
      });
      await tx.user.update({
        where: { id: baseId },
        data: { balance: { increment: other.balance } },
      });
      await tx.user.delete({ where: { id: otherId } });
    });
    await audit({
      action: "usuario.juntar",
      target: await userTarget(baseId),
      details: { contaApagada: otherBefore },
    });
    return { ok: true };
  } catch (e) {
    console.error("Nao foi possivel juntar as contas " + e);
    await audit({
      action: "usuario.juntar",
      target: await userTarget(baseId),
      error: e,
      details: { outraConta: otherBefore },
    });
    return { ok: false, error: "Não foi possível juntar as contas." };
  }
};
