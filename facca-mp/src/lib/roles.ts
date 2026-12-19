import type { Role } from "@prisma/client";

// Hierarquia de roles: quanto maior, mais permissões.
// Este arquivo não depende de nada do servidor, então pode ser usado
// tanto no servidor quanto em componentes do navegador.
export const roleHierarchy: Record<Role, number> = {
  USER: 0,
  ADMIN: 1,
  MASTER: 2,
};

/**
 * Role mínima para usar as funções de gerente (produtos, usuários, compras,
 * saldo, extrato, contas). Igual à exigida pelo middleware nas páginas /manager.
 */
export const MANAGER_ROLE: Role = "MASTER";

/** true se a role tem permissão de gerente. */
export const canManage = (role: Role | string | undefined | null) =>
  !!role &&
  role in roleHierarchy &&
  roleHierarchy[role as Role] >= roleHierarchy[MANAGER_ROLE];
