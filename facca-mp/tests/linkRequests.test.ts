import { describe, expect, it } from "vitest";
import { db } from "@/lib/prisma";
import { loginAs } from "./session";
import { createUser } from "./factories";
import { createFaccaMembers, updateFaccaMember } from "@/app/utils/db/facca/members";
import {
  approveLinkRequest,
  cancelMyLinkRequest,
  getLinkRequests,
  getMyFaccaName,
  getMyLinkState,
  rejectLinkRequest,
  requestMemberLink,
} from "@/app/utils/db/facca/linkRequests";

const setup = async () => {
  const boss = await createUser({ name: "Gerente", role: "MASTER" });
  const ana = await createUser({ name: "Ana Souza" });
  const bia = await createUser({ name: "Bia Lima" });
  loginAs(boss.id);
  await createFaccaMembers("ANA\nBIA\nCADU", "2026-01");
  const member = (name: string) => db.faccaMember.findUniqueOrThrow({ where: { name } });
  return { boss, ana, bia, member };
};

describe("pedido para ligar a conta a um nome da FACCA", () => {
  it("a pessoa pede, o gerente aprova e a conta fica ligada", async () => {
    const { boss, ana, member } = await setup();
    const ANA = await member("ANA");
    loginAs(ana.id);
    expect(await getMyFaccaName()).toBeNull();
    let state = await getMyLinkState();
    expect(state?.options.map((o) => o.name)).toEqual(["ANA", "BIA", "CADU"]);
    expect(await requestMemberLink(ANA.id)).toEqual({ ok: true });
    state = await getMyLinkState();
    expect(state?.pending?.memberName).toBe("ANA");

    expect(await getLinkRequests()).toBeUndefined();
    const [request] = await db.faccaLinkRequest.findMany();
    expect(await approveLinkRequest(request.id)).toMatchObject({ ok: false });

    loginAs(boss.id);
    expect((await getLinkRequests())?.[0]).toMatchObject({
      userName: "Ana Souza",
      memberName: "ANA",
      status: "PENDING",
      memberTakenBy: null,
    });
    expect(await approveLinkRequest(request.id)).toEqual({ ok: true });
    expect(await approveLinkRequest(request.id)).toMatchObject({ ok: false });
    expect((await member("ANA")).userId).toBe(ana.id);

    loginAs(ana.id);
    expect(await getMyLinkState()).toMatchObject({ linkedTo: "ANA" });
    expect(await getMyFaccaName()).toBe("ANA");
    expect(await requestMemberLink((await member("BIA")).id)).toMatchObject({ ok: false });
  });

  it("não deixa pedir nome que já tem conta e trava a aprovação se o nome foi ligado depois", async () => {
    const { boss, ana, bia, member } = await setup();
    const BIA = await member("BIA");
    loginAs(ana.id);
    expect(await requestMemberLink(BIA.id)).toEqual({ ok: true });

    // O gerente liga BIA a outra conta antes de olhar o pedido
    loginAs(boss.id);
    await updateFaccaMember(BIA.id, {
      name: "BIA",
      activeFrom: "2026-01",
      activeUntil: "",
      userId: bia.id,
    });
    const [request] = await db.faccaLinkRequest.findMany();
    expect((await getLinkRequests())?.[0].memberTakenBy).toBe("Bia Lima");
    expect(await approveLinkRequest(request.id)).toEqual({
      ok: false,
      error: "BIA já está ligado a outra conta.",
    });
    expect(
      (await db.faccaLinkRequest.findUniqueOrThrow({ where: { id: request.id } })).status,
    ).toBe("PENDING");

    loginAs(ana.id);
    expect((await getMyLinkState())?.options.map((o) => o.name)).toEqual(["ANA", "CADU"]);
    expect(await requestMemberLink(BIA.id)).toEqual({
      ok: false,
      error: "Esse nome já está ligado a outra conta.",
    });
  });

  it("pedido novo troca o anterior; cancelar e recusar", async () => {
    const { boss, ana, bia, member } = await setup();
    const CADU = await member("CADU");
    loginAs(ana.id);
    await requestMemberLink((await member("ANA")).id);
    await requestMemberLink(CADU.id);
    expect(await db.faccaLinkRequest.count()).toBe(1);
    expect(await cancelMyLinkRequest()).toEqual({ ok: true });
    expect(await cancelMyLinkRequest()).toMatchObject({ ok: false });

    await requestMemberLink(CADU.id);
    loginAs(bia.id);
    await requestMemberLink(CADU.id);

    // Aprovar um pedido recusa o outro pelo mesmo nome
    loginAs(boss.id);
    const ofAna = await db.faccaLinkRequest.findFirstOrThrow({ where: { userId: ana.id } });
    expect(await approveLinkRequest(ofAna.id)).toEqual({ ok: true });
    const ofBia = await db.faccaLinkRequest.findFirstOrThrow({ where: { userId: bia.id } });
    expect(ofBia.status).toBe("REJECTED");
    expect(await rejectLinkRequest(ofBia.id)).toMatchObject({ ok: false });

    loginAs(bia.id);
    expect(await getMyLinkState()).toMatchObject({
      pending: null,
      rejected: { memberName: "CADU" },
    });
  });
});
