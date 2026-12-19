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
    expect(await visit("/mp/manager", null)).toBe("/mp");
    expect(await visit("/mp/profile", null)).toBe("/mp");
    expect(await visit("/mp/purchases", null)).toBe("/mp");
  });

  it("usuário logado abre perfil e compras", async () => {
    expect(await visit("/mp/profile", "USER")).toBe("ok");
    expect(await visit("/mp/purchases", "USER")).toBe("ok");
  });

  it("USER e ADMIN não abrem as páginas de gerente", async () => {
    for (const path of [
      "/mp/manager",
      "/mp/manager/users",
      "/mp/manager/products",
      "/mp/manager/purchases",
      "/mp/manager/balance",
      "/mp/manager/debts",
      "/mp/manager/import",
      "/mp/manager/merge",
      "/mp/manager/statements",
      "/facca/manager",
      "/facca/manager/members",
      "/facca/manager/absences",
      "/facca/manager/fees",
      "/facca/manager/opening",
      "/facca/manager/payments",
      "/facca/manager/shopping",
      "/facca/manager/extras",
      "/facca/manager/refunds",
      "/facca/manager/pauses",
    ]) {
      expect(await visit(path, "USER")).toBe("/mp");
      expect(await visit(path, "ADMIN")).toBe("/mp");
    }
  });

  it("MASTER abre as páginas de gerente", async () => {
    expect(await visit("/mp/manager", "MASTER")).toBe("ok");
    expect(await visit("/mp/manager/merge", "MASTER")).toBe("ok");
    expect(await visit("/facca/manager/members", "MASTER")).toBe("ok");
  });
});
