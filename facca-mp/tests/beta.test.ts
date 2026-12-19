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
