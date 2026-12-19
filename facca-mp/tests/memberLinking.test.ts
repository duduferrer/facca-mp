import { describe, expect, it } from "vitest";
import { db } from "@/lib/prisma";
import { loginAs } from "./session";
import { createUser } from "./factories";
import { matchReason, suggestMacLinks, suggestMemberLinks } from "@/lib/memberLinking";
import { applyMemberLinks, getMemberLinkSuggestions } from "@/app/utils/db/facca/members";
import { applyMacLinks, getMacLinkSuggestions } from "@/app/utils/db/macDevices";

describe("ligar membros às contas: regras", () => {
  it("casa nome igual, parte do nome e email, ignorando acento e caixa", () => {
    expect(matchReason("FÁBIO SOUZA", { name: "Fabio Souza", email: null })).toBe("nome igual");
    expect(matchReason("FERRER", { name: "Eduardo Ferrer", email: null })).toBe("parte do nome");
    expect(matchReason("DIAS", { name: null, email: "felipe.dias@gmail.com" })).toBe("email");
    expect(matchReason("ANA", { name: "Bia Lima", email: "bia@x.com" })).toBeNull();
    expect(matchReason("DE", { name: "Ana de Souza", email: null })).toBeNull();
  });

  it("só sugere quando o casamento é único nos dois sentidos", () => {
    const result = suggestMemberLinks(
      [
        { id: "m1", name: "FERRER" },
        { id: "m2", name: "SILVA" },
        { id: "m3", name: "BRUNO" },
        { id: "m4", name: "ZÉ" },
      ],
      [
        { id: "u1", name: "Eduardo Ferrer", email: null },
        { id: "u2", name: "Ana Silva", email: null },
        { id: "u3", name: "Caio Silva", email: null },
        { id: "u4", name: "Bruno Lima", email: null },
      ],
    );
    expect(result.sure.map((s) => [s.memberName, s.userId])).toEqual([
      ["FERRER", "u1"],
      ["BRUNO", "u4"],
    ]);
    expect(result.unsure).toEqual(["SILVA"]);
    expect(result.unmatched).toEqual(["ZÉ"]);
  });

  it("conta que bate com dois membros não é ligada a nenhum", () => {
    const result = suggestMemberLinks(
      [
        { id: "m1", name: "FELIPE" },
        { id: "m2", name: "DIAS" },
      ],
      [{ id: "u1", name: "Felipe Dias", email: null }],
    );
    expect(result.sure).toEqual([]);
    expect(result.unsure).toEqual(["FELIPE", "DIAS"]);
  });

  it("MACs: usa a conta que cadastrou, senão o nome", () => {
    const result = suggestMacLinks(
      [
        { key: "n:A", ownerName: "Eduardo Ferrer", devices: 2, userIds: [] },
        { key: "n:B", ownerName: "Celular da Ana", devices: 1, userIds: ["u2"] },
        { key: "n:C", ownerName: "Visitante", devices: 1, userIds: [] },
        { key: "n:D", ownerName: "Silva", devices: 1, userIds: [] },
      ],
      [
        { id: "m1", name: "FERRER", userId: null },
        { id: "m2", name: "ANA", userId: "u2" },
        { id: "m3", name: "JOAO SILVA", userId: null },
        { id: "m4", name: "PEDRO SILVA", userId: null },
      ],
    );
    expect(result.sure.map((s) => [s.ownerName, s.memberName, s.reason])).toEqual([
      ["Eduardo Ferrer", "FERRER", "nome"],
      ["Celular da Ana", "ANA", "conta do site"],
    ]);
    expect(result.unsure).toEqual(["Silva"]);
    expect(result.unmatched).toEqual(["Visitante"]);
  });
});

describe("ligar membros às contas: no banco", () => {
  it("sugere, liga e não liga de novo o que já foi ligado", async () => {
    const boss = await createUser({ name: "Gerente Chefe", role: "MASTER" });
    const felipe = await createUser({ name: "Felipe Dias", email: "fd@x.com" });
    const m = await db.faccaMember.create({
      data: { name: "FELIPE DIAS", activeFrom: new Date("2027-01-01") },
    });
    await db.faccaMember.create({
      data: { name: "SEM CONTA", activeFrom: new Date("2027-01-01") },
    });

    loginAs(felipe.id);
    expect(await getMemberLinkSuggestions()).toBeUndefined();
    expect(await applyMemberLinks([{ memberId: m.id, userId: felipe.id }])).toMatchObject({
      ok: false,
    });

    loginAs(boss.id);
    const s = await getMemberLinkSuggestions();
    expect(s?.sure).toEqual([
      expect.objectContaining({ memberId: m.id, userId: felipe.id, reason: "nome igual" }),
    ]);
    expect(s?.unmatched).toEqual(["SEM CONTA"]);
    expect(await applyMemberLinks([{ memberId: m.id, userId: felipe.id }])).toEqual({
      ok: true,
      linked: 1,
      skipped: 0,
    });
    expect((await db.faccaMember.findUnique({ where: { id: m.id } }))?.userId).toBe(felipe.id);
    expect(await applyMemberLinks([{ memberId: m.id, userId: felipe.id }])).toEqual({
      ok: true,
      linked: 0,
      skipped: 1,
    });
    expect((await getMemberLinkSuggestions())?.sure).toEqual([]);
  });

  it("liga os MACs ao membro e à conta dele", async () => {
    const boss = await createUser({ name: "Gerente Chefe", role: "MASTER" });
    const ana = await createUser({ name: "Ana Lima" });
    const member = await db.faccaMember.create({
      data: { name: "ANA LIMA", activeFrom: new Date("2027-01-01"), userId: ana.id },
    });
    await db.macDevice.createMany({
      data: [
        { ownerName: "Ana Lima", mac: "aa:aa:aa:aa:aa:01", status: "APPROVED" },
        { ownerName: "ana lima", mac: "aa:aa:aa:aa:aa:02", status: "APPROVED" },
      ],
    });
    loginAs(boss.id);
    const s = await getMacLinkSuggestions();
    expect(s?.sure).toEqual([
      expect.objectContaining({ memberId: member.id, devices: 2, reason: "nome" }),
    ]);
    expect(await applyMacLinks([{ key: s!.sure[0].key, memberId: member.id }])).toEqual({
      ok: true,
      linked: 1,
      skipped: 0,
    });
    const devices = await db.macDevice.findMany();
    expect(devices.every((d) => d.memberId == member.id && d.userId == ana.id)).toBe(true);
    expect(devices.every((d) => d.ownerName == "ANA LIMA")).toBe(true);
    expect((await getMacLinkSuggestions())?.sure).toEqual([]);
  });
});
