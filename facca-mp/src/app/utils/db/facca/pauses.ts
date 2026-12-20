"use server";
import { audit, memberTarget, userTarget } from "@/lib/audit";
import { getBetaUser } from "@/lib/beta";
import { db } from "@/lib/prisma";
import { getManager } from "@/lib/auth";
import { formatDay, parseDay, todayInBrazil } from "@/lib/faccaFees";
import { ActionResult, cleanText } from "./shared";

const todayDate = () => {
  const t = todayInBrazil();
  return new Date(Date.UTC(t.year, t.month - 1, t.day));
};

/**
 * Gerente deixa o membro fora da FACCA a partir de uma data (afastamento
 * longo). A mensalidade para de contar até o membro informar o retorno.
 */
export const startFaccaPause = async (
  memberId: string,
  begin: string,
  observation?: string,
): Promise<ActionResult> => {
  const manager = await getManager();
  if (!manager) return { ok: false, error: "Sem permissão." };
  const beginDate = parseDay(begin);
  if (!beginDate) return { ok: false, error: "Informe a data de início." };
  const member = await db.faccaMember.findUnique({ where: { id: memberId } });
  if (!member) return { ok: false, error: "Escolha o membro." };
  const open = await db.faccaPause.findFirst({ where: { memberId, endDate: null } });
  if (open) return { ok: false, error: `${member.name} já está afastado.` };
  await db.faccaPause.create({
    data: {
      memberId,
      beginDate,
      observation: cleanText(observation),
      createdById: manager.id,
    },
  });
  await audit({
    action: "facca.afastamento-longo.iniciar",
    target: { type: "membro", id: member.id, name: member.name },
    details: { inicio: begin },
  });
  return { ok: true };
};

const closePause = async (pauseId: string, beginDate: Date) => {
  // Volta a contar a partir de hoje: o afastamento vai até ontem
  const yesterday = new Date(todayDate().getTime() - 86400000);
  await db.faccaPause.update({
    where: { id: pauseId },
    data: { endDate: yesterday < beginDate ? beginDate : yesterday },
  });
};

/** O próprio membro informa que voltou. A mensalidade volta a contar hoje. */
export const returnFromMyPause = async (): Promise<ActionResult> => {
  const user = await getBetaUser();
  if (!user) return { ok: false, error: "Faça login." };
  const pause = await db.faccaPause.findFirst({
    where: { endDate: null, member: { userId: user.id } },
  });
  if (!pause) return { ok: false, error: "Você não está afastado." };
  await closePause(pause.id, pause.beginDate);
  await audit({
    action: "facca.afastamento-longo.voltei",
    target: await memberTarget(pause.memberId),
  });
  return { ok: true };
};

/** Afastamento longo em aberto de quem está logado (para o aviso com "Voltei"). */
export const getMyOpenPause = async (): Promise<{ since: string } | null> => {
  const user = await getBetaUser();
  if (!user) return null;
  const pause = await db.faccaPause.findFirst({
    where: { endDate: null, member: { userId: user.id } },
    orderBy: { beginDate: "desc" },
  });
  return pause ? { since: pause.beginDate.toISOString().slice(0, 10) } : null;
};

/** Gerente encerra o afastamento de um membro. */
export const endFaccaPause = async (pauseId: string): Promise<ActionResult> => {
  const manager = await getManager();
  if (!manager) return { ok: false, error: "Sem permissão." };
  const pause = await db.faccaPause.findUnique({ where: { id: pauseId } });
  if (!pause || pause.endDate) return { ok: false, error: "Afastamento não encontrado." };
  await closePause(pause.id, pause.beginDate);
  await audit({
    action: "facca.afastamento-longo.encerrar",
    target: await memberTarget(pause.memberId),
  });
  return { ok: true };
};

/** Gerente apaga um afastamento longo lançado por engano. */
export const deleteFaccaPause = async (pauseId: string): Promise<ActionResult> => {
  const manager = await getManager();
  if (!manager) return { ok: false, error: "Sem permissão." };
  const pause = await db.faccaPause.findUnique({ where: { id: String(pauseId) } });
  if (!pause) return { ok: false, error: "Afastamento não encontrado." };
  await db.faccaPause.delete({ where: { id: pause.id } });
  await audit({
    action: "facca.afastamento-longo.apagar",
    target: await memberTarget(pause.memberId),
    details: { inicio: pause.beginDate.toISOString().slice(0, 10) },
  });
  return { ok: true };
};

export interface ManagedPause {
  id: string;
  memberName: string;
  beginDate: string;
  endDate: string | null;
  observation: string | null;
}

/** Afastamentos longos, os em aberto primeiro. Só gerentes. */
export const getFaccaPauses = async (): Promise<ManagedPause[] | undefined> => {
  const manager = await getManager();
  if (!manager) return undefined;
  const pauses = await db.faccaPause.findMany({
    include: { member: { select: { name: true } } },
    orderBy: { beginDate: "desc" },
  });
  return pauses
    .map((p) => ({
      id: p.id,
      memberName: p.member.name,
      beginDate: formatDay(p.beginDate),
      endDate: p.endDate ? formatDay(p.endDate) : null,
      observation: p.observation,
    }))
    .sort((a, b) => Number(a.endDate !== null) - Number(b.endDate !== null));
};
