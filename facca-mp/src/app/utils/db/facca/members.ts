"use server";
import { db } from "@/lib/prisma";
import { getManager } from "@/lib/auth";
import { ActionResult, cleanText, parseMonth } from "./shared";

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
  const { count } = await db.faccaMember.updateMany({
    where: { id },
    data: { name, activeFrom: from, activeUntil: until, userId },
  });
  return count ? { ok: true } : { ok: false, error: "Membro não encontrado." };
};

/** Apaga um membro e os afastamentos dele. Só gerentes. */
export const deleteFaccaMember = async (id: string): Promise<ActionResult> => {
  const manager = await getManager();
  if (!manager) return { ok: false, error: "Sem permissão." };
  const { count } = await db.faccaMember.deleteMany({ where: { id } });
  return count ? { ok: true } : { ok: false, error: "Membro não encontrado." };
};
