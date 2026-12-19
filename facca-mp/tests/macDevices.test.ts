import { describe, expect, it } from "vitest";
import { db } from "@/lib/prisma";
import { loginAs } from "./session";
import { createUser } from "./factories";
import { buildMacTxt, isRandomMac, normalizeMac, parseMacImport } from "@/lib/mac";
import {
  addMacDevice,
  approveMacDevice,
  deleteMacDevice,
  deleteMacGroup,
  getMacGroups,
  getMacTxt,
  getMyMacDevices,
  importMacDevices,
  rejectMacDevice,
  removeMyMacDevice,
  requestMyMacDevice,
  setMacGroupMember,
} from "@/app/utils/db/macDevices";

// MACs de exemplo (inventados).
const A = "02:00:00:00:00:0a";
const B = "00:11:22:33:44:55";

describe("validação de MAC (como a aba LISTA MAC)", () => {
  it("troca - e . por :, tira espaços e confere o formato", () => {
    expect(normalizeMac("00-11-22-33-44-55")).toBe(B);
    expect(normalizeMac(" 00:11:22:33:44:55 ")).toBe(B);
    expect(normalizeMac("00.11.22.33.44.55")).toBe(B);
    expect(normalizeMac("00 11 22 33 44 55")).toBe(B);
    expect(normalizeMac("AA-BB-CC-DD-EE-FF")).toBe("aa:bb:cc:dd:ee:ff");
    expect(normalizeMac("001122334455")).toBe(B);
    expect(normalizeMac("00-11-22-33-44")).toBeNull();
    expect(normalizeMac("00-11-22-33-44-5G")).toBeNull();
    expect(normalizeMac("")).toBeNull();
  });

  it("identifica MAC privado do celular", () => {
    expect(isRandomMac(A)).toBe(true);
    expect(isRandomMac(B)).toBe(false);
  });

  it("mac.txt: um por linha, sem repetidos", () => {
    expect(buildMacTxt([B, "00-11-22-33-44-55", A, "lixo"])).toBe(`${B}\n${A}\n`);
    expect(buildMacTxt([])).toBe("");
  });

  it("lê linhas coladas das respostas do formulário", () => {
    const rows = parseMacImport(
      "28/12/2022 16:58:26\tANA\t00-11-22-33-44-55\t02:00:00:00:00:0A\t\t\tana@x.com\n" +
        "30/12/2022 15:06:48\tBRUNO\t00-11-22-33-44\n" +
        "linha sem mac",
    );
    expect(rows).toEqual([
      { name: "ANA", macs: [B, A], invalid: [] },
      { name: "BRUNO", macs: [], invalid: ["00-11-22-33-44"] },
    ]);
  });
});

describe("dispositivos da pessoa", () => {
  it("cadastra pendente, não repete e pode remover", async () => {
    const ana = await createUser({ name: "Ana" });
    loginAs(ana.id);
    expect(await requestMyMacDevice("00-11-22-33-44-55", "celular")).toEqual({ ok: true });
    expect(await requestMyMacDevice(B, "")).toMatchObject({ ok: false });
    expect(await requestMyMacDevice("xx", "")).toMatchObject({ ok: false });
    const mine = await getMyMacDevices();
    expect(mine).toMatchObject([{ mac: B, status: "PENDING", label: "celular", ownerName: "Ana" }]);

    const bia = await createUser({ name: "Bia" });
    loginAs(bia.id);
    expect(await requestMyMacDevice(B, "")).toEqual({ ok: false, error: "Esse MAC já está cadastrado." });
    expect(await removeMyMacDevice(mine![0].id)).toMatchObject({ ok: false });

    loginAs(ana.id);
    expect(await removeMyMacDevice(mine![0].id)).toEqual({ ok: true });
    expect(await getMyMacDevices()).toEqual([]);
  });

  it("só gerente aprova; só aprovados vão para o mac.txt; recusado pode pedir de novo", async () => {
    const boss = await createUser({ name: "Gerente", role: "MASTER" });
    const ana = await createUser({ name: "Ana" });
    loginAs(ana.id);
    await requestMyMacDevice(A, "");
    await requestMyMacDevice(B, "");
    const [da, db_] = (await getMyMacDevices())!;
    expect(await approveMacDevice(da.id)).toEqual({ ok: false, error: "Sem permissão." });
    expect(await getMacTxt()).toBeNull();

    loginAs(boss.id);
    await approveMacDevice(da.id);
    await rejectMacDevice(db_.id);
    expect(await getMacTxt()).toBe(`${A}\n`);

    loginAs(ana.id);
    expect(await requestMyMacDevice(B, "notebook")).toEqual({ ok: true });
    expect((await getMyMacDevices())!.find((d) => d.mac == B)?.status).toBe("PENDING");
  });
});

describe("gerência de MAC", () => {
  it("agrupa pelo membro da FACCA, importa da planilha e exclui MAC ou pessoa", async () => {
    const boss = await createUser({ name: "Gerente", role: "MASTER" });
    const user = await createUser({ name: "Ana Souza" });
    const member = await db.faccaMember.create({
      data: { name: "ANA SOUZA", activeFrom: new Date("2027-01-01"), userId: user.id },
    });
    loginAs(boss.id);

    const imported = await importMacDevices(
      "1/1/2023\tAna Souza\t00-11-22-33-44-55\n" +
        "2/1/2023\tCAIO\t02-00-00-00-00-0A\t00-11-22-33-44-55\t12-34\n",
    );
    expect(imported).toMatchObject({ ok: true, created: 2, duplicates: 1 });
    if (imported.ok) expect(imported.invalid).toEqual([{ name: "CAIO", value: "12-34" }]);

    expect(await addMacDevice({ memberId: member.id, mac: "aa:aa:aa:aa:aa:01", label: "tablet" })).toEqual({ ok: true });
    expect(await addMacDevice({ ownerName: "Caio", mac: "aa:aa:aa:aa:aa:01" })).toMatchObject({ ok: false });

    let data = (await getMacGroups())!;
    expect(data.groups.map((g) => [g.name, g.devices.length])).toEqual([
      ["ANA SOUZA", 2],
      ["CAIO", 1],
    ]);
    // A pessoa ligada ao membro vê os aparelhos importados dela
    loginAs(user.id);
    expect((await getMyMacDevices())!.map((d) => d.mac).sort()).toEqual([B, "aa:aa:aa:aa:aa:01"]);

    loginAs(boss.id);
    const caio = data.groups.find((g) => g.name == "CAIO")!;
    expect(await setMacGroupMember(caio.key, member.id)).toEqual({ ok: true });
    data = (await getMacGroups())!;
    expect(data.groups).toHaveLength(1);

    const ana = data.groups[0];
    expect(await deleteMacDevice(ana.devices[0].id)).toEqual({ ok: true });
    expect((await getMacTxt())!.trim().split("\n")).toHaveLength(2);
    expect(await deleteMacGroup(ana.key)).toMatchObject({ ok: true, deleted: 2 });
    expect(await getMacTxt()).toBe("");
  });

  it("exclui pessoa que não é membro pelo nome", async () => {
    const boss = await createUser({ name: "Gerente", role: "MASTER" });
    loginAs(boss.id);
    await addMacDevice({ ownerName: "Visitante", mac: A });
    await addMacDevice({ ownerName: "visitante ", mac: B });
    const data = (await getMacGroups())!;
    expect(data.groups).toHaveLength(1);
    expect(await deleteMacGroup(data.groups[0].key)).toMatchObject({ ok: true, deleted: 2 });
  });

  it("quem não é gerente não vê nem mexe", async () => {
    const ana = await createUser({ name: "Ana" });
    loginAs(ana.id);
    expect(await getMacGroups()).toBeUndefined();
    expect(await importMacDevices(B)).toMatchObject({ ok: false });
    expect(await addMacDevice({ ownerName: "x", mac: B })).toMatchObject({ ok: false });
    expect(await deleteMacGroup("n:X")).toMatchObject({ ok: false });
  });
});
