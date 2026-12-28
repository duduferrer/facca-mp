import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const sendNotification = vi.fn();
vi.mock("web-push", () => ({
  default: { setVapidDetails: vi.fn(), sendNotification: (...a: unknown[]) => sendNotification(...a) },
}));

import { db } from "@/lib/prisma";
import { loginAs } from "./session";
import { createUser } from "./factories";
import {
  notifyBalances,
  savePushSubscription,
  sendCustomPush,
  setMyNotificationPref,
} from "@/app/utils/db/notifications";
import { notifyManagers } from "@/lib/managerAlerts";
import createFinancialOp from "@/app/utils/db/createFinancialOp";
import { createFaccaPayment } from "@/app/utils/db/facca/payments";
import { createFaccaExtra, createFaccaExtrasFromText } from "@/app/utils/db/facca/extras";
import {
  getMyNotices,
  getMyUnreadNoticeCount,
  markMyNoticesRead,
} from "@/app/utils/db/notices";

const fetchMock = vi.fn();

beforeEach(() => {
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

const noticesOf = (userId: string) =>
  db.notice.findMany({ where: { userId }, orderBy: { createdAt: "asc" } });

describe("avisos da xícara", () => {
  it("avisar todos guarda o aviso de cada um, mesmo com push e email desligados", async () => {
    const boss = await createUser({ name: "Gerente", role: "MASTER", balance: 0 });
    const ana = await createUser({ name: "Ana", balance: -12.5 });
    const bia = await createUser({ name: "Bia", balance: 3 });
    loginAs(ana.id);
    await setMyNotificationPref("emailMp", false);
    await setMyNotificationPref("pushMp", false);

    loginAs(boss.id);
    await notifyBalances("MP", false);
    const [anaNotice] = await noticesOf(ana.id);
    expect(anaNotice).toMatchObject({
      kind: "saldo-mp",
      title: "Marketplace atualizada",
      path: "/pix/mp",
      readAt: null,
    });
    expect(anaNotice.body).toContain("Toque para pagar");
    const [biaNotice] = await noticesOf(bia.id);
    expect(biaNotice).toMatchObject({ path: "/mp" });
    expect(biaNotice.body).not.toContain("pagar");
  });

  it("só quem deve recebe quando é só para quem deve, e o teste não fica guardado", async () => {
    const boss = await createUser({ name: "Gerente", role: "MASTER", balance: 0 });
    const ana = await createUser({ name: "Ana", balance: -2 });
    const bia = await createUser({ name: "Bia", balance: 3 });
    loginAs(boss.id);
    await notifyBalances("MP", true);
    expect(await noticesOf(ana.id)).toHaveLength(1);
    expect(await noticesOf(bia.id)).toHaveLength(0);
    await notifyBalances("MP", true, [bia.id], -10);
    expect(await noticesOf(bia.id)).toHaveLength(0);
  });

  it("mensagem do gerente fica para quem não desligou as mensagens, com ou sem push", async () => {
    const boss = await createUser({ name: "Gerente", role: "MASTER", balance: 0 });
    const ana = await createUser({ name: "Ana" });
    const bia = await createUser({ name: "Bia" });
    const caio = await createUser({ name: "Caio" });
    loginAs(ana.id);
    await savePushSubscription({
      endpoint: "https://push.example.com/1",
      keys: { p256dh: "k", auth: "a" },
    });
    loginAs(bia.id);
    await setMyNotificationPref("pushMessages", false);

    loginAs(boss.id);
    await sendCustomPush({ title: "Café novo", body: "Chegou café.", userIds: [ana.id, bia.id, caio.id] });
    expect(await noticesOf(ana.id)).toMatchObject([
      { kind: "mensagem", title: "Café novo", body: "Chegou café." },
    ]);
    expect(await noticesOf(bia.id)).toHaveLength(0);
    expect(await noticesOf(caio.id)).toHaveLength(1); // sem aparelho, mas vê na xícara
  });

  it("pedido de aprovação fica para todos os gerentes, mesmo sem push", async () => {
    vi.stubEnv("VAPID_PRIVATE_KEY", "");
    const boss = await createUser({ name: "Gerente", role: "MASTER" });
    const ana = await createUser({ name: "Ana" });
    await notifyManagers({ kind: "refund", title: "Reembolso", body: "Ana pediu R$ 5,00", path: "/facca/manager/refunds" });
    expect(await noticesOf(boss.id)).toMatchObject([
      { kind: "aprovacao", title: "Reembolso", path: "/facca/manager/refunds" },
    ]);
    expect(await noticesOf(ana.id)).toHaveLength(0);
  });

  it("conta os não lidos, lista do mais novo ao mais antigo e marca como lidos", async () => {
    const ana = await createUser({ name: "Ana" });
    const bia = await createUser({ name: "Bia" });
    const base = { kind: "mensagem", body: "x", path: "/mp" };
    await db.notice.create({ data: { ...base, userId: ana.id, title: "Antigo", createdAt: new Date("2026-01-01") } });
    await db.notice.create({ data: { ...base, userId: ana.id, title: "Novo", createdAt: new Date("2026-02-01") } });
    await db.notice.create({ data: { ...base, userId: bia.id, title: "Da Bia" } });

    loginAs(ana.id);
    expect(await getMyUnreadNoticeCount()).toBe(2);
    expect((await getMyNotices())?.map((n) => [n.title, n.read])).toEqual([
      ["Novo", false],
      ["Antigo", false],
    ]);
    expect(await markMyNoticesRead()).toEqual({ ok: true });
    expect(await getMyUnreadNoticeCount()).toBe(0);
    expect((await getMyNotices())?.every((n) => n.read)).toBe(true);

    loginAs(bia.id);
    expect(await getMyUnreadNoticeCount()).toBe(1); // não mexeu nos da Bia
  });

  it("sem login ou fora do beta não vê avisos", async () => {
    const ana = await createUser({ name: "Ana" });
    expect(await getMyUnreadNoticeCount()).toBeNull();
    expect(await getMyNotices()).toBeNull();
    await db.appSetting.update({ where: { key: "betaOpen" }, data: { value: "false" } });
    loginAs(ana.id);
    expect(await getMyUnreadNoticeCount()).toBeNull();
    expect(await markMyNoticesRead()).toEqual({ ok: false });
  });
});

describe("aviso de saldo depois de um lançamento do gerente", () => {
  const pushTo = async (userId: string, endpoint: string) => {
    loginAs(userId);
    await savePushSubscription({ endpoint, keys: { p256dh: "k", auth: "a" } });
  };

  it("mexer no saldo do MP manda push e guarda o aviso com o saldo novo", async () => {
    const boss = await createUser({ name: "Gerente", role: "MASTER", balance: 0 });
    const felipe = await createUser({ name: "Felipe", balance: 10 });
    await pushTo(felipe.id, "https://push.example.com/felipe");

    loginAs(boss.id);
    const op = { observation: "", transactionBy: boss.id, userId: felipe.id };
    expect(await createFinancialOp({ ...op, type: "PAYMENT", value: 25 })).toBe(true);
    const [notice] = await noticesOf(felipe.id);
    expect(notice).toMatchObject({ kind: "saldo-mp", title: "Marketplace atualizada", path: "/pix/mp" });
    expect(notice.body).toContain("15,00");
    expect(sendNotification).toHaveBeenCalledTimes(1);
    const payload = JSON.parse(sendNotification.mock.calls[0][1] as string);
    expect(payload).toMatchObject({ title: "Marketplace atualizada" });
    expect(payload.body).toContain("15,00");
    expect(payload.pixUrl).toBeTruthy();

    expect(await createFinancialOp({ ...op, type: "REFUND", value: 40 })).toBe(true);
    const notices = await noticesOf(felipe.id);
    expect(notices).toHaveLength(2);
    expect(notices[1]).toMatchObject({ path: "/mp" });
    expect(notices[1].body).toContain("25,00");
  });

  it("quem desligou \"Saldo alterado pela gerência\" não recebe push, mas o aviso fica na xícara", async () => {
    const boss = await createUser({ name: "Gerente", role: "MASTER", balance: 0 });
    const ana = await createUser({ name: "Ana", balance: 0 });
    await pushTo(ana.id, "https://push.example.com/ana");
    await setMyNotificationPref("pushBalanceChange", false);

    loginAs(boss.id);
    await createFinancialOp({
      userId: ana.id,
      type: "REFUND",
      value: 5,
      observation: "",
      transactionBy: boss.id,
    });
    expect(sendNotification).not.toHaveBeenCalled();
    expect(await noticesOf(ana.id)).toHaveLength(1);
  });

  it("extra e pagamento à mão da FACCA avisam o membro ligado a uma conta", async () => {
    const boss = await createUser({ name: "Gerente", role: "MASTER", balance: 0 });
    const felipe = await createUser({ name: "Felipe" });
    await pushTo(felipe.id, "https://push.example.com/felipe");
    // Começa no futuro para não ter mensalidade: o saldo é só o lançado
    const activeFrom = new Date(Date.UTC(2100, 0, 1));
    const member = await db.faccaMember.create({
      data: { name: "FELIPE DIAS", activeFrom, userId: felipe.id },
    });
    const loose = await db.faccaMember.create({ data: { name: "SEM CONTA", activeFrom } });

    loginAs(boss.id);
    expect(await createFaccaPayment(member.id, "2026-12-27", 30)).toMatchObject({ ok: true });
    expect(await createFaccaExtra(member.id, -50, "Multa")).toEqual({ ok: true });
    const notices = await noticesOf(felipe.id);
    expect(notices.map((n) => [n.kind, n.title, n.path])).toEqual([
      ["saldo-facca", "FACCA atualizada", "/facca"],
      ["saldo-facca", "FACCA atualizada", "/pix/facca"],
    ]);
    expect(notices[0].body).toContain("30,00");
    expect(notices[1].body).toContain("20,00");
    expect(sendNotification).toHaveBeenCalledTimes(2);

    // Em lote: um aviso por membro com conta; o sem conta não quebra nada
    expect(await createFaccaExtrasFromText("FELIPE DIAS; 5; Bônus\nSEM CONTA; 3")).toEqual({
      ok: true,
      created: 2,
    });
    expect(await noticesOf(felipe.id)).toHaveLength(3);
    expect(await db.notice.count({ where: { userId: { not: felipe.id } } })).toBe(0);
    expect(loose.userId).toBeNull();
  });

  it("fora do beta, quem não é gerente não recebe nada", async () => {
    const boss = await createUser({ name: "Gerente", role: "MASTER", balance: 0 });
    const ana = await createUser({ name: "Ana", balance: 0 });
    await db.appSetting.update({ where: { key: "betaOpen" }, data: { value: "false" } });
    loginAs(boss.id);
    await createFinancialOp({
      userId: ana.id,
      type: "REFUND",
      value: 5,
      observation: "",
      transactionBy: boss.id,
    });
    expect(await noticesOf(ana.id)).toHaveLength(0);
  });
});
