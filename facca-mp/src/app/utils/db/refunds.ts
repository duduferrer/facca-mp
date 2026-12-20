"use server";
import { audit, memberTarget, userTarget } from "@/lib/audit";
import { getBetaUser } from "@/lib/beta";
import { BRL } from "@/app/utils/convertAsCurrency";
import { firstNameOf, notifyManagers } from "@/lib/managerAlerts";
import { db } from "@/lib/prisma";
import { getManager } from "@/lib/auth";
import { roundMoney, todayInBrazil } from "@/lib/faccaFees";
import { cleanText } from "./facca/shared";

type Result = { ok: true } | { ok: false; error: string };

// Erro com mensagem para mostrar à pessoa (os outros viram uma genérica)
class UserError extends Error {}

const today = () => {
  const t = todayInBrazil();
  return new Date(Date.UTC(t.year, t.month - 1, t.day));
};

/**
 * A pessoa pede reembolso de algo que pagou do bolso, para o saldo do MP ou
 * da FACCA. Fica esperando o gerente aprovar.
 */
export const requestRefund = async (
  value: number,
  description: string,
  target: "MP" | "FACCA",
): Promise<Result> => {
  const user = await getBetaUser();
  if (!user) return { ok: false, error: "Faça login." };
  const amount = roundMoney(Number(value));
  if (!Number.isFinite(amount) || amount <= 0 || amount > 9999.99) {
    return { ok: false, error: "Informe um valor entre R$ 0,01 e R$ 9.999,99." };
  }
  const text = cleanText(description, 300);
  if (!text) return { ok: false, error: "Diga o que foi comprado." };
  if (target != "MP" && target != "FACCA") {
    return { ok: false, error: "Escolha o saldo do MP ou da FACCA." };
  }
  if (target == "FACCA") {
    const member = await db.faccaMember.findUnique({ where: { userId: user.id } });
    if (!member) {
      return {
        ok: false,
        error: "Sua conta não está ligada a um membro da FACCA. Escolha o saldo do MP.",
      };
    }
  }
  const refund = await db.refundRequest.create({
    data: { userId: user.id, value: amount, description: text, target },
  });
  await audit({
    action: `reembolso.pedir.${target.toLowerCase()}`,
    target: await userTarget(user.id),
    details: { pedido: refund.id, valor: amount, descricao: text },
  });
  await notifyManagers({
    kind: "refund",
    title: "Reembolso para aprovar",
    body: `${await firstNameOf(user.id)} pediu ${BRL.format(amount)} de reembolso (${target}).`,
    path: "/facca/manager/refunds",
  });
  return { ok: true };
};

export interface RefundItem {
  id: string;
  userName: string;
  value: number;
  description: string;
  target: "MP" | "FACCA";
  status: "PENDING" | "APPROVED" | "REJECTED";
  createdAt: string;
}

const toItem = (r: {
  id: string;
  value: unknown;
  description: string;
  target: "MP" | "FACCA";
  status: "PENDING" | "APPROVED" | "REJECTED";
  createdAt: Date;
  user: { name: string | null; email: string | null };
}): RefundItem => ({
  id: r.id,
  userName: r.user.name ?? r.user.email ?? "Sem nome",
  value: Number(r.value),
  description: r.description,
  target: r.target,
  status: r.status,
  createdAt: r.createdAt.toISOString().slice(0, 10),
});

/** Pedidos de reembolso da própria pessoa. */
export const getMyRefunds = async (): Promise<RefundItem[] | null> => {
  const user = await getBetaUser();
  if (!user) return null;
  const refunds = await db.refundRequest.findMany({
    where: { userId: user.id },
    include: { user: { select: { name: true, email: true } } },
    orderBy: { createdAt: "desc" },
    take: 50,
  });
  return refunds.map(toItem);
};

/** Pedidos de reembolso, os que esperam primeiro. Só gerentes. */
export const getRefunds = async (): Promise<RefundItem[] | undefined> => {
  const manager = await getManager();
  if (!manager) return undefined;
  const refunds = await db.refundRequest.findMany({
    include: { user: { select: { name: true, email: true } } },
    orderBy: [{ status: "asc" }, { createdAt: "desc" }],
    take: 200,
  });
  return refunds.map(toItem);
};

/**
 * Gerente aprova: o valor entra no saldo escolhido (MP: lançamento de
 * crédito no extrato; FACCA: crédito extra no membro).
 */
export const approveRefund = async (id: string): Promise<Result> => {
  const manager = await getManager();
  if (!manager) return { ok: false, error: "Sem permissão." };
  try {
    await db.$transaction(async (tx) => {
      // Marca como aprovado só se ainda estava esperando (evita creditar 2x)
      const { count } = await tx.refundRequest.updateMany({
        where: { id, status: "PENDING" },
        data: { status: "APPROVED", reviewedById: manager.id, reviewedAt: new Date() },
      });
      if (!count) throw new UserError("Pedido não encontrado ou já analisado.");
      const refund = await tx.refundRequest.findUniqueOrThrow({ where: { id } });
      const observation = `Reembolso: ${refund.description}`.slice(0, 300);
      if (refund.target == "MP") {
        await tx.financialOperation.create({
          data: {
            type: "REFUND",
            value: refund.value,
            observation,
            userID: refund.userId,
            transactionBy: manager.id,
          },
        });
        await tx.user.update({
          where: { id: refund.userId },
          data: { balance: { increment: refund.value } },
        });
      } else {
        const member = await tx.faccaMember.findUnique({ where: { userId: refund.userId } });
        if (!member) throw new UserError("A conta não está ligada a um membro da FACCA.");
        await tx.faccaExtra.create({
          data: {
            memberId: member.id,
            type: "CREDIT",
            value: refund.value,
            description: observation.slice(0, 200),
            date: today(),
            createdById: manager.id,
          },
        });
      }
    });
    const refund = await db.refundRequest.findUnique({ where: { id } });
    await audit({
      action: "reembolso.aprovar",
      target: await userTarget(refund?.userId),
      details: { pedido: id, valor: Number(refund?.value ?? 0), saldo: refund?.target },
    });
    return { ok: true };
  } catch (e) {
    const refund = await db.refundRequest
      .findUnique({ where: { id: String(id) } })
      .catch(() => null);
    await audit({
      action: "reembolso.aprovar",
      target: await userTarget(refund?.userId),
      error: e,
      details: { pedido: id },
    });
    return { ok: false, error: e instanceof UserError ? e.message : "Não foi possível aprovar." };
  }
};

/** Gerente recusa um pedido. */
export const rejectRefund = async (id: string): Promise<Result> => {
  const manager = await getManager();
  if (!manager) return { ok: false, error: "Sem permissão." };
  const { count } = await db.refundRequest.updateMany({
    where: { id, status: "PENDING" },
    data: { status: "REJECTED", reviewedById: manager.id, reviewedAt: new Date() },
  });
  if (!count) return { ok: false, error: "Pedido não encontrado ou já analisado." };
  const refund = await db.refundRequest.findUnique({ where: { id } });
  await audit({
    action: "reembolso.recusar",
    target: await userTarget(refund?.userId),
    details: { pedido: id, valor: Number(refund?.value ?? 0) },
  });
  return { ok: true };
};
