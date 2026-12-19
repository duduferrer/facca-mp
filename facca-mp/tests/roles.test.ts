import { describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { canManage } from "@/lib/roles";

const token = vi.hoisted(() => ({ current: null as null | { role: string } }));
vi.mock("next-auth/jwt", () => ({
  getToken: vi.fn(async () => token.current),
}));

import { middleware } from "@/middleware";

const visit = async (path: string, role: string | null) => {
  token.current = role ? { role } : null;
  const res = await middleware(new NextRequest(`http://localhost${path}`));
  const location = res.headers.get("location");
  return location ? new URL(location).pathname : "ok";
};

describe("canManage", () => {
  it("só MASTER é gerente", () => {
    expect(canManage("MASTER")).toBe(true);
    expect(canManage("ADMIN")).toBe(false);
    expect(canManage("USER")).toBe(false);
    expect(canManage(undefined)).toBe(false);
    expect(canManage("QUALQUER")).toBe(false);
  });
});

describe("middleware", () => {
  it("sem login, manda para a página inicial", async () => {
    expect(await visit("/manager", null)).toBe("/");
    expect(await visit("/profile", null)).toBe("/");
    expect(await visit("/purchases", null)).toBe("/");
  });

  it("usuário logado abre perfil e compras", async () => {
    expect(await visit("/profile", "USER")).toBe("ok");
    expect(await visit("/purchases", "USER")).toBe("ok");
  });

  it("USER e ADMIN não abrem as páginas de gerente", async () => {
    for (const path of [
      "/manager",
      "/manager/users",
      "/manager/products",
      "/manager/purchases",
      "/manager/balance",
      "/manager/debts",
      "/manager/import",
      "/manager/merge",
      "/manager/statements",
    ]) {
      expect(await visit(path, "USER")).toBe("/");
      expect(await visit(path, "ADMIN")).toBe("/");
    }
  });

  it("MASTER abre as páginas de gerente", async () => {
    expect(await visit("/manager", "MASTER")).toBe("ok");
    expect(await visit("/manager/merge", "MASTER")).toBe("ok");
  });
});
