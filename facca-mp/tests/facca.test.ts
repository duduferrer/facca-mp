import { describe, expect, it } from "vitest";
import { db } from "@/lib/prisma";
import { loginAs } from "./session";
import { createUser } from "./factories";
import { getFaccaOverview } from "@/app/utils/db/facca/overview";
import {
  approveAbsence,
  createAbsence,
  deleteAbsence,
  deleteMyAbsence,
  getAbsences,
  registerMyAbsence,
} from "@/app/utils/db/facca/absences";
import {
  createFaccaMembers,
  deleteFaccaMember,
  getFaccaMembers,
  updateFaccaMember,
} from "@/app/utils/db/facca/members";
import { getMonthlyFees, setMonthlyFees } from "@/app/utils/db/facca/fees";
import { mergeUsers } from "@/app/utils/db/mergeUsers";

const setup = async () => {
  const manager = await createUser({ role: "MASTER" });
  const user = await createUser({ name: "Ana" });
  loginAs(manager.id);
  await createFaccaMembers("ANA\nBRUNO\n", "2026-01");
  const ana = await db.faccaMember.findUniqueOrThrow({ where: { name: "ANA" } });
  await updateFaccaMember(ana.id, {
    name: "ANA",
    activeFrom: "2026-01",
    activeUntil: "",
    userId: user.id,
  });
  loginAs(null);
  return { manager, user, ana };
};

describe("FACCA: membros", () => {
  it("só gerentes cadastram e alteram membros", async () => {
    const user = await createUser();
    loginAs(user.id);
    expect(await createFaccaMembers("ANA", "2027-01")).toMatchObject({ ok: false });
    expect(await getFaccaMembers()).toBeUndefined();
    expect(await deleteFaccaMember("x")).toMatchObject({ ok: false });
    expect(await db.faccaMember.count()).toBe(0);
  });

  it("cria vários de uma vez e ignora nomes repetidos", async () => {
    const manager = await createUser({ role: "MASTER" });
    loginAs(manager.id);
    expect(await createFaccaMembers("ANA\n  bruno \n\nANA", "2027-01")).toEqual({
      ok: true,
      created: 2,
      skipped: [],
    });
    expect(await createFaccaMembers("Ana\nCAIO", "2027-01")).toEqual({
      ok: true,
      created: 1,
      skipped: ["Ana"],
    });
    const members = await getFaccaMembers();
    expect(members?.map((m) => m.name)).toEqual(["ANA", "bruno", "CAIO"]);
    expect(members?.[0].activeFrom).toBe("2027-01");
  });

  it("liga um membro a uma conta, uma conta para um membro só", async () => {
    const { manager, user } = await setup();
    loginAs(manager.id);
    const bruno = await db.faccaMember.findUniqueOrThrow({ where: { name: "BRUNO" } });
    const result = await updateFaccaMember(bruno.id, {
      name: "BRUNO",
      activeFrom: "2026-01",
      activeUntil: "",
      userId: user.id,
    });
    expect(result).toEqual({ ok: false, error: "Essa conta já está ligada a ANA." });
    expect(
      await updateFaccaMember(bruno.id, {
        name: "BRUNO",
        activeFrom: "2026-05",
        activeUntil: "2026-03",
        userId: "",
      }),
    ).toMatchObject({ ok: false });
  });
});

describe("FACCA: afastamentos", () => {
  it("o membro registra o próprio afastamento, que fica esperando o gerente", async () => {
    const { user, ana } = await setup();
    loginAs(user.id);
    expect(await registerMyAbsence("2026-03-01", "2026-03-15", "férias")).toEqual({
      ok: true,
    });
    const absence = await db.faccaAbsence.findFirstOrThrow({ where: { memberId: ana.id } });
    expect(absence.status).toBe("PENDING");
    expect(absence.createdById).toBe(user.id);
  });

  it("quem não está ligado a um membro não registra afastamento", async () => {
    await setup();
    const other = await createUser();
    loginAs(other.id);
    expect(await registerMyAbsence("2026-03-01", "2026-03-15")).toMatchObject({
      ok: false,
    });
    loginAs(null);
    expect(await registerMyAbsence("2026-03-01", "2026-03-15")).toMatchObject({
      ok: false,
    });
    expect(await db.faccaAbsence.count()).toBe(0);
  });

  it("recusa datas inválidas", async () => {
    const { user } = await setup();
    loginAs(user.id);
    expect(await registerMyAbsence("2026-03-01", "2026-03-15")).toEqual({
      ok: false,
      error: "Informe o motivo do afastamento.",
    });
    expect(await registerMyAbsence("2026-03-01", "2026-03-15", "   ")).toMatchObject({
      ok: false,
    });
    expect(await registerMyAbsence("2026-03-15", "2026-03-01")).toMatchObject({ ok: false });
    expect(await registerMyAbsence("2026-02-30", "2026-03-01")).toMatchObject({ ok: false });
    expect(await registerMyAbsence("2026-01-01", "2027-06-01")).toMatchObject({ ok: false });
  });

  it("só desconta da mensalidade depois de aprovado, e a tela do membro não mostra a situação", async () => {
    const { manager, user } = await setup();
    loginAs(user.id);
    await registerMyAbsence("2026-03-01", "2026-03-15", "férias");
    let overview = await getFaccaOverview(2026);
    expect(overview?.me?.fees[2]).toBe(50);
    expect(overview?.me?.absences).toHaveLength(1);
    expect(Object.keys(overview!.me!.absences[0]).sort()).toEqual([
      "beginDate",
      "endDate",
      "id",
      "observation",
    ]);

    loginAs(manager.id);
    const [pending] = (await getAbsences())!;
    expect(pending.approved).toBe(false);
    expect(pending.createdBy).toBe("Ana");
    expect(await approveAbsence(pending.id)).toEqual({ ok: true });

    loginAs(user.id);
    overview = await getFaccaOverview(2026);
    expect(overview?.me?.fees[2]).toBe(25);
  });

  it("só gerentes veem, aprovam e apagam afastamentos de todos", async () => {
    const { user, ana } = await setup();
    loginAs(user.id);
    await registerMyAbsence("2026-03-01", "2026-03-15", "férias");
    const absence = await db.faccaAbsence.findFirstOrThrow();
    expect(await getAbsences()).toBeUndefined();
    expect(await approveAbsence(absence.id)).toMatchObject({ ok: false });
    expect(await deleteAbsence(absence.id)).toMatchObject({ ok: false });
    expect(await createAbsence(ana.id, "2026-04-01", "2026-04-30")).toMatchObject({
      ok: false,
    });
    expect((await db.faccaAbsence.findFirstOrThrow()).status).toBe("PENDING");
  });

  it("afastamento lançado pelo gerente já entra aprovado", async () => {
    const { manager, ana } = await setup();
    loginAs(manager.id);
    expect(await createAbsence(ana.id, "2026-04-01", "2026-04-30")).toEqual({ ok: true });
    const absence = await db.faccaAbsence.findFirstOrThrow();
    expect(absence.status).toBe("APPROVED");
    expect(absence.reviewedById).toBe(manager.id);
  });

  it("o membro apaga só os próprios afastamentos", async () => {
    const { manager, user } = await setup();
    loginAs(manager.id);
    const bruno = await db.faccaMember.findUniqueOrThrow({ where: { name: "BRUNO" } });
    await createAbsence(bruno.id, "2026-04-01", "2026-04-10");
    const brunoAbsence = await db.faccaAbsence.findFirstOrThrow();
    loginAs(user.id);
    expect(await deleteMyAbsence(brunoAbsence.id)).toMatchObject({ ok: false });
    await registerMyAbsence("2026-05-01", "2026-05-02", "consulta");
    const mine = await db.faccaAbsence.findFirstOrThrow({ where: { status: "PENDING" } });
    expect(await deleteMyAbsence(mine.id)).toEqual({ ok: true });
    expect(await db.faccaAbsence.count()).toBe(1);
  });
});

describe("FACCA: mensalidades", () => {
  it("precisa estar logado para ver as mensalidades", async () => {
    await setup();
    expect(await getFaccaOverview(2026)).toBeNull();
  });

  it("usa o valor de cada mês definido pelo gerente", async () => {
    const { manager, user } = await setup();
    loginAs(manager.id);
    const values = Array(12).fill(50);
    values[0] = 60;
    expect(await setMonthlyFees(2026, values)).toEqual({ ok: true });
    expect(await getMonthlyFees(2026)).toEqual(values);
    expect(await getMonthlyFees(2027)).toEqual(Array(12).fill(50));
    loginAs(user.id);
    expect(await setMonthlyFees(2026, Array(12).fill(1))).toMatchObject({ ok: false });
    const overview = await getFaccaOverview(2026);
    expect(overview?.me?.fees[0]).toBe(60);
    expect(overview?.members.map((m) => m.name)).toEqual(["ANA", "BRUNO"]);
    expect(overview?.isManager).toBe(false);
  });

  it("recusa valores inválidos", async () => {
    const manager = await createUser({ role: "MASTER" });
    loginAs(manager.id);
    expect(await setMonthlyFees(2026, [50])).toMatchObject({ ok: false });
    expect(await setMonthlyFees(2026, Array(12).fill(-1))).toMatchObject({ ok: false });
  });
});

describe("FACCA: juntar contas", () => {
  it("o membro ligado à outra conta passa para a conta base", async () => {
    const { manager, user, ana } = await setup();
    const base = await createUser();
    loginAs(manager.id);
    expect(await mergeUsers(base.id, user.id)).toEqual({ ok: true });
    const member = await db.faccaMember.findUniqueOrThrow({ where: { id: ana.id } });
    expect(member.userId).toBe(base.id);
  });
});
