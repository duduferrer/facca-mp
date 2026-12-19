import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const sendNotification = vi.fn();
vi.mock("web-push", () => ({
  default: { setVapidDetails: vi.fn(), sendNotification: (...a: unknown[]) => sendNotification(...a) },
}));

import { db } from "@/lib/prisma";
import { loginAs } from "./session";
import { createUser } from "./factories";
import {
  getMyNotificationPrefs,
  savePushSubscription,
  disableMyPush,
  setMyNotificationPref,
} from "@/app/utils/db/notifications";
import { requestRefund } from "@/app/utils/db/refunds";
import { requestMyMacDevice } from "@/app/utils/db/macDevices";
import { registerMyAbsence } from "@/app/utils/db/facca/absences";

const sub = (n: number) => ({
  endpoint: `https://push.example.com/${n}`,
  keys: { p256dh: "key" + n, auth: "auth" + n },
});

beforeEach(() => {
  vi.stubEnv("NEXT_PUBLIC_VAPID_PUBLIC_KEY", "pub");
  vi.stubEnv("VAPID_PRIVATE_KEY", "priv");
  vi.stubEnv("VAPID_SUBJECT", "mailto:a@exemplo.com");
  sendNotification.mockReset();
  sendNotification.mockResolvedValue({});
});
afterEach(() => vi.unstubAllEnvs());

const sentTo = () =>
  sendNotification.mock.calls.map(([target, payload]) => ({
    endpoint: target.endpoint as string,
    ...(JSON.parse(payload) as { title: string; body: string; url: string }),
  }));

const setup = async () => {
  const boss = await createUser({ name: "Gerente", role: "MASTER" });
  const other = await createUser({ name: "Outro Gerente", role: "MASTER" });
  const ana = await createUser({ name: "Ana Souza" });
  loginAs(boss.id);
  await savePushSubscription(sub(1));
  loginAs(other.id);
  await savePushSubscription(sub(2)); // tem push, mas não ligou o aviso de gerência
  loginAs(ana.id);
  await savePushSubscription(sub(3));
  return { boss, other, ana };
};

describe("push para gerentes", () => {
  it("começa desligado; só gerente liga", async () => {
    const { boss, ana } = await setup();
    loginAs(boss.id);
    expect(await getMyNotificationPrefs()).toMatchObject({
      isManager: true,
      types: { pushApproveAbsence: false, pushApproveRefund: false, pushApproveMac: false },
    });
    loginAs(ana.id);
    expect(await getMyNotificationPrefs()).toMatchObject({ isManager: false });
    expect(await setMyNotificationPref("pushApproveMac", true)).toEqual({ ok: false, error: "Sem permissão." });

    // Desligado: ninguém recebe
    await requestMyMacDevice("00:11:22:33:44:55", "");
    expect(sendNotification).not.toHaveBeenCalled();
  });

  it("avisa só os gerentes que ligaram: dispositivo, reembolso e afastamento", async () => {
    const { boss, ana } = await setup();
    loginAs(boss.id);
    for (const key of ["pushApproveAbsence", "pushApproveRefund", "pushApproveMac"] as const) {
      expect(await setMyNotificationPref(key, true)).toEqual({ ok: true });
    }
    await db.faccaMember.create({
      data: { name: "ANA SOUZA", activeFrom: new Date("2027-01-01"), userId: ana.id },
    });

    loginAs(ana.id);
    await requestMyMacDevice("00:11:22:33:44:55", "celular");
    await requestRefund(12.5, "Café", "MP");
    await registerMyAbsence("2027-02-01", "2027-02-10", "Férias");

    const sent = sentTo();
    expect(sent.every((s) => s.endpoint == "https://push.example.com/1")).toBe(true);
    expect(sent.map((s) => s.title)).toEqual([
      "Dispositivo para aprovar",
      "Reembolso para aprovar",
      "Afastamento para aprovar",
    ]);
    expect(sent[1].body).toContain("Ana");
    expect(sent[1].url).toMatch(/\/facca\/manager\/refunds$/);
    expect(sent[2].url).toMatch(/\/facca\/manager\/absences$/);
  });

  it("cada gerente escolhe os tipos; sem aparelho ativo não recebe", async () => {
    const { boss, ana } = await setup();
    loginAs(boss.id);
    await setMyNotificationPref("pushApproveRefund", true);
    loginAs(ana.id);
    await requestMyMacDevice("00:11:22:33:44:55", "");
    expect(sendNotification).not.toHaveBeenCalled();
    await requestRefund(3, "Água", "MP");
    expect(sentTo().map((s) => s.title)).toEqual(["Reembolso para aprovar"]);

    loginAs(boss.id);
    await disableMyPush();
    loginAs(ana.id);
    await requestRefund(4, "Pão", "MP");
    expect(sendNotification).toHaveBeenCalledTimes(1);
  });

  it("se o push falhar, o pedido continua valendo", async () => {
    const { boss, ana } = await setup();
    loginAs(boss.id);
    await setMyNotificationPref("pushApproveRefund", true);
    sendNotification.mockRejectedValue(new Error("fora do ar"));
    loginAs(ana.id);
    expect(await requestRefund(5, "Pão", "MP")).toEqual({ ok: true });
    expect(await db.refundRequest.count()).toBe(1);
  });
});
