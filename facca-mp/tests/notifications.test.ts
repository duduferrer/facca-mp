import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const sendNotification = vi.fn();
vi.mock("web-push", () => ({
  default: { setVapidDetails: vi.fn(), sendNotification: (...a: unknown[]) => sendNotification(...a) },
}));

import { db } from "@/lib/prisma";
import { loginAs } from "./session";
import { createUser } from "./factories";
import { readPixLink } from "@/lib/pixLink";
import {
  getMyNotificationPrefs,
  getMyPix,
  getNotifyCandidates,
  getPushCandidates,
  notifyBalances,
  sendCustomPush,
  savePushSubscription,
  disableMyPush,
  setMyNotificationPref,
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
  vi.stubEnv("PIX_LINK_SECRET", "segredo-de-teste");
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
  it("vêm ligadas por padrão e a pessoa escolhe cada tipo", async () => {
    const ana = await createUser({ name: "Ana" });
    loginAs(ana.id);
    expect(await getMyNotificationPrefs()).toMatchObject({
      push: true,
      pushDevices: 0,
      isManager: false,
      types: {
        emailFacca: true,
        emailMp: true,
        pushFacca: true,
        pushMp: true,
        pushMessages: true,
        pushBalanceChange: true,
        pushApproveAbsence: false,
        pushApproveRefund: false,
        pushApproveMac: false,
      },
    });

    expect(await savePushSubscription(sub(1))).toEqual({ ok: true });
    expect((await getMyNotificationPrefs())?.pushDevices).toBe(1);

    expect(await setMyNotificationPref("emailMp", false)).toEqual({ ok: true });
    expect(await setMyNotificationPref("pushFacca", false)).toEqual({ ok: true });
    expect(await setMyNotificationPref("pushApproveMac", true)).toEqual({ ok: false, error: "Sem permissão." });
    expect(await setMyNotificationPref("role" as never, true)).toMatchObject({ ok: false });
    expect((await getMyNotificationPrefs())?.types).toMatchObject({
      emailFacca: true,
      emailMp: false,
      pushFacca: false,
      pushMp: true,
    });

    await disableMyPush();
    expect(await getMyNotificationPrefs()).toMatchObject({ push: false, pushDevices: 0 });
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
  it("respeita o tipo: sem email do MP, recebe o da FACCA; sem push da FACCA, recebe o do MP", async () => {
    const boss = await createUser({ name: "Gerente", role: "MASTER", balance: 0 });
    const ana = await createUser({ name: "Ana", email: "ana@x.com", balance: -5 });
    loginAs(ana.id);
    await savePushSubscription(sub(1));
    await setMyNotificationPref("emailMp", false);
    await setMyNotificationPref("pushFacca", false);
    loginAs(boss.id);
    expect(await notifyBalances("MP", true)).toMatchObject({ emails: 0, pushes: 1 });
    expect(sendNotification).toHaveBeenCalledTimes(1);
  });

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
    await db.user.update({ where: { id: caio.id }, data: { emailMp: false } });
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
    // "Copiar Pix" abre a página que só copia o Pix, com link assinado
    const pixUrl = new URL(JSON.parse(payload).pixUrl);
    expect(pixUrl.pathname).toBe("/pix/copiar");
    expect(readPixLink(pixUrl.searchParams.get("t"))).toEqual({
      kind: "MP",
      userId: ana.id,
      amount: 12.5,
    });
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

describe("teste de cobrança para pessoas escolhidas", () => {
  it("manda só para quem foi escolhido, devendo ou não", async () => {
    const boss = await createUser({ name: "Gerente", role: "MASTER", email: "g@x.com", balance: 0 });
    const ana = await createUser({ name: "Ana", email: "ana@x.com", balance: -2 });
    await createUser({ name: "Bia", email: "bia@x.com", balance: -3 });
    loginAs(boss.id);
    const candidates = await getNotifyCandidates("MP");
    expect(candidates?.map((c) => c.name)).toEqual(["Ana", "Bia", "Gerente"]);

    expect(await notifyBalances("MP", true, [ana.id, boss.id])).toMatchObject({
      ok: true,
      people: 2,
      emails: 2,
    });
    expect(sentEmails().map((e) => e.to).sort()).toEqual(["ana@x.com", "g@x.com"]);
    expect(await notifyBalances("MP", true, [])).toMatchObject({ ok: false });

    loginAs(ana.id);
    expect(await getNotifyCandidates("MP")).toBeUndefined();
  });
});

describe("teste com saldo informado", () => {
  it("usa o saldo informado e marca push e email com TESTE no início e no fim", async () => {
    const boss = await createUser({ name: "Gerente", role: "MASTER", email: "g@x.com", balance: 0 });
    const ana = await createUser({ name: "Ana", email: "ana@x.com", balance: 7 });
    loginAs(ana.id);
    await savePushSubscription(sub(1));
    loginAs(boss.id);

    expect(await notifyBalances("MP", true, [ana.id], "-25,50")).toMatchObject({
      ok: true,
      people: 1,
      emails: 1,
      pushes: 1,
    });
    const [email] = sentEmails() as unknown as { subject: string; text: string; html: string }[];
    expect(email.subject).toMatch(/^TESTE - .* - TESTE$/);
    expect(email.subject).toContain("-R$\u00a025,50");
    expect(email.text.startsWith("TESTE - ")).toBe(true);
    expect(email.text.endsWith(" - TESTE")).toBe(true);
    expect(email.text).toContain("000201"); // Pix do saldo informado
    const payload = JSON.parse(sendNotification.mock.calls[0][1]);
    expect(payload.title).toBe("TESTE - Marketplace atualizada - TESTE");
    expect(payload.body).toMatch(/^TESTE - Seu saldo é -R\$\s25,50\. .* - TESTE$/);
    expect(readPixLink(new URL(payload.pixUrl).searchParams.get("t"))).toMatchObject({
      amount: 25.5,
    });

    // saldo real continua o mesmo
    expect(Number((await db.user.findUniqueOrThrow({ where: { id: ana.id } })).balance)).toBe(7);
    expect(await notifyBalances("MP", true, [ana.id], "abc")).toEqual({
      ok: false,
      error: "Saldo do teste inválido.",
    });
  });

  it("o aviso normal não leva a marca de teste", async () => {
    const boss = await createUser({ name: "Gerente", role: "MASTER", balance: 0 });
    await createUser({ name: "Ana", email: "ana@x.com", balance: -3 });
    loginAs(boss.id);
    await notifyBalances("MP", true, undefined, "-99");
    const [email] = sentEmails() as unknown as { subject: string; text: string }[];
    expect(email.subject).not.toContain("TESTE");
    expect(email.text).toContain("-R$\u00a03,00");
  });
});

describe("mensagem push do gerente", () => {
  it("manda o texto só para os escolhidos que deixaram as mensagens ligadas", async () => {
    const boss = await createUser({ name: "Gerente", role: "MASTER", balance: 0 });
    const ana = await createUser({ name: "Ana" });
    const bia = await createUser({ name: "Bia" });
    const caio = await createUser({ name: "Caio" });
    loginAs(ana.id);
    await savePushSubscription(sub(1));
    loginAs(bia.id);
    await savePushSubscription(sub(2));
    await setMyNotificationPref("pushMessages", false);
    loginAs(caio.id);
    await savePushSubscription(sub(3));

    loginAs(boss.id);
    const candidates = await getPushCandidates();
    expect(candidates?.find((c) => c.name == "Ana")?.canReceive).toBe(true);
    expect(candidates?.find((c) => c.name == "Bia")?.canReceive).toBe(false);
    expect(candidates?.find((c) => c.name == "Gerente")?.canReceive).toBe(false);

    const result = await sendCustomPush({
      title: "Café novo",
      body: "Chegou café na cozinha.",
      userIds: [ana.id, bia.id],
    });
    expect(result).toEqual({ ok: true, people: 1, skipped: 1, pushes: 1, warnings: [] });
    expect(sendNotification).toHaveBeenCalledTimes(1);
    const [target, payload] = sendNotification.mock.calls[0];
    expect(target.endpoint).toBe("https://push.example.com/1");
    expect(JSON.parse(payload)).toMatchObject({ title: "Café novo", body: "Chegou café na cozinha." });
  });

  it("valida o texto, as pessoas e a permissão", async () => {
    const boss = await createUser({ name: "Gerente", role: "MASTER", balance: 0 });
    const ana = await createUser({ name: "Ana" });
    loginAs(boss.id);
    expect(await sendCustomPush({ title: "", body: "x", userIds: [ana.id] })).toMatchObject({ ok: false });
    expect(await sendCustomPush({ title: "x", body: "", userIds: [ana.id] })).toMatchObject({ ok: false });
    expect(await sendCustomPush({ title: "x".repeat(61), body: "x", userIds: [ana.id] })).toMatchObject({
      ok: false,
    });
    expect(await sendCustomPush({ title: "x", body: "x", userIds: [] })).toMatchObject({ ok: false });

    loginAs(ana.id);
    expect(await sendCustomPush({ title: "x", body: "x", userIds: [ana.id] })).toEqual({
      ok: false,
      error: "Sem permissão.",
    });
    expect(await getPushCandidates()).toBeUndefined();
    expect(sendNotification).not.toHaveBeenCalled();
  });
});
