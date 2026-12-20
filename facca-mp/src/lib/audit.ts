// Registro (log) do que acontece no site. Só do servidor.
// Gravar o registro nunca pode quebrar a ação que está sendo registrada:
// qualquer falha aqui só vai para o console.
import { getServerSession } from "next-auth";
import { db } from "@/lib/prisma";
import { canManage } from "@/lib/roles";

export interface AuditTarget {
  type: string; // "usuario", "membro", "produto"...
  id?: string | null;
  name?: string | null;
}

export interface AuditEntry {
  action: string;
  target?: AuditTarget | null;
  error?: unknown;
  details?: Record<string, unknown>;
  // Quem fez; se não vier, é quem está logado
  actor?: { id: string; name?: string | null } | null;
  // User-Agent; se não vier, é lido do pedido atual
  userAgent?: string | null;
}

/** Sistema operacional a partir do User-Agent do navegador. */
export const osFromUserAgent = (ua: string | null | undefined): string | null => {
  if (!ua) return null;
  if (/iphone|ipad|ipod/i.test(ua)) return "iOS";
  if (/android/i.test(ua)) return "Android";
  if (/windows/i.test(ua)) return "Windows";
  if (/mac os x|macintosh/i.test(ua)) return "macOS";
  if (/cros/i.test(ua)) return "ChromeOS";
  if (/linux/i.test(ua)) return "Linux";
  if (/wget|curl/i.test(ua)) return "Roteador";
  return "Outro";
};

const currentUserAgent = async () => {
  try {
    const { headers } = await import("next/headers");
    return (await headers()).get("user-agent");
  } catch {
    return null; // fora de um pedido (testes, scripts)
  }
};

const errorText = (error: unknown) => {
  if (error === undefined || error === null || error === false) return null;
  const text = error instanceof Error ? error.message : String(error);
  return text.slice(0, 2000);
};

/** Grava uma linha no registro. */
export const audit = async (entry: AuditEntry) => {
  try {
    let actor = entry.actor;
    if (actor === undefined) {
      // import tardio: authOptions também usa este arquivo (login)
      const { authOptions } = await import("@/lib/authOptions");
      const session = await getServerSession(authOptions);
      actor = session?.user?.id ? { id: session.user.id } : null;
    }
    let actorName = actor?.name ?? null;
    if (actor && !actorName) {
      const user = await db.user.findUnique({
        where: { id: actor.id },
        select: { name: true, email: true },
      });
      actorName = user?.name ?? user?.email ?? null;
    }
    const ua = entry.userAgent === undefined ? await currentUserAgent() : entry.userAgent;
    await db.auditLog.create({
      data: {
        action: entry.action,
        actorId: actor?.id ?? null,
        actorName,
        targetType: entry.target?.type ?? null,
        targetId: entry.target?.id ?? null,
        targetName: entry.target?.name ?? null,
        os: osFromUserAgent(ua),
        error: errorText(entry.error),
        details: entry.details
          ? JSON.parse(
              JSON.stringify(entry.details, (_k, v) => (typeof v == "bigint" ? String(v) : v)),
            )
          : undefined,
      },
    });
  } catch (e) {
    console.error("Não foi possível gravar o registro: " + e);
  }
};

/** Quem pode ler o registro. */
export const canReadAuditLog = (role: string | null | undefined) => canManage(role);

/** Nome de um usuário, para o "quem sofreu". */
export const userTarget = async (id: string | null | undefined): Promise<AuditTarget> => {
  if (!id) return { type: "usuario" };
  const user = await db.user.findUnique({ where: { id }, select: { name: true, email: true } });
  return { type: "usuario", id, name: user?.name ?? user?.email ?? null };
};

/** Nome de um membro da FACCA, para o "quem sofreu". */
export const memberTarget = async (id: string | null | undefined): Promise<AuditTarget> => {
  if (!id) return { type: "membro" };
  const member = await db.faccaMember.findUnique({ where: { id }, select: { name: true } });
  return { type: "membro", id, name: member?.name ?? null };
};
