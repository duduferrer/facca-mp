"use server";
import { getBetaUser, isBetaOpen } from "@/lib/beta";
import { db } from "@/lib/prisma";
import { getManager, MANAGER_ROLE, roleHierarchy } from "@/lib/auth";
import {
  balanceEmail,
  emailConfigured,
  EmailMessage,
  pushConfigured,
  PushPayload,
  PushTarget,
  sendEmails,
  sendPushes,
} from "@/lib/notify";
import { BRL } from "@/app/utils/convertAsCurrency";
import { generatePixFacca, generatePixMP } from "@/app/utils/pixGenerator";
import { allFaccaBalances } from "./facca/balances";

type Result = { ok: true } | { ok: false; error: string };

/** Guarda o navegador/celular onde a pessoa ativou os avisos. */
export const savePushSubscription = async (sub: {
  endpoint: string;
  keys: { p256dh: string; auth: string };
}): Promise<Result> => {
  const user = await getBetaUser();
  if (!user) return { ok: false, error: "Faça login." };
  const endpoint = String(sub?.endpoint ?? "");
  const p256dh = String(sub?.keys?.p256dh ?? "");
  const auth = String(sub?.keys?.auth ?? "");
  if (!/^https:\/\//.test(endpoint) || endpoint.length > 1000 || !p256dh || !auth) {
    return { ok: false, error: "Inscrição inválida." };
  }
  await db.pushSubscription.upsert({
    where: { endpoint },
    create: { userId: user.id, endpoint, p256dh, auth },
    update: { userId: user.id, p256dh, auth },
  });
  await db.user.update({ where: { id: user.id }, data: { notifyPush: true } });
  return { ok: true };
};

// Tipos de aviso que a pessoa liga ou desliga no perfil.
const USER_KEYS = ["emailFacca", "emailMp", "pushFacca", "pushMp"] as const;
const MANAGER_KEYS = ["pushApproveAbsence", "pushApproveRefund", "pushApproveMac"] as const;
export type NotificationKey = (typeof USER_KEYS)[number] | (typeof MANAGER_KEYS)[number];

export interface NotificationPrefs {
  /** Push ativo na conta e quantos aparelhos recebem. */
  push: boolean;
  pushDevices: number;
  emailAvailable: boolean;
  pushAvailable: boolean;
  isManager: boolean;
  types: Record<NotificationKey, boolean>;
}

export const getMyNotificationPrefs = async (): Promise<NotificationPrefs | null> => {
  const user = await getBetaUser();
  if (!user) return null;
  const dbUser = await db.user.findUniqueOrThrow({
    where: { id: user.id },
    select: {
      notifyPush: true,
      emailFacca: true,
      emailMp: true,
      pushFacca: true,
      pushMp: true,
      pushApproveAbsence: true,
      pushApproveRefund: true,
      pushApproveMac: true,
      _count: { select: { pushSubscriptions: true } },
    },
  });
  const isManager = roleHierarchy[user.role] >= roleHierarchy[MANAGER_ROLE];
  return {
    push: dbUser.notifyPush,
    pushDevices: dbUser._count.pushSubscriptions,
    emailAvailable: emailConfigured(),
    pushAvailable: pushConfigured(),
    isManager,
    types: {
      emailFacca: dbUser.emailFacca,
      emailMp: dbUser.emailMp,
      pushFacca: dbUser.pushFacca,
      pushMp: dbUser.pushMp,
      pushApproveAbsence: dbUser.pushApproveAbsence,
      pushApproveRefund: dbUser.pushApproveRefund,
      pushApproveMac: dbUser.pushApproveMac,
    },
  };
};

/** Liga ou desliga um tipo de aviso. Os de aprovação são só para gerentes. */
export const setMyNotificationPref = async (key: NotificationKey, on: boolean): Promise<Result> => {
  const user = await getBetaUser();
  if (!user) return { ok: false, error: "Faça login." };
  const isUserKey = (USER_KEYS as readonly string[]).includes(key);
  const isManagerKey = (MANAGER_KEYS as readonly string[]).includes(key);
  if (!isUserKey && !isManagerKey) return { ok: false, error: "Opção inválida." };
  if (isManagerKey && roleHierarchy[user.role] < roleHierarchy[MANAGER_ROLE]) {
    return { ok: false, error: "Sem permissão." };
  }
  await db.user.update({ where: { id: user.id }, data: { [key]: !!on } });
  return { ok: true };
};

/** Desliga as notificações push em todos os aparelhos da pessoa. */
export const disableMyPush = async (): Promise<Result> => {
  const user = await getBetaUser();
  if (!user) return { ok: false, error: "Faça login." };
  await db.pushSubscription.deleteMany({ where: { userId: user.id } });
  await db.user.update({ where: { id: user.id }, data: { notifyPush: false } });
  return { ok: true };
};

/** Gera o Pix sem derrubar o envio se a chave não estiver configurada. */
const safePix = (make: () => string | null): string | null => {
  try {
    return make();
  } catch (e) {
    console.error("Pix não gerado: " + e);
    return null;
  }
};

const siteUrl = () => (process.env.NEXTAUTH_URL ?? "https://facca.app.br").replace(/\/$/, "");

/**
 * "Avisar todos": manda a cada pessoa o próprio saldo (FACCA ou MP) e o Pix
 * para pagar, por email e push, respeitando quem desligou os avisos.
 * Só gerentes.
 */
export const notifyBalances = async (
  kind: "MP" | "FACCA",
  onlyDebtors: boolean,
  /** Teste: manda só para essas pessoas (ignora "só quem deve"). */
  onlyUserIds?: string[],
): Promise<
  | { ok: true; people: number; emails: number; pushes: number; warnings: string[] }
  | { ok: false; error: string }
> => {
  const manager = await getManager();
  if (!manager) return { ok: false, error: "Sem permissão." };
  if (kind != "MP" && kind != "FACCA") return { ok: false, error: "Opção inválida." };

  // Quem recebe e com qual saldo
  let people: { userId: string; balance: number }[];
  if (kind == "FACCA") {
    people = (await allFaccaBalances())
      .filter((m) => m.userId)
      .map((m) => ({ userId: m.userId!, balance: m.balance }));
  } else {
    people = (
      await db.user.findMany({ select: { id: true, balance: true } })
    ).map((u) => ({ userId: u.id, balance: Number(u.balance) }));
  }
  if (onlyUserIds) {
    const chosen = new Set(onlyUserIds.map(String).slice(0, 50));
    if (!chosen.size) return { ok: false, error: "Escolha pelo menos uma pessoa." };
    people = people.filter((p) => chosen.has(p.userId));
  } else if (onlyDebtors) {
    people = people.filter((p) => p.balance < 0);
  }
  if (!people.length) return { ok: true, people: 0, emails: 0, pushes: 0, warnings: [] };

  const users = await db.user.findMany({
    where: { id: { in: people.map((p) => p.userId) } },
    select: {
      id: true,
      name: true,
      email: true,
      notifyPush: true,
      emailFacca: true,
      emailMp: true,
      pushFacca: true,
      pushMp: true,
      role: true,
      betaTester: true,
      pushSubscriptions: true,
    },
  });
  // Enquanto o beta não foi liberado, só gerentes e beta testers recebem
  const betaOpen = await isBetaOpen();
  const byId = new Map(
    users
      .filter(
        (u) => betaOpen || u.betaTester || roleHierarchy[u.role] >= roleHierarchy[MANAGER_ROLE],
      )
      .map((u) => [u.id, u]),
  );
  const area = kind == "FACCA" ? "FACCA" : "Marketplace";
  const pixPage = `${siteUrl()}/pix/${kind == "FACCA" ? "facca" : "mp"}`;

  const emails: EmailMessage[] = [];
  const pushes: { target: PushTarget; payload: PushPayload }[] = [];
  for (const person of people) {
    const user = byId.get(person.userId);
    if (!user) continue;
    const owes = person.balance < 0;
    const pix = owes
      ? safePix(() =>
          kind == "FACCA"
            ? generatePixFacca(String(-person.balance))
            : generatePixMP(String(person.balance), user.id),
        )
      : null;
    const balance = BRL.format(person.balance);
    const firstName = (user.name ?? "").split(" ")[0] || "tudo bem";
    const wantsEmail = kind == "FACCA" ? user.emailFacca : user.emailMp;
    const wantsPush = user.notifyPush && (kind == "FACCA" ? user.pushFacca : user.pushMp);
    if (wantsEmail && user.email) {
      const { text, html } = balanceEmail({ name: firstName, area, balance, pix, siteUrl: siteUrl() });
      emails.push({
        to: user.email,
        subject: `${area} atualizada: seu saldo é ${balance}`,
        text,
        html,
      });
    }
    if (wantsPush) {
      for (const sub of user.pushSubscriptions) {
        pushes.push({
          target: sub,
          payload: {
            title: `${area} atualizada`,
            body: owes
              ? `Seu saldo é ${balance}. Toque para copiar o Pix.`
              : `Seu saldo é ${balance}.`,
            url: kind == "FACCA" ? `${siteUrl()}/facca` : `${siteUrl()}/mp`,
            pixUrl: owes ? pixPage : undefined,
          },
        });
      }
    }
  }

  const [emailResult, pushResult] = await Promise.all([sendEmails(emails), sendPushes(pushes)]);
  if (pushResult.gone.length) {
    await db.pushSubscription.deleteMany({ where: { endpoint: { in: pushResult.gone } } });
  }
  const warnings: string[] = [];
  if (!emailConfigured()) warnings.push("Email não configurado (RESEND_API_KEY e RESEND_FROM).");
  if (!pushConfigured()) warnings.push("Push não configurado (chaves VAPID).");
  if (emailResult.failed) warnings.push(`${emailResult.failed} email(s) não foram aceitos pelo Resend.`);
  return {
    ok: true,
    people: [...people].filter((p) => byId.has(p.userId)).length,
    emails: emailResult.sent,
    pushes: pushResult.sent,
    warnings,
  };
};

/** Pessoas que podem receber o aviso (para o teste com pessoas escolhidas). */
export const getNotifyCandidates = async (
  kind: "MP" | "FACCA",
): Promise<{ id: string; name: string; balance: number; push: boolean }[] | undefined> => {
  if (!(await getManager())) return undefined;
  const betaOpen = await isBetaOpen();
  const users = await db.user.findMany({
    select: {
      id: true,
      name: true,
      role: true,
      betaTester: true,
      balance: true,
      _count: { select: { pushSubscriptions: true } },
    },
    orderBy: { name: "asc" },
  });
  const facca =
    kind == "FACCA"
      ? new Map(
          (await allFaccaBalances()).filter((m) => m.userId).map((m) => [m.userId!, m.balance]),
        )
      : null;
  return users
    .filter((u) => betaOpen || u.betaTester || roleHierarchy[u.role] >= roleHierarchy[MANAGER_ROLE])
    .filter((u) => !facca || facca.has(u.id))
    .map((u) => ({
      id: u.id,
      name: u.name ?? "",
      balance: facca ? facca.get(u.id)! : Number(u.balance),
      push: u._count.pushSubscriptions > 0,
    }));
};

/** Pix de quem está logado para a página aberta pela notificação. */
export const getMyPix = async (
  kind: "MP" | "FACCA",
): Promise<{ pix: string | null; debt: number } | null> => {
  const user = await getBetaUser();
  if (!user) return null;
  if (kind == "FACCA") {
    const balance = (await allFaccaBalances()).find((m) => m.userId == user.id)?.balance ?? 0;
    return balance < 0
      ? { pix: safePix(() => generatePixFacca(String(-balance))), debt: -balance }
      : { pix: null, debt: 0 };
  }
  const dbUser = await db.user.findUniqueOrThrow({ where: { id: user.id } });
  const balance = Number(dbUser.balance);
  return balance < 0
    ? { pix: safePix(() => generatePixMP(String(balance), user.id)), debt: -balance }
    : { pix: null, debt: 0 };
};
