// Versão beta: as funções novas só aparecem para gerentes e beta testers,
// até o gerente liberar para todos (configuração "betaOpen", sem deploy).
// Só do servidor.
import { db } from "@/lib/prisma";
import { getCurrentUser, MANAGER_ROLE, roleHierarchy } from "@/lib/auth";
import { Role } from "@prisma/client";

export const BETA_OPEN_KEY = "betaOpen";

export const isBetaOpen = async () => {
  const setting = await db.appSetting.findUnique({ where: { key: BETA_OPEN_KEY } });
  return setting?.value == "true";
};

export const hasBetaAccess = async (user: { role: Role; betaTester?: boolean } | null) => {
  if (!user) return false;
  if (roleHierarchy[user.role] >= roleHierarchy[MANAGER_ROLE]) return true;
  if (user.betaTester) return true;
  return isBetaOpen();
};

/** Usuário logado que pode usar as funções beta, ou null. */
export const getBetaUser = async () => {
  const user = await getCurrentUser();
  return user && (await hasBetaAccess(user)) ? user : null;
};
