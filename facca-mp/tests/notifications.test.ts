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
  getMyPix,
  notifyBalances,
  savePushSubscription,
  setMyNotificationPrefs,
} from "@/app/utils/db/notifications";

const sub = (n: number) => ({
  endpoint: `https://push.example.com/${n}`,
  keys: { p256dh: "key" + n, auth: "auth" + n },
});

const fetchMock = vi.fn();

beforeEach(() => {
  vi.stubEnv("RESEND_API_KEY", "re_test");
  vi.stubEnv("RESEND_FROM", "FACCA <avisos@exemplo.com>");
  vi.stubEnv("NEXT_PUBLIC_VAPID_PUBLIC_KEY", "pub");
  vi.stubEnv("VAPID_PRIVATE_KEY", "priv");
  vi.stubEnv("VAPID_SUBJECT", "mailto:a@exemplo.com");
  vi.stubEnv("NEXT_PUBLIC_PIX_KEY", "mp@exemplo.com");
  vi.stubEnv("NEXT_PUBLIC_PIX_NAME", "Marketplace");
  vi.stubEnv("NEXT_PUBLIC_PIX_CITY", "Belo Horizonte");
  fetchMock.mockReset();
  fetchMock.mockResolvedValue(new Response("{}", { status: 200 }));
  vi.stubGlobal("fetch", fetchMock);
  sendNotification.mockReset();
  sendNotification.mockResolvedValue({});
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

const sentEmails = () =>
  fetchMock.mock.calls.flatMap(([, init]) => JSON.parse(init.body) as { to: string; text: string }[]);

describe("preferências de aviso", () => {
  it("vêm ligadas por padrão e a pessoa pode desligar", async () => {
    const ana = await createUser({ name: "Ana" });
    loginAs(ana.id);
    expect(await getMyNotificationPrefs()).toMatchObject({ email: true, push: true, pushDevices: 0 });

    expect(await savePushSubscription(sub(1))).toEqual({ ok: true });
    expect((await getMyNotificationPrefs())?.pushDevices).toBe(1);

    await setMyNotificationPrefs({ email: false, push: false });
    expect(await getMyNotificationPrefs()).toMatchObject({ email: false, push: false, pushDevices: 0 });
  });

  it("recusa inscrição inválida e quem não está logado", async () => {
    const ana = await createUser({ name: "Ana" });
    loginAs(ana.id);
    expect(
      await savePushSubscription({ endpoint: "http://x", keys: { p256dh: "a", auth: "b" } }),
    ).toMatchObject({ ok: false });
    loginAs(null);
    expect(await savePushSubscription(sub(1))).toMatchObject({ ok: false });
    expect(await getMyNotificationPrefs()).toBeNull();
  });
});

describe("avisar todos", () => {
  it("só gerente pode avisar", async () => {
    const ana = await createUser({ name: "Ana" });
    loginAs(ana.id);
    expect(await notifyBalances("MP", true)).toEqual({ ok: false, error: "Sem permissão." });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("MP: manda email e push só para quem deve, com o Pix", async () => {
    const boss = await createUser({ name: "Gerente", role: "MASTER", balance: 0 });
    const ana = await createUser({ name: "Ana Souza", email: "ana@x.com", balance: -12.5 });
    await createUser({ name: "Bia", email: "bia@x.com", balance: 3 });
    const caio = await createUser({ name: "Caio", email: "caio@x.com", balance: -4 });
    await db.user.update({ where: { id: caio.id }, data: { notifyEmail: false } });
    loginAs(ana.id);
    await savePushSubscription(sub(1));

    loginAs(boss.id);
    const result = await notifyBalances("MP", true);
    expect(result).toMatchObject({ ok: true, people: 2, emails: 1, pushes: 1, warnings: [] });
    const emails = sentEmails();
    expect(emails.map((e) => e.to)).toEqual(["ana@x.com"]);
    expect(emails[0].text).toContain("Ana");
    expect(emails[0].text).toContain("000201"); // Pix copia e cola
    const [target, payload] = sendNotification.mock.calls[0];
    expect(target.endpoint).toBe("https://push.example.com/1");
    expect(JSON.parse(payload).pixUrl).toMatch(/\/pix\/mp$/);
  });

  it("com todos marcados avisa também quem não deve, sem Pix", async () => {
    const boss = await createUser({ name: "Gerente", role: "MASTER", email: "g@x.com", balance: 0 });
    await createUser({ name: "Bia", email: "bia@x.com", balance: 3 });
    loginAs(boss.id);
    const result = await notifyBalances("MP", false);
    expect(result).toMatchObject({ ok: true, people: 2, emails: 2 });
    expect(sentEmails().every((e) => !e.text.includes("000201"))).toBe(true);
  });

  it("apaga aparelhos que não existem mais", async () => {
    const boss = await createUser({ name: "Gerente", role: "MASTER", balance: 0 });
    const ana = await createUser({ name: "Ana", balance: -1 });
    loginAs(ana.id);
    await savePushSubscription(sub(1));
    sendNotification.mockRejectedValue(Object.assign(new Error("gone"), { statusCode: 410 }));
    loginAs(boss.id);
    await notifyBalances("MP", true);
    expect(await db.pushSubscription.count()).toBe(0);
  });

  it("sem configuração não envia nada e avisa o gerente", async () => {
    vi.unstubAllEnvs();
    const boss = await createUser({ name: "Gerente", role: "MASTER", balance: 0 });
    await createUser({ name: "Ana", balance: -1 });
    loginAs(boss.id);
    const result = await notifyBalances("MP", true);
    expect(result).toMatchObject({ ok: true, emails: 0, pushes: 0 });
    if (result.ok) expect(result.warnings).toHaveLength(2);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("Pix da página: só para quem deve", async () => {
    const ana = await createUser({ name: "Ana", balance: -7 });
    loginAs(ana.id);
    expect((await getMyPix("MP"))?.pix).toMatch(/^000201/);
    expect(await getMyPix("MP")).toMatchObject({ debt: 7 });
    await db.user.update({ where: { id: ana.id }, data: { balance: 2 } });
    expect(await getMyPix("MP")).toEqual({ pix: null, debt: 0 });
  });
});
