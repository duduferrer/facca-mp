"use server";
import { audit, memberTarget, userTarget } from "@/lib/audit";
import { db } from "@/lib/prisma";
import { getManager } from "@/lib/auth";
import { ActionResult, cleanText, parseMonth } from "./shared";
import { LinkSuggestion, suggestMemberLinks } from "@/lib/memberLinking";

export interface ManagedMember {
  id: string;
  name: string;
  activeFrom: string; // "2027-01"
  activeUntil: string | null;
  user: { id: string; name: string | null; email: string | null } | null;
}

const toMonth = (date: Date) => date.toISOString().slice(0, 7);

/** Membros da FACCA, com a conta do site ligada a cada um. Só gerentes. */
export const getFaccaMembers = async (): Promise<ManagedMember[] | undefined> => {
  const manager = await getManager();
  if (!manager) return undefined;
  const members = await db.faccaMember.findMany({
    orderBy: { name: "asc" },
    include: { user: { select: { id: true, name: true, email: true } } },
  });
  members.sort((a, b) => a.name.localeCompare(b.name, "pt-BR"));
  return members.map((m) => ({
    id: m.id,
    name: m.name,
    activeFrom: toMonth(m.activeFrom),
    activeUntil: m.activeUntil ? toMonth(m.activeUntil) : null,
    user: m.user,
  }));
};

/**
 * Cria vários membros de uma vez, um nome por linha. Nomes que já existem
 * são ignorados. Só gerentes.
 */
export const createFaccaMembers = async (
  namesText: string,
  activeFrom: string,
): Promise<{ ok: true; created: number; skipped: string[] } | { ok: false; error: string }> => {
  const manager = await getManager();
  if (!manager) return { ok: false, error: "Sem permissão." };
  const from = parseMonth(activeFrom);
  if (!from) return { ok: false, error: "Informe o mês de entrada." };
  const names = [
    ...new Set(
      (namesText ?? "")
        .split("\n")
        .map((n) => cleanText(n, 80))
        .filter((n): n is string => !!n),
    ),
  ];
  if (!names.length) return { ok: false, error: "Escreva pelo menos um nome." };
  if (names.length > 500) return { ok: false, error: "No máximo 500 nomes por vez." };
  const existing = await db.faccaMember.findMany({
    where: { name: { in: names, mode: "insensitive" } },
    select: { name: true },
  });
  const taken = new Set(existing.map((e) => e.name.toLowerCase()));
  const toCreate = names.filter((n) => !taken.has(n.toLowerCase()));
  const skipped = names.filter((n) => taken.has(n.toLowerCase()));
  await db.faccaMember.createMany({
    data: toCreate.map((name) => ({ name, activeFrom: from })),
    skipDuplicates: true,
  });
  await audit({
    action: "facca.membro.criar",
    target: { type: "membro", name: toCreate.join(", ").slice(0, 300) },
    details: { criados: toCreate, ignorados: skipped, entrada: activeFrom },
  });
  return { ok: true, created: toCreate.length, skipped };
};

/** Altera nome, período e conta ligada de um membro. Só gerentes. */
export const updateFaccaMember = async (
  id: string,
  data: { name: string; activeFrom: string; activeUntil: string; userId: string },
): Promise<ActionResult> => {
  const manager = await getManager();
  if (!manager) return { ok: false, error: "Sem permissão." };
  const name = cleanText(data.name, 80);
  if (!name) return { ok: false, error: "Informe o nome." };
  const from = parseMonth(data.activeFrom);
  if (!from) return { ok: false, error: "Informe o mês de entrada." };
  let until: Date | null = null;
  if (data.activeUntil) {
    until = parseMonth(data.activeUntil);
    if (!until) return { ok: false, error: "Mês de saída inválido." };
    if (until < from) return { ok: false, error: "A saída é antes da entrada." };
  }
  const userId = data.userId || null;
  if (userId) {
    const user = await db.user.findUnique({ where: { id: userId } });
    if (!user) return { ok: false, error: "Conta não encontrada." };
    const other = await db.faccaMember.findFirst({
      where: { userId, NOT: { id } },
      select: { name: true },
    });
    if (other) {
      return { ok: false, error: `Essa conta já está ligada a ${other.name}.` };
    }
  }
  const sameName = await db.faccaMember.findFirst({
    where: { name: { equals: name, mode: "insensitive" }, NOT: { id } },
  });
  if (sameName) return { ok: false, error: "Já existe um membro com esse nome." };
  const before = await db.faccaMember.findUnique({ where: { id } });
  const { count } = await db.faccaMember.updateMany({
    where: { id },
    data: { name, activeFrom: from, activeUntil: until, userId },
  });
  if (!count) return { ok: false, error: "Membro não encontrado." };
  await audit({
    action: "facca.membro.editar",
    target: { type: "membro", id, name },
    details: {
      antes: { nome: before?.name, conta: before?.userId, saida: before?.activeUntil },
      depois: { nome: name, conta: userId, entrada: data.activeFrom, saida: data.activeUntil },
    },
  });
  return { ok: true };
};

/** Apaga um membro e os afastamentos dele. Só gerentes. */
export const deleteFaccaMember = async (id: string): Promise<ActionResult> => {
  const manager = await getManager();
  if (!manager) return { ok: false, error: "Sem permissão." };
  const target = await memberTarget(id);
  const { count } = await db.faccaMember.deleteMany({ where: { id } });
  if (!count) return { ok: false, error: "Membro não encontrado." };
  await audit({ action: "facca.membro.apagar", target });
  return { ok: true };
};

/**
 * Ligações sugeridas entre membros sem conta e contas sem membro, só quando
 * o casamento é único (ver memberLinking.ts). Só gerentes.
 */
export const getMemberLinkSuggestions = async (): Promise<
  { sure: LinkSuggestion[]; unsure: string[]; unmatched: string[] } | undefined
> => {
  if (!(await getManager())) return undefined;
  const [members, users] = await Promise.all([
    db.faccaMember.findMany({ where: { userId: null }, select: { id: true, name: true } }),
    db.user.findMany({
      where: { faccaMember: null },
      select: { id: true, name: true, email: true },
    }),
  ]);
  const result = suggestMemberLinks(members, users);
  result.unsure.sort((a, b) => a.localeCompare(b, "pt-BR"));
  result.unmatched.sort((a, b) => a.localeCompare(b, "pt-BR"));
  result.sure.sort((a, b) => a.memberName.localeCompare(b.memberName, "pt-BR"));
  return result;
};

/**
 * Liga os pares escolhidos. Pula o par se o membro já tiver conta ou a conta
 * já tiver membro (alguém pode ter ligado antes). Só gerentes.
 */
export const applyMemberLinks = async (
  pairs: { memberId: string; userId: string }[],
): Promise<{ ok: true; linked: number; skipped: number } | { ok: false; error: string }> => {
  if (!(await getManager())) return { ok: false, error: "Sem permissão." };
  if (!Array.isArray(pairs) || !pairs.length) return { ok: false, error: "Nada para ligar." };
  if (pairs.length > 300) return { ok: false, error: "Muitas ligações de uma vez." };
  let linked = 0;
  let skipped = 0;
  for (const pair of pairs) {
    const memberId = String(pair?.memberId ?? "");
    const userId = String(pair?.userId ?? "");
    const [member, user, taken] = await Promise.all([
      db.faccaMember.findUnique({ where: { id: memberId } }),
      db.user.findUnique({ where: { id: userId }, select: { id: true } }),
      db.faccaMember.findUnique({ where: { userId } }),
    ]);
    if (!member || member.userId || !user || taken) {
      skipped++;
      continue;
    }
    await db.faccaMember.update({ where: { id: memberId }, data: { userId } });
    await audit({
      action: "facca.membro.ligar-conta",
      target: { type: "membro", id: memberId, name: member.name },
      details: { conta: await userTarget(userId) },
    });
    linked++;
  }
  return { ok: true, linked, skipped };
};
