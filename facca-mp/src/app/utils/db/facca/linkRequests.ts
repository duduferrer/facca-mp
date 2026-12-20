"use server";
import { audit, memberTarget, userTarget } from "@/lib/audit";
// A pessoa pede para a conta dela ser ligada a um nome da FACCA (membro).
// O pedido fica esperando até um gerente aprovar.
import { getBetaUser } from "@/lib/beta";
import { getManager } from "@/lib/auth";
import { db } from "@/lib/prisma";
import { firstNameOf, notifyManagers } from "@/lib/managerAlerts";

type Result = { ok: true } | { ok: false; error: string };

// Erro com mensagem para mostrar à pessoa (os outros viram uma genérica)
class UserError extends Error {}

const day = (date: Date) => date.toISOString().slice(0, 10);

export interface MyLinkState {
  /** Nome da FACCA já ligado à conta (aí não há o que pedir). */
  linkedTo: string | null;
  pending: { id: string; memberName: string; createdAt: string } | null;
  /** Último pedido recusado, se não há outro esperando. */
  rejected: { memberName: string; reviewedAt: string } | null;
  /** Nomes que ainda não estão ligados a nenhuma conta. */
  options: { id: string; name: string }[];
}

/** O que a pessoa vê na FACCA para pedir a ligação. */
export const getMyLinkState = async (): Promise<MyLinkState | null> => {
  const user = await getBetaUser();
  if (!user) return null;
  const linked = await db.faccaMember.findUnique({
    where: { userId: user.id },
    select: { name: true },
  });
  if (linked) return { linkedTo: linked.name, pending: null, rejected: null, options: [] };
  const [last, options] = await Promise.all([
    db.faccaLinkRequest.findFirst({
      where: { userId: user.id },
      include: { member: { select: { name: true } } },
      orderBy: { createdAt: "desc" },
    }),
    db.faccaMember.findMany({
      where: { userId: null },
      select: { id: true, name: true },
      orderBy: { name: "asc" },
    }),
  ]);
  return {
    linkedTo: null,
    pending:
      last?.status == "PENDING"
        ? { id: last.id, memberName: last.member.name, createdAt: day(last.createdAt) }
        : null,
    rejected:
      last?.status == "REJECTED"
        ? { memberName: last.member.name, reviewedAt: day(last.reviewedAt ?? last.createdAt) }
        : null,
    options,
  };
};

/**
 * Pede a ligação a um nome. Só nomes ainda sem conta; um pedido novo troca o
 * que estava esperando.
 */
export const requestMemberLink = async (memberId: string): Promise<Result> => {
  const user = await getBetaUser();
  if (!user) return { ok: false, error: "Faça login." };
  if (await db.faccaMember.findUnique({ where: { userId: user.id } })) {
    return { ok: false, error: "Sua conta já está ligada a um nome da FACCA." };
  }
  const member = await db.faccaMember.findUnique({ where: { id: String(memberId) } });
  if (!member) return { ok: false, error: "Escolha um nome da lista." };
  if (member.userId) return { ok: false, error: "Esse nome já está ligado a outra conta." };
  await db.$transaction([
    db.faccaLinkRequest.deleteMany({ where: { userId: user.id, status: "PENDING" } }),
    db.faccaLinkRequest.create({ data: { userId: user.id, memberId: member.id } }),
  ]);
  await audit({
    action: "facca.ligacao.pedir",
    target: { type: "membro", id: member.id, name: member.name },
  });
  await notifyManagers({
    kind: "link",
    title: "Ligação de conta para aprovar",
    body: `${await firstNameOf(user.id)} pediu para ser ${member.name} na FACCA.`,
    path: "/facca/manager/links",
  });
  return { ok: true };
};

/** Desiste do pedido que está esperando. */
export const cancelMyLinkRequest = async (): Promise<Result> => {
  const user = await getBetaUser();
  if (!user) return { ok: false, error: "Faça login." };
  const { count } = await db.faccaLinkRequest.deleteMany({
    where: { userId: user.id, status: "PENDING" },
  });
  if (!count) return { ok: false, error: "Nenhum pedido esperando." };
  await audit({ action: "facca.ligacao.desistir", target: await userTarget(user.id) });
  return { ok: true };
};

export interface LinkRequestItem {
  id: string;
  userName: string;
  userEmail: string;
  memberName: string;
  /** Conta que já está no nome (aí a aprovação falha). */
  memberTakenBy: string | null;
  status: "PENDING" | "APPROVED" | "REJECTED";
  createdAt: string;
}

/** Pedidos de ligação, os que esperam primeiro. Só gerentes. */
export const getLinkRequests = async (): Promise<LinkRequestItem[] | undefined> => {
  const manager = await getManager();
  if (!manager) return undefined;
  const requests = await db.faccaLinkRequest.findMany({
    include: {
      user: { select: { name: true, email: true } },
      member: {
        select: { name: true, userId: true, user: { select: { name: true, email: true } } },
      },
    },
    orderBy: [{ status: "asc" }, { createdAt: "desc" }],
    take: 200,
  });
  return requests.map((r) => ({
    id: r.id,
    userName: r.user.name ?? r.user.email ?? "Sem nome",
    userEmail: r.user.email ?? "",
    memberName: r.member.name,
    memberTakenBy:
      r.member.userId && r.member.userId != r.userId
        ? (r.member.user?.name ?? r.member.user?.email ?? "outra conta")
        : null,
    status: r.status,
    createdAt: day(r.createdAt),
  }));
};

/** Gerente aprova: a conta passa a ser a do nome pedido. */
export const approveLinkRequest = async (id: string): Promise<Result> => {
  const manager = await getManager();
  if (!manager) return { ok: false, error: "Sem permissão." };
  try {
    await db.$transaction(async (tx) => {
      const { count } = await tx.faccaLinkRequest.updateMany({
        where: { id, status: "PENDING" },
        data: { status: "APPROVED", reviewedById: manager.id, reviewedAt: new Date() },
      });
      if (!count) throw new UserError("Pedido não encontrado ou já analisado.");
      const request = await tx.faccaLinkRequest.findUniqueOrThrow({
        where: { id },
        include: { member: true },
      });
      if (request.member.userId && request.member.userId != request.userId) {
        throw new UserError(`${request.member.name} já está ligado a outra conta.`);
      }
      const other = await tx.faccaMember.findUnique({ where: { userId: request.userId } });
      if (other && other.id != request.memberId) {
        throw new UserError(`Essa conta já está ligada a ${other.name}.`);
      }
      await tx.faccaMember.update({
        where: { id: request.memberId },
        data: { userId: request.userId },
      });
      // Os outros pedidos pelo mesmo nome ou da mesma conta não valem mais
      await tx.faccaLinkRequest.updateMany({
        where: {
          id: { not: id },
          status: "PENDING",
          OR: [{ memberId: request.memberId }, { userId: request.userId }],
        },
        data: { status: "REJECTED", reviewedById: manager.id, reviewedAt: new Date() },
      });
    });
    const request = await db.faccaLinkRequest.findUnique({ where: { id } });
    await audit({
      action: "facca.ligacao.aprovar",
      target: await memberTarget(request?.memberId),
      details: { conta: await userTarget(request?.userId) },
    });
    return { ok: true };
  } catch (e) {
    const request = await db.faccaLinkRequest
      .findUnique({ where: { id: String(id) } })
      .catch(() => null);
    await audit({
      action: "facca.ligacao.aprovar",
      target: await memberTarget(request?.memberId),
      error: e,
      details: { pedido: id },
    });
    return { ok: false, error: e instanceof UserError ? e.message : "Não foi possível aprovar." };
  }
};

/** Gerente recusa um pedido. */
export const rejectLinkRequest = async (id: string): Promise<Result> => {
  const manager = await getManager();
  if (!manager) return { ok: false, error: "Sem permissão." };
  const { count } = await db.faccaLinkRequest.updateMany({
    where: { id, status: "PENDING" },
    data: { status: "REJECTED", reviewedById: manager.id, reviewedAt: new Date() },
  });
  if (!count) return { ok: false, error: "Pedido não encontrado ou já analisado." };
  const request = await db.faccaLinkRequest.findUnique({ where: { id } });
  await audit({
    action: "facca.ligacao.recusar",
    target: await memberTarget(request?.memberId),
    details: { conta: await userTarget(request?.userId) },
  });
  return { ok: true };
};

/**
 * Nome da FACCA ligado à conta de quem está logado (null se ainda não tem).
 * Devolve undefined para quem não vê a área da FACCA (beta).
 */
export const getMyFaccaName = async (): Promise<string | null | undefined> => {
  const user = await getBetaUser();
  if (!user) return undefined;
  const member = await db.faccaMember.findUnique({
    where: { userId: user.id },
    select: { name: true },
  });
  return member?.name ?? null;
};
