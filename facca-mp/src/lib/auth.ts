import { getServerSession } from "next-auth";
import { Role } from "@prisma/client";
import { authOptions } from "@/lib/authOptions";
import { db } from "@/lib/prisma";
import { MANAGER_ROLE, canManage, roleHierarchy } from "@/lib/roles";

export { MANAGER_ROLE, canManage, roleHierarchy };

/**
 * Retorna o usuário logado, lido do banco (para que a role esteja sempre
 * atualizada, e não a que estava no token no momento do login).
 * Retorna null se não houver sessão válida.
 */
export const getCurrentUser = async () => {
  const session = await getServerSession(authOptions);
  const userId = session?.user?.id;
  if (!userId) return null;
  const user = await db.user.findUnique({
    where: { id: userId },
    select: { id: true, role: true, member: true, betaTester: true },
  });
  return user;
};

/**
 * Retorna o usuário logado se ele tiver pelo menos a role pedida.
 * Retorna null caso contrário.
 */
export const getUserWithRole = async (minRole: Role) => {
  const user = await getCurrentUser();
  if (!user) return null;
  if (roleHierarchy[user.role] < roleHierarchy[minRole]) return null;
  return user;
};

/** Usuário logado com permissão de gerente, ou null. */
export const getManager = () => getUserWithRole(MANAGER_ROLE);
