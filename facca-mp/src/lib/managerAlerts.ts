// Push para os gerentes quando alguém deixa algo esperando aprovação
// (afastamento, reembolso, dispositivo, ligação de conta). Cada gerente liga no perfil, por tipo.
// Só do servidor; nunca derruba o pedido de quem enviou.
import { db } from "@/lib/prisma";
import { MANAGER_ROLE, roleHierarchy } from "@/lib/roles";
import { pushConfigured, sendPushes } from "@/lib/notify";
import { recordNotices } from "@/lib/notices";
import { Role } from "@prisma/client";

const managerRoles = () =>
  (Object.keys(roleHierarchy) as Role[]).filter(
    (r) => roleHierarchy[r] >= roleHierarchy[MANAGER_ROLE],
  );

const siteUrl = () => (process.env.NEXTAUTH_URL ?? "https://facca.app.br").replace(/\/$/, "");

export type ApprovalKind = "absence" | "refund" | "mac" | "link";

const prefField = {
  absence: "pushApproveAbsence",
  refund: "pushApproveRefund",
  mac: "pushApproveMac",
  link: "pushApproveLink",
} as const;

export const notifyManagers = async (alert: {
  kind: ApprovalKind;
  title: string;
  body: string;
  path: string;
}) => {
  try {
    // Xícara do cabeçalho: todo gerente vê o pedido, mesmo com o push desligado
    const allManagers = await db.user.findMany({
      where: { role: { in: managerRoles() } },
      select: { id: true },
    });
    await recordNotices(
      allManagers.map((m) => ({
        userId: m.id,
        kind: "aprovacao" as const,
        title: alert.title,
        body: alert.body,
        path: alert.path,
      })),
    );
    if (!pushConfigured()) return 0;
    const managers = await db.user.findMany({
      where: { notifyPush: true, [prefField[alert.kind]]: true },
      select: { role: true, pushSubscriptions: true },
    });
    const items = managers
      .filter((m) => roleHierarchy[m.role] >= roleHierarchy[MANAGER_ROLE])
      .flatMap((m) => m.pushSubscriptions)
      .map((target) => ({
        target,
        payload: { title: alert.title, body: alert.body, url: siteUrl() + alert.path },
      }));
    if (!items.length) return 0;
    const result = await sendPushes(items);
    if (result.gone.length) {
      await db.pushSubscription.deleteMany({ where: { endpoint: { in: result.gone } } });
    }
    return result.sent;
  } catch (e) {
    console.error("Aviso aos gerentes falhou: " + e);
    return 0;
  }
};

/** Primeiro nome de um usuário, para o texto do aviso. */
export const firstNameOf = async (userId: string) => {
  const user = await db.user.findUnique({ where: { id: userId }, select: { name: true } });
  return (user?.name ?? "").split(" ")[0] || "Alguém";
};
