"use server";
import { getBetaUser } from "@/lib/beta";
import { db } from "@/lib/prisma";
import { getManager } from "@/lib/auth";
import { ActionResult, cleanText, parseRange } from "./shared";
import { notifyManagers } from "@/lib/managerAlerts";

/** O membro registra o próprio afastamento. Fica esperando o gerente. */
export const registerMyAbsence = async (
  begin: string,
  end: string,
  observation?: string,
): Promise<ActionResult> => {
  const user = await getBetaUser();
  if (!user) return { ok: false, error: "Faça login." };
  const member = await db.faccaMember.findUnique({ where: { userId: user.id } });
  if (!member) {
    return {
      ok: false,
      error: "Sua conta ainda não está ligada a um membro da FACCA. Fale com um gerente.",
    };
  }
  const range = parseRange(begin, end);
  if ("error" in range) return { ok: false, error: range.error };
  // Quando o próprio membro registra, o motivo é obrigatório
  const reason = cleanText(observation);
  if (!reason) return { ok: false, error: "Informe o motivo do afastamento." };
  await db.faccaAbsence.create({
    data: {
      memberId: member.id,
      ...range,
      observation: reason,
      createdById: user.id,
    },
  });
  await notifyManagers({
    kind: "absence",
    title: "Afastamento para aprovar",
    body: `${member.name} registrou um afastamento.`,
    path: "/facca/manager/absences",
  });
  return { ok: true };
};

/** O membro apaga um afastamento seu. */
export const deleteMyAbsence = async (id: string): Promise<ActionResult> => {
  const user = await getBetaUser();
  if (!user) return { ok: false, error: "Faça login." };
  const { count } = await db.faccaAbsence.deleteMany({
    where: { id, member: { userId: user.id } },
  });
  return count ? { ok: true } : { ok: false, error: "Afastamento não encontrado." };
};

export interface ManagedAbsence {
  id: string;
  memberId: string;
  memberName: string;
  beginDate: string;
  endDate: string;
  observation: string | null;
  approved: boolean;
  createdBy: string | null;
}

/** Todos os afastamentos, os que esperam aprovação primeiro. Só gerentes. */
export const getAbsences = async (): Promise<ManagedAbsence[] | undefined> => {
  const manager = await getManager();
  if (!manager) return undefined;
  const absences = await db.faccaAbsence.findMany({
    include: { member: { select: { name: true } } },
    orderBy: [{ status: "asc" }, { beginDate: "desc" }],
  });
  const creatorIds = [...new Set(absences.map((a) => a.createdById))];
  const creators = await db.user.findMany({
    where: { id: { in: creatorIds } },
    select: { id: true, name: true, email: true },
  });
  const creatorName = new Map(
    creators.map((c) => [c.id, c.name ?? c.email ?? null]),
  );
  return absences.map((a) => ({
    id: a.id,
    memberId: a.memberId,
    memberName: a.member.name,
    beginDate: a.beginDate.toISOString().slice(0, 10),
    endDate: a.endDate.toISOString().slice(0, 10),
    observation: a.observation,
    approved: a.status == "APPROVED",
    createdBy: creatorName.get(a.createdById) ?? null,
  }));
};

/** Gerente registra um afastamento, já aprovado. */
export const createAbsence = async (
  memberId: string,
  begin: string,
  end: string,
  observation?: string,
): Promise<ActionResult> => {
  const manager = await getManager();
  if (!manager) return { ok: false, error: "Sem permissão." };
  const member = await db.faccaMember.findUnique({ where: { id: memberId } });
  if (!member) return { ok: false, error: "Escolha um membro." };
  const range = parseRange(begin, end);
  if ("error" in range) return { ok: false, error: range.error };
  await db.faccaAbsence.create({
    data: {
      memberId,
      ...range,
      observation: cleanText(observation),
      status: "APPROVED",
      createdById: manager.id,
      reviewedById: manager.id,
      reviewedAt: new Date(),
    },
  });
  return { ok: true };
};

/** Gerente aprova um afastamento. A partir daí ele desconta da mensalidade. */
export const approveAbsence = async (id: string): Promise<ActionResult> => {
  const manager = await getManager();
  if (!manager) return { ok: false, error: "Sem permissão." };
  const { count } = await db.faccaAbsence.updateMany({
    where: { id },
    data: { status: "APPROVED", reviewedById: manager.id, reviewedAt: new Date() },
  });
  return count ? { ok: true } : { ok: false, error: "Afastamento não encontrado." };
};

/** Gerente apaga (recusa) um afastamento. */
export const deleteAbsence = async (id: string): Promise<ActionResult> => {
  const manager = await getManager();
  if (!manager) return { ok: false, error: "Sem permissão." };
  const { count } = await db.faccaAbsence.deleteMany({ where: { id } });
  return count ? { ok: true } : { ok: false, error: "Afastamento não encontrado." };
};
