import { describe, expect, it } from "vitest";
import { db } from "@/lib/prisma";
import { loginAs } from "./session";
import { createUser } from "./factories";
import {
  deleteFaccaPause,
  endFaccaPause,
  getFaccaPauses,
  getMyOpenPause,
  returnFromMyPause,
  startFaccaPause,
} from "@/app/utils/db/facca/pauses";
import {
  createFaccaExtra,
  createFaccaExtrasFromText,
  deleteFaccaExtra,
  getFaccaExtras,
} from "@/app/utils/db/facca/extras";
import { createFaccaMembers, updateFaccaMember } from "@/app/utils/db/facca/members";
import { applyOpeningBalances } from "@/app/utils/db/facca/opening";
import { getFaccaOverview } from "@/app/utils/db/facca/overview";
import { todayInBrazil } from "@/lib/faccaFees";

const setup = async () => {
  const manager = await createUser({ role: "MASTER" });
  const user = await createUser();
  loginAs(manager.id);
  await createFaccaMembers("ANA\nBRUNO", "2020-01");
  const ana = await db.faccaMember.findUniqueOrThrow({ where: { name: "ANA" } });
  const bruno = await db.faccaMember.findUniqueOrThrow({ where: { name: "BRUNO" } });
  await updateFaccaMember(ana.id, { name: "ANA", activeFrom: "2020-01", activeUntil: "", userId: user.id });
  return { manager, user, ana, bruno };
};

describe("FACCA: afastamento longo", () => {
  it("só gerente afasta, encerra e apaga", async () => {
    const { user, ana } = await setup();
    loginAs(user.id);
    expect(await startFaccaPause(ana.id, "2026-01-01")).toMatchObject({ ok: false });
    expect(await getFaccaPauses()).toBeUndefined();
    expect(await endFaccaPause("x")).toMatchObject({ ok: false });
    expect(await deleteFaccaPause("x")).toMatchObject({ ok: false });
  });

  it("enquanto afastado, a mensalidade não conta; ao voltar, volta a contar", async () => {
    const { user, ana } = await setup();
    const t = todayInBrazil();
    await applyOpeningBalances(t.year, [{ name: "ANA", balance: 0, create: false }]);
    expect(await startFaccaPause(ana.id, `${t.year}-01-01`, "licença")).toEqual({ ok: true });
    expect(await startFaccaPause(ana.id, `${t.year}-02-01`)).toMatchObject({ ok: false });

    loginAs(user.id);
    let overview = await getFaccaOverview(t.year);
    expect(overview?.me?.pausedSince).toBe(`${t.year}-01-01`);
    expect(overview?.me?.balance).toBe(0);
    expect(overview?.me?.fees.every((f) => f === null || f === 0)).toBe(true);
    // Aviso com "Voltei" na home do /mp
    expect(await getMyOpenPause()).toEqual({ since: `${t.year}-01-01` });

    expect(await returnFromMyPause()).toEqual({ ok: true });
    expect(await getMyOpenPause()).toBeNull();
    expect(await returnFromMyPause()).toMatchObject({ ok: false });
    overview = await getFaccaOverview(t.year);
    expect(overview?.me?.pausedSince).toBeNull();
    const pause = await db.faccaPause.findFirstOrThrow();
    expect(pause.endDate).not.toBeNull();
  });

  it("quem não está afastado não tem retorno para informar", async () => {
    const { user } = await setup();
    loginAs(user.id);
    expect(await returnFromMyPause()).toMatchObject({ ok: false });
  });

  it("gerente vê, encerra e apaga afastamentos", async () => {
    const { ana } = await setup();
    await startFaccaPause(ana.id, "2026-01-01");
    const [pause] = (await getFaccaPauses())!;
    expect(pause).toMatchObject({ memberName: "ANA", endDate: null });
    expect(await endFaccaPause(pause.id)).toEqual({ ok: true });
    expect((await getFaccaPauses())![0].endDate).not.toBeNull();
    expect(await deleteFaccaPause(pause.id)).toEqual({ ok: true });
    expect(await db.faccaPause.count()).toBe(0);
  });
});

describe("FACCA: extras", () => {
  it("só gerente lança e apaga extras", async () => {
    const { user, ana } = await setup();
    loginAs(user.id);
    expect(await createFaccaExtra(ana.id, 10)).toMatchObject({ ok: false });
    expect(await createFaccaExtrasFromText("ANA; 10")).toMatchObject({ ok: false });
    expect(await getFaccaExtras()).toBeUndefined();
    expect(await deleteFaccaExtra("x")).toMatchObject({ ok: false });
    expect(await db.faccaExtra.count()).toBe(0);
  });

  it("créditos somam e débitos tiram do saldo", async () => {
    const { user, ana } = await setup();
    const t = todayInBrazil();
    await applyOpeningBalances(t.year + 1, [{ name: "ANA", balance: 0, create: false }]);
    expect(await createFaccaExtra(ana.id, 30, "bolo", `${t.year + 1}-01-01`)).toEqual({ ok: true });
    expect(await createFaccaExtra(ana.id, -12.5, "copo", `${t.year + 1}-01-02`)).toEqual({ ok: true });
    expect(await createFaccaExtra(ana.id, 0)).toMatchObject({ ok: false });
    loginAs(user.id);
    const overview = await getFaccaOverview(t.year + 1);
    expect(overview?.me?.balance).toBe(17.5);
    expect(overview?.me?.extras.map((e) => e.value).sort()).toEqual([-12.5, 30]);
  });

  it("lança vários colados, ou nenhum se alguma linha estiver errada", async () => {
    await setup();
    expect(await createFaccaExtrasFromText("ana; 20; bolo\nBRUNO;-15;copo")).toEqual({
      ok: true,
      created: 2,
    });
    expect(await createFaccaExtrasFromText("ANA; 5\nNINGUEM; 3")).toMatchObject({ ok: false });
    expect(await createFaccaExtrasFromText("ANA; abc")).toMatchObject({ ok: false });
    const extras = (await getFaccaExtras())!;
    expect(extras.map((e) => [e.memberName, e.value]).sort()).toEqual([
      ["ANA", 20],
      ["BRUNO", -15],
    ]);
    expect(await deleteFaccaExtra(extras[0].id)).toEqual({ ok: true });
    expect(await db.faccaExtra.count()).toBe(1);
  });
});
