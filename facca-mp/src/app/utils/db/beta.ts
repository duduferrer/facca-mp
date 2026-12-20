"use server";
import { audit, memberTarget, userTarget } from "@/lib/audit";
import { db } from "@/lib/prisma";
import { getCurrentUser, getManager } from "@/lib/auth";
import { BETA_OPEN_KEY, hasBetaAccess, isBetaOpen } from "@/lib/beta";

type Result = { ok: true } | { ok: false; error: string };

/** A pessoa logada vê as funções beta? */
export const getMyBetaAccess = async () => hasBetaAccess(await getCurrentUser());

export const getBetaSettings = async (): Promise<
  { open: boolean; testers: { id: string; name: string | null }[] } | undefined
> => {
  if (!(await getManager())) return undefined;
  const [open, testers] = await Promise.all([
    isBetaOpen(),
    db.user.findMany({
      where: { betaTester: true },
      select: { id: true, name: true },
      orderBy: { name: "asc" },
    }),
  ]);
  return { open, testers };
};

/** Gerente liga ou desliga a versão beta para todos. */
export const setBetaOpen = async (open: boolean): Promise<Result> => {
  if (!(await getManager())) return { ok: false, error: "Sem permissão." };
  await db.appSetting.upsert({
    where: { key: BETA_OPEN_KEY },
    create: { key: BETA_OPEN_KEY, value: open ? "true" : "false" },
    update: { value: open ? "true" : "false" },
  });
  await audit({ action: open ? "beta.liberar-todos" : "beta.fechar", target: { type: "site" } });
  return { ok: true };
};

/** Gerente marca ou desmarca um usuário como beta tester. */
export const setUserBetaTester = async (userId: string, on: boolean): Promise<Result> => {
  if (!(await getManager())) return { ok: false, error: "Sem permissão." };
  const { count } = await db.user.updateMany({ where: { id: userId }, data: { betaTester: !!on } });
  if (!count) return { ok: false, error: "Usuário não encontrado." };
  await audit({ action: on ? "beta.marcar" : "beta.desmarcar", target: await userTarget(userId) });
  return { ok: true };
};
