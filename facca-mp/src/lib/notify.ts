// Envio de avisos: email pelo Resend e notificação push (Web Push).
// Só do servidor. Sem as variáveis configuradas, não envia nada.
import webpush from "web-push";

export interface EmailMessage {
  to: string;
  subject: string;
  text: string;
  html: string;
}

export const emailConfigured = () =>
  !!process.env.RESEND_API_KEY && !!process.env.RESEND_FROM;

export const pushConfigured = () =>
  !!process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY &&
  !!process.env.VAPID_PRIVATE_KEY &&
  !!process.env.VAPID_SUBJECT;

/** Envia emails pelo Resend, de 100 em 100. Devolve quantos foram aceitos. */
export const sendEmails = async (messages: EmailMessage[]) => {
  if (!emailConfigured() || !messages.length) return { sent: 0, failed: 0 };
  let sent = 0;
  let failed = 0;
  for (let i = 0; i < messages.length; i += 100) {
    const chunk = messages.slice(i, i + 100);
    try {
      const res = await fetch("https://api.resend.com/emails/batch", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(
          chunk.map((m) => ({ from: process.env.RESEND_FROM, ...m })),
        ),
      });
      if (res.ok) sent += chunk.length;
      else {
        failed += chunk.length;
        console.error("Resend recusou o envio: " + res.status + " " + (await res.text()));
      }
    } catch (e) {
      failed += chunk.length;
      console.error("Erro ao enviar emails " + e);
    }
  }
  return { sent, failed };
};

export interface PushTarget {
  endpoint: string;
  p256dh: string;
  auth: string;
}

export interface PushPayload {
  title: string;
  body: string;
  url: string; // página aberta ao tocar
  pixUrl?: string; // página aberta pelo botão "Copiar Pix"
}

/**
 * Envia a notificação para cada navegador. Devolve quantas foram e os
 * endereços que não existem mais (para apagar).
 */
export const sendPushes = async (
  items: { target: PushTarget; payload: PushPayload }[],
) => {
  if (!pushConfigured() || !items.length) return { sent: 0, gone: [] as string[] };
  webpush.setVapidDetails(
    process.env.VAPID_SUBJECT!,
    process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY!,
    process.env.VAPID_PRIVATE_KEY!,
  );
  const gone: string[] = [];
  let sent = 0;
  await Promise.allSettled(
    items.map(async ({ target, payload }) => {
      try {
        await webpush.sendNotification(
          { endpoint: target.endpoint, keys: { p256dh: target.p256dh, auth: target.auth } },
          JSON.stringify(payload),
          { TTL: 60 * 60 * 24 },
        );
        sent++;
      } catch (e) {
        const status = (e as { statusCode?: number }).statusCode;
        if (status == 404 || status == 410) gone.push(target.endpoint);
        else console.error("Erro ao enviar push " + e);
      }
    }),
  );
  return { sent, gone };
};

const escapeHtml = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** Email de saldo, em texto e HTML simples, com o Pix copia e cola. */
export const balanceEmail = ({
  name,
  area,
  balance,
  pix,
  siteUrl,
}: {
  name: string;
  area: "FACCA" | "Marketplace";
  balance: string;
  pix: string | null;
  siteUrl: string;
}) => {
  const lines = [
    `Olá, ${name}!`,
    `O saldo ${area == "FACCA" ? "da FACCA" : "do Marketplace"} foi atualizado. Seu saldo: ${balance}.`,
    ...(pix ? ["Pix copia e cola para pagar:", pix] : []),
    `Veja no site: ${siteUrl}`,
    "Para não receber estes avisos, desligue em Perfil no site.",
  ];
  const html = [
    `<p>Olá, ${escapeHtml(name)}!</p>`,
    `<p>O saldo ${area == "FACCA" ? "da FACCA" : "do Marketplace"} foi atualizado. Seu saldo: <strong>${escapeHtml(balance)}</strong>.</p>`,
    ...(pix
      ? [
          "<p>Pix copia e cola para pagar:</p>",
          `<p style="font-family:monospace;word-break:break-all;background:#f4f4f5;padding:8px;border-radius:6px">${escapeHtml(pix)}</p>`,
        ]
      : []),
    `<p><a href="${escapeHtml(siteUrl)}">Abrir o site</a></p>`,
    `<p style="color:#71717a;font-size:12px">Para não receber estes avisos, desligue em Perfil no site.</p>`,
  ].join("");
  return { text: lines.join("\n\n"), html };
};
