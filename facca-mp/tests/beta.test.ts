import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/lib/prisma";
import { loginAs } from "./session";
import { createUser } from "./factories";
import {
  getBetaSettings,
  getMyBetaAccess,
  setBetaOpen,
  setUserBetaTester,
} from "@/app/utils/db/beta";
import { requestRefund } from "@/app/utils/db/refunds";
import { requestMyMacDevice, getMyMacDevices } from "@/app/utils/db/macDevices";
import { getDebtorsLists } from "@/app/utils/db/debtorsList";
import { getMyNotificationPrefs } from "@/app/utils/db/notifications";
import { transferBalance } from "@/app/utils/db/transferBalance";

// Aqui o beta começa fechado (o setup dos outros testes deixa aberto).
beforeEach(async () => {
  await db.appSetting.update({ where: { key: "betaOpen" }, data: { value: "false" } });
});

describe("versão beta", () => {
  it("quem não é beta tester não vê nem usa as funções novas", async () => {
    const ana = await createUser({ name: "Ana", balance: 10 });
    loginAs(ana.id);
    expect(await getMyBetaAccess()).toBe(false);
    expect(await requestRefund(5, "Café", "MP")).toMatchObject({ ok: false });
    expect(await requestMyMacDevice("00:11:22:33:44:55", "")).toMatchObject({ ok: false });
    expect(await getMyMacDevices()).toBeNull();
    expect(await getDebtorsLists()).toBeFalsy();
    expect(await getMyNotificationPrefs()).toBeNull();
    expect(await transferBalance("MP", 1)).toMatchObject({ ok: false });
    expect(await db.refundRequest.count()).toBe(0);
  });

  it("gerente sempre vê; beta tester vê; liberar abre para todos", async () => {
    const boss = await createUser({ name: "Gerente", role: "MASTER" });
    const ana = await createUser({ name: "Ana" });
    const bia = await createUser({ name: "Bia" });

    loginAs(boss.id);
    expect(await getMyBetaAccess()).toBe(true);
    expect(await setUserBetaTester(ana.id, true)).toEqual({ ok: true });
    expect((await getBetaSettings())?.testers.map((t) => t.name)).toEqual(["Ana"]);

    loginAs(ana.id);
    expect(await getMyBetaAccess()).toBe(true);
    expect(await requestRefund(5, "Café", "MP")).toEqual({ ok: true });
    loginAs(bia.id);
    expect(await getMyBetaAccess()).toBe(false);

    loginAs(boss.id);
    expect(await setBetaOpen(true)).toEqual({ ok: true });
    expect((await getBetaSettings())?.open).toBe(true);
    loginAs(bia.id);
    expect(await getMyBetaAccess()).toBe(true);
    expect(await requestRefund(3, "Pão", "MP")).toEqual({ ok: true });
  });

  it("só gerente mexe no beta", async () => {
    const ana = await createUser({ name: "Ana" });
    loginAs(ana.id);
    expect(await setBetaOpen(true)).toEqual({ ok: false, error: "Sem permissão." });
    expect(await setUserBetaTester(ana.id, true)).toEqual({ ok: false, error: "Sem permissão." });
    expect(await getBetaSettings()).toBeUndefined();
  });
});

describe("avisar todos com o beta fechado", () => {
  it("só gerentes e beta testers recebem", async () => {
    const { vi } = await import("vitest");
    const fetchMock = vi.fn().mockResolvedValue(new Response("{}", { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    vi.stubEnv("RESEND_API_KEY", "re_test");
    vi.stubEnv("RESEND_FROM", "FACCA <avisos@exemplo.com>");
    vi.stubEnv("NEXT_PUBLIC_PIX_KEY", "mp@exemplo.com");
    vi.stubEnv("NEXT_PUBLIC_PIX_NAME", "Marketplace");
    vi.stubEnv("NEXT_PUBLIC_PIX_CITY", "Belo Horizonte");
    try {
      const boss = await createUser({ name: "Gerente", role: "MASTER", email: "g@x.com", balance: -1 });
      const ana = await createUser({ name: "Ana", email: "ana@x.com", balance: -2 });
      await createUser({ name: "Bia", email: "bia@x.com", balance: -3 });
      loginAs(boss.id);
      await setUserBetaTester(ana.id, true);
      const { notifyBalances } = await import("@/app/utils/db/notifications");
      expect(await notifyBalances("MP", true)).toMatchObject({ ok: true, people: 2, emails: 2 });
      const to = fetchMock.mock.calls.flatMap(([, init]) =>
        (JSON.parse(init.body) as { to: string }[]).map((m) => m.to),
      );
      expect(to.sort()).toEqual(["ana@x.com", "g@x.com"]);
    } finally {
      vi.unstubAllEnvs();
      vi.unstubAllGlobals();
    }
  });
});
