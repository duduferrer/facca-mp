import { afterAll, beforeEach, vi } from "vitest";
import { getTestDatabaseUrl } from "./testDb";
import { loginAs } from "./session";

process.env.DATABASE_URL = getTestDatabaseUrl();
process.env.NEXT_PUBLIC_DISCOUNT_PERCENTAGE ??= "0.1";

// getServerSession devolve o usuário escolhido com loginAs()
vi.mock("next-auth", async (importOriginal) => {
  const original = await importOriginal<typeof import("next-auth")>();
  const { session } = await import("./session");
  return {
    ...original,
    getServerSession: vi.fn(async () => session.current),
  };
});

beforeEach(async () => {
  loginAs(null);
  const { resetDb } = await import("./factories");
  await resetDb();
  // Os testes das funções novas rodam com o beta liberado; tests/beta.test.ts
  // testa o beta fechado.
  const { db } = await import("@/lib/prisma");
  await db.appSetting.create({ data: { key: "betaOpen", value: "true" } });
});

afterAll(async () => {
  const { db } = await import("@/lib/prisma");
  await db.$disconnect();
});
