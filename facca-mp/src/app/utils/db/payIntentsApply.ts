// Aplicação do "pagar para alguém" dentro da importação do extrato.
// Arquivo só do servidor (não é uma server action: recebe a transação).
import { Prisma } from "@prisma/client";
import { todayInBrazil } from "@/lib/faccaFees";

const today = () => {
  const t = todayInBrazil();
  return new Date(Date.UTC(t.year, t.month - 1, t.day));
};

/**
 * Dentro da importação: passa a parte da outra pessoa de quem pagou para
 * ela e marca o pedido como usado. Só se ainda não foi usado e se quem
 * pagou é mesmo quem pediu. Devolve false se não aplicou.
 */
export const applyPayIntent = async (
  tx: Prisma.TransactionClient,
  intentId: string,
  payer: { userId?: string; memberId?: string },
  managerId: string,
): Promise<boolean> => {
  const intent = await tx.payIntent.findUnique({
    where: { id: intentId },
    include: { payer: { select: { name: true, email: true, faccaMember: true } } },
  });
  if (!intent || intent.usedAt) return false;
  const payerName = intent.payer.name ?? intent.payer.email ?? "alguém";
  if (intent.kind == "MP") {
    if (!intent.targetUserId || payer.userId != intent.payerUserId) return false;
    const target = await tx.user.findUnique({ where: { id: intent.targetUserId } });
    if (!target) return false;
    await tx.financialOperation.create({
      data: {
        type: "PAYMENT",
        value: intent.value,
        observation: `Pago para ${target.name ?? target.email ?? "outra pessoa"}`,
        userID: intent.payerUserId,
        transactionBy: managerId,
      },
    });
    await tx.user.update({
      where: { id: intent.payerUserId },
      data: { balance: { decrement: intent.value } },
    });
    await tx.financialOperation.create({
      data: {
        type: "REFUND",
        value: intent.value,
        observation: `Pago por ${payerName}`,
        userID: target.id,
        transactionBy: managerId,
      },
    });
    await tx.user.update({
      where: { id: target.id },
      data: { balance: { increment: intent.value } },
    });
  } else {
    const payerMember = intent.payer.faccaMember;
    if (!intent.targetMemberId || !payerMember || payer.memberId != payerMember.id) {
      return false;
    }
    const target = await tx.faccaMember.findUnique({ where: { id: intent.targetMemberId } });
    if (!target) return false;
    const date = today();
    await tx.faccaExtra.create({
      data: {
        memberId: payerMember.id,
        type: "DEBIT",
        value: intent.value,
        description: `Pago para ${target.name}`,
        date,
        createdById: managerId,
      },
    });
    await tx.faccaExtra.create({
      data: {
        memberId: target.id,
        type: "CREDIT",
        value: intent.value,
        description: `Pago por ${payerMember.name}`,
        date,
        createdById: managerId,
      },
    });
  }
  await tx.payIntent.update({ where: { id: intent.id }, data: { usedAt: new Date() } });
  return true;
};
