"use server";
import { audit, memberTarget, userTarget } from "@/lib/audit";
import { getBetaUser } from "@/lib/beta";
import { db } from "@/lib/prisma";
import { getManager } from "@/lib/auth";
import { ActionResult, cleanText, parseMonth, parseRange } from "./shared";
import {
  parseScaleLines,
  ScaleMatchReason,
  scaleKey,
  scaleMarker,
  scaleNameFromObservation,
  scaleObservation,
  scaleRange,
  suggestScaleMembers,
} from "@/lib/scaleAbsences";
import { notifyManagers } from "@/lib/managerAlerts";

const absenceDays = (a: { beginDate: Date; endDate: Date }) => ({
  inicio: a.beginDate.toISOString().slice(0, 10),
  fim: a.endDate.toISOString().slice(0, 10),
});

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
  await audit({
    action: "facca.afastamento.registrar",
    target: { type: "membro", id: member.id, name: member.name },
    details: { inicio: begin, fim: end },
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
  const absence = await db.faccaAbsence.findFirst({
    where: { id, member: { userId: user.id } },
  });
  if (!absence) return { ok: false, error: "Afastamento não encontrado." };
  await db.faccaAbsence.delete({ where: { id: absence.id } });
  await audit({
    action: "facca.afastamento.apagar",
    target: await memberTarget(absence.memberId),
    details: absenceDays(absence),
  });
  return { ok: true };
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
  await audit({
    action: "facca.afastamento.registrar-gerente",
    target: { type: "membro", id: member.id, name: member.name },
    details: { inicio: begin, fim: end },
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
  if (!count) return { ok: false, error: "Afastamento não encontrado." };
  const absence = await db.faccaAbsence.findUnique({ where: { id } });
  await audit({
    action: "facca.afastamento.aprovar",
    target: await memberTarget(absence?.memberId),
    details: absence ? absenceDays(absence) : undefined,
  });
  return { ok: true };
};

/** Gerente apaga (recusa) um afastamento. */
export const deleteAbsence = async (id: string): Promise<ActionResult> => {
  const manager = await getManager();
  if (!manager) return { ok: false, error: "Sem permissão." };
  const absence = await db.faccaAbsence.findUnique({ where: { id: String(id) } });
  if (!absence) return { ok: false, error: "Afastamento não encontrado." };
  await db.faccaAbsence.delete({ where: { id: absence.id } });
  await audit({
    action: absence.status == "APPROVED" ? "facca.afastamento.apagar-gerente" : "facca.afastamento.recusar",
    target: await memberTarget(absence.memberId),
    details: absenceDays(absence),
  });
  return { ok: true };
};

export interface ScaleImportPreview {
  lines: {
    scaleName: string;
    days: number;
    memberId: string | null;
    reason: ScaleMatchReason | null;
  }[];
  invalid: string[];
  members: { id: string; name: string }[];
}

/**
 * Lê a lista colada da escala e sugere o membro de cada nome: o mesmo da
 * última importação com esse nome, ou o único membro cujo nome bate. Só
 * gerentes.
 */
export const previewScaleAbsences = async (
  text: string,
): Promise<ScaleImportPreview | undefined> => {
  const manager = await getManager();
  if (!manager) return undefined;
  const { lines, invalid } = parseScaleLines(text);
  const members = await db.faccaMember.findMany({ select: { id: true, name: true } });
  members.sort((a, b) => a.name.localeCompare(b.name, "pt-BR"));
  const previous = await db.faccaAbsence.findMany({
    where: { observation: { startsWith: "Escala " } },
    select: { memberId: true, observation: true },
    orderBy: { createdAt: "asc" },
  });
  const remembered = new Map<string, string>();
  for (const a of previous) {
    const name = scaleNameFromObservation(a.observation);
    if (name) remembered.set(scaleKey(name), a.memberId); // a mais nova fica
  }
  const suggestions = suggestScaleMembers(
    lines.map((l) => l.scaleName),
    members,
    remembered,
  );
  return {
    lines: lines.map((l, i) => ({ ...l, ...suggestions[i] })),
    invalid,
    members,
  };
};

/**
 * Lança os afastamentos da escala no mês escolhido, já aprovados: cada
 * linha vira um afastamento do dia 1 ao dia N. Se o membro já tinha
 * afastamento da escala nesse mês, ele é trocado pelo novo. Só gerentes.
 */
export const importScaleAbsences = async (
  monthValue: string,
  rows: { scaleName: string; days: number; memberId: string }[],
): Promise<
  { ok: true; created: number; replaced: number } | { ok: false; error: string }
> => {
  const manager = await getManager();
  if (!manager) return { ok: false, error: "Sem permissão." };
  const first = parseMonth(monthValue);
  if (!first) return { ok: false, error: "Escolha o mês." };
  const year = first.getUTCFullYear();
  const month = first.getUTCMonth() + 1;
  if (year < 2020 || year > 2100) return { ok: false, error: "Ano inválido." };
  const valid = (rows ?? []).filter((r) => r?.memberId);
  if (!valid.length) return { ok: false, error: "Escolha o membro de pelo menos uma linha." };
  for (const r of valid) {
    if (!Number.isInteger(r.days) || r.days < 1 || r.days > 31) {
      return { ok: false, error: `Dias inválidos para ${r.scaleName}.` };
    }
  }
  const ids = valid.map((r) => r.memberId);
  const repeated = ids.find((id, i) => ids.indexOf(id) != i);
  const members = await db.faccaMember.findMany({
    where: { id: { in: ids } },
    select: { id: true, name: true },
  });
  const nameOf = new Map(members.map((m) => [m.id, m.name]));
  if (repeated) {
    return {
      ok: false,
      error: `${nameOf.get(repeated) ?? "Um membro"} foi escolhido em duas linhas.`,
    };
  }
  if (members.length != ids.length) return { ok: false, error: "Membro não encontrado." };

  const marker = scaleMarker(year, month);
  const { beginDate: monthStart } = scaleRange(year, month, 1);
  const monthEnd = new Date(Date.UTC(year, month, 0));
  const now = new Date();
  const replaced = await db.$transaction(async (tx) => {
    const { count } = await tx.faccaAbsence.deleteMany({
      where: {
        memberId: { in: ids },
        observation: { startsWith: `${marker} (` },
        beginDate: { gte: monthStart, lte: monthEnd },
      },
    });
    await tx.faccaAbsence.createMany({
      data: valid.map((r) => ({
        memberId: r.memberId,
        ...scaleRange(year, month, r.days),
        observation: scaleObservation(year, month, r.scaleName),
        status: "APPROVED" as const,
        createdById: manager.id,
        reviewedById: manager.id,
        reviewedAt: now,
      })),
    });
    return count;
  });
  await audit({
    action: "facca.afastamento.importar-escala",
    target: { type: "mes", name: `${String(month).padStart(2, "0")}/${year}` },
    details: {
      linhas: valid.map((r) => `${nameOf.get(r.memberId)}: ${r.days} (${r.scaleName})`),
      trocados: replaced,
    },
  });
  return { ok: true, created: valid.length, replaced };
};
