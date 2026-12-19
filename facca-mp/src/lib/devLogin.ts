import { timingSafeEqual } from "crypto";
import { Role } from "@prisma/client";
import { db } from "@/lib/prisma";

/**
 * Login de teste, sem Google, para a develop, as prévias da Vercel e o
 * computador local. Só liga quando TUDO isto é verdade:
 * - DEV_LOGIN_ENABLED=true
 * - DEV_LOGIN_PASSWORD está definida (a senha pedida na tela)
 * - não é produção: na Vercel, VERCEL_ENV precisa ser "preview" ou
 *   "development"; fora da Vercel, só com `npm run dev`.
 * Em qualquer outro caso fica desligado.
 */
export const isDevLoginEnabled = () => {
  if (process.env.DEV_LOGIN_ENABLED !== "true") return false;
  if (!process.env.DEV_LOGIN_PASSWORD) return false;
  const vercelEnv = process.env.VERCEL_ENV;
  if (vercelEnv === "production") return false;
  if (vercelEnv === "preview" || vercelEnv === "development") return true;
  if (vercelEnv) return false; // valor desconhecido: desligado
  return process.env.NODE_ENV === "development";
};

const DEV_ACCOUNTS: Record<"usuario" | "gerente", { email: string; name: string; role: Role }> = {
  usuario: {
    email: "teste-usuario@facca.local",
    name: "Teste Usuário",
    role: "USER",
  },
  gerente: {
    email: "teste-gerente@facca.local",
    name: "Teste Gerente",
    role: "MASTER",
  },
};

const samePassword = (typed: string, expected: string) => {
  const a = Buffer.from(typed);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
};

/**
 * Confere a senha e entra na conta genérica escolhida (usuário comum ou
 * gerente). A conta é criada no banco na primeira vez. Devolve null se o
 * login de teste estiver desligado ou a senha estiver errada.
 */
export const devLoginAuthorize = async (
  credentials: Record<string, string> | undefined,
) => {
  if (!isDevLoginEnabled()) return null;
  const password = credentials?.password ?? "";
  if (!samePassword(password, process.env.DEV_LOGIN_PASSWORD!)) return null;

  const kind = credentials?.role?.trim().toLowerCase() == "gerente" ? "gerente" : "usuario";
  const account = DEV_ACCOUNTS[kind];
  const user = await db.user.upsert({
    where: { email: account.email },
    update: { role: account.role },
    create: { email: account.email, name: account.name, role: account.role },
  });
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    image: user.image,
    role: user.role,
    member: user.member,
    balance: Number(user.balance),
  };
};
