import { createHmac, timingSafeEqual } from "crypto";

// Link assinado para a página que só copia o Pix (aberta pelo botão
// "Copiar Pix" da notificação). O link leva a área, a pessoa e o valor, e
// vale por alguns dias. A assinatura impede trocar o valor ou a pessoa.
export type PixLinkData = { kind: "MP" | "FACCA"; userId: string; amount: number };

const VALID_DAYS = 7;

const secret = () =>
  process.env.PIX_LINK_SECRET || process.env.NEXTAUTH_SECRET || process.env.JWT_SECRET || "";

const sign = (payload: string, key: string) =>
  createHmac("sha256", key).update(payload).digest("base64url");

/** Gera o token do link. Sem segredo configurado devolve null. */
export const signPixLink = (data: PixLinkData, now = Date.now()): string | null => {
  const key = secret();
  if (!key) return null;
  const payload = Buffer.from(
    JSON.stringify({
      k: data.kind,
      u: data.userId,
      a: Math.round(data.amount * 100),
      e: Math.floor(now / 1000) + VALID_DAYS * 24 * 60 * 60,
    }),
  ).toString("base64url");
  return `${payload}.${sign(payload, key)}`;
};

/** Confere o token. Devolve os dados, "expired" ou null se for inválido. */
export const readPixLink = (
  token: string | undefined | null,
  now = Date.now(),
): PixLinkData | "expired" | null => {
  const key = secret();
  if (!key || !token || token.length > 600) return null;
  const [payload, signature, extra] = String(token).split(".");
  if (!payload || !signature || extra !== undefined) return null;
  const expected = Buffer.from(sign(payload, key));
  const given = Buffer.from(signature);
  if (expected.length != given.length || !timingSafeEqual(expected, given)) return null;
  let data: { k?: unknown; u?: unknown; a?: unknown; e?: unknown };
  try {
    data = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
  } catch {
    return null;
  }
  if (data.k !== "MP" && data.k !== "FACCA") return null;
  if (typeof data.u != "string" || !data.u) return null;
  if (typeof data.a != "number" || !Number.isInteger(data.a) || data.a <= 0) return null;
  if (typeof data.e != "number") return null;
  if (data.e * 1000 < now) return "expired";
  return { kind: data.k, userId: data.u, amount: data.a / 100 };
};
