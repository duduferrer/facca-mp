import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { readPixLink, signPixLink } from "@/lib/pixLink";

beforeEach(() => vi.stubEnv("PIX_LINK_SECRET", "segredo-de-teste"));
afterEach(() => vi.unstubAllEnvs());

describe("link assinado do Pix", () => {
  it("guarda área, pessoa e valor", () => {
    const token = signPixLink({ kind: "FACCA", userId: "u1", amount: 37.9 });
    expect(readPixLink(token)).toEqual({ kind: "FACCA", userId: "u1", amount: 37.9 });
  });

  it("recusa link alterado ou assinado com outro segredo", () => {
    const token = signPixLink({ kind: "MP", userId: "u1", amount: 10 })!;
    const [payload, signature] = token.split(".");
    const other = Buffer.from(
      JSON.stringify({ ...JSON.parse(Buffer.from(payload, "base64url").toString()), a: 1 }),
    ).toString("base64url");
    expect(readPixLink(`${other}.${signature}`)).toBeNull();
    // Troca o 1º caractere da assinatura por outro (se já fosse "x", trocar por "x" não mudaria nada)
    const flipped = (signature[0] == "x" ? "y" : "x") + signature.slice(1);
    expect(readPixLink(`${payload}.${flipped}`)).toBeNull();
    expect(readPixLink("lixo")).toBeNull();
    expect(readPixLink(undefined)).toBeNull();
    vi.stubEnv("PIX_LINK_SECRET", "outro");
    expect(readPixLink(token)).toBeNull();
  });

  it("expira depois de 7 dias", () => {
    const now = Date.now();
    const token = signPixLink({ kind: "MP", userId: "u1", amount: 5 }, now);
    expect(readPixLink(token, now + 6 * 86400_000)).toMatchObject({ amount: 5 });
    expect(readPixLink(token, now + 8 * 86400_000)).toBe("expired");
  });

  it("sem segredo não gera link", () => {
    vi.stubEnv("PIX_LINK_SECRET", "");
    vi.stubEnv("NEXTAUTH_SECRET", "");
    vi.stubEnv("JWT_SECRET", "");
    expect(signPixLink({ kind: "MP", userId: "u1", amount: 5 })).toBeNull();
  });
});
