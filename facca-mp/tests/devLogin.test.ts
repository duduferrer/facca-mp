import { randomUUID } from "crypto";
import { afterEach, describe, expect, it, vi } from "vitest";
import { db } from "@/lib/prisma";
import { devLoginAuthorize, isDevLoginEnabled } from "@/lib/devLogin";

const setEnv = (env: Record<string, string | undefined>) => {
  for (const [key, value] of Object.entries(env)) {
    if (value === undefined) vi.stubEnv(key, undefined as unknown as string);
    else vi.stubEnv(key, value);
  }
};

afterEach(() => {
  vi.unstubAllEnvs();
});

// Senha gerada a cada execução, só para os testes
const TEST_KEY = randomUUID();
const ON = { DEV_LOGIN_ENABLED: "true", DEV_LOGIN_PASSWORD: TEST_KEY };

describe("quando o login de teste liga", () => {
  it("nunca em produção, mesmo com a flag", () => {
    setEnv({ ...ON, VERCEL_ENV: "production", NODE_ENV: "production" });
    expect(isDevLoginEnabled()).toBe(false);
    setEnv({ ...ON, VERCEL_ENV: "production", NODE_ENV: "development" });
    expect(isDevLoginEnabled()).toBe(false);
  });

  it("fora da Vercel, só com npm run dev", () => {
    setEnv({ ...ON, VERCEL_ENV: undefined, NODE_ENV: "production" });
    expect(isDevLoginEnabled()).toBe(false);
    setEnv({ ...ON, VERCEL_ENV: undefined, NODE_ENV: "development" });
    expect(isDevLoginEnabled()).toBe(true);
  });

  it("na prévia da Vercel, com a flag e a senha", () => {
    setEnv({ ...ON, VERCEL_ENV: "preview" });
    expect(isDevLoginEnabled()).toBe(true);
  });

  it("desligado sem a flag, sem a senha ou com ambiente desconhecido", () => {
    setEnv({ ...ON, DEV_LOGIN_ENABLED: "false", VERCEL_ENV: "preview" });
    expect(isDevLoginEnabled()).toBe(false);
    setEnv({ ...ON, DEV_LOGIN_PASSWORD: "", VERCEL_ENV: "preview" });
    expect(isDevLoginEnabled()).toBe(false);
    setEnv({ ...ON, VERCEL_ENV: "outro" });
    expect(isDevLoginEnabled()).toBe(false);
  });
});

describe("entrar com o login de teste", () => {
  it("entra como usuário comum ou como gerente", async () => {
    setEnv({ ...ON, VERCEL_ENV: "preview" });
    const user = await devLoginAuthorize({ role: "usuario", password: TEST_KEY });
    const manager = await devLoginAuthorize({ role: "gerente", password: TEST_KEY });
    expect(user?.role).toBe("USER");
    expect(manager?.role).toBe("MASTER");
    // entrar de novo usa a mesma conta
    const again = await devLoginAuthorize({ role: "gerente", password: TEST_KEY });
    expect(again?.id).toBe(manager?.id);
    expect(await db.user.count()).toBe(2);
  });

  it("senha errada não entra", async () => {
    setEnv({ ...ON, VERCEL_ENV: "preview" });
    expect(await devLoginAuthorize({ role: "gerente", password: "errada" })).toBeNull();
    expect(await devLoginAuthorize(undefined)).toBeNull();
    expect(await db.user.count()).toBe(0);
  });

  it("em produção não entra nem com a senha certa", async () => {
    setEnv({ ...ON, VERCEL_ENV: "production" });
    expect(await devLoginAuthorize({ role: "gerente", password: TEST_KEY })).toBeNull();
    expect(await db.user.count()).toBe(0);
  });
});
