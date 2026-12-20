import { describe, expect, it } from "vitest";
import { db } from "@/lib/prisma";
import { loginAs } from "./session";
import { createUser } from "./factories";
import {
  getAbsences,
  importScaleAbsences,
  previewScaleAbsences,
} from "@/app/utils/db/facca/absences";
import { createFaccaMembers } from "@/app/utils/db/facca/members";
import {
  parseScaleLines,
  scaleNameFromObservation,
  scaleObservation,
  scaleRange,
  suggestScaleMembers,
} from "@/lib/scaleAbsences";

const PASTE = `1S GUERRA\t31
2S ISABELLA LOSCHI\t31
SO A. FRANCO\t16
2S LOSCHI\t12
2S GUSMÃO\t9
2S NATHÁLIA BASTOS\t2
linha sem número
`;

describe("afastamentos da escala: leitura e sugestões", () => {
  it("lê nome e dias, com TAB ou espaço", () => {
    const { lines, invalid } = parseScaleLines(PASTE + "3S YAN 10\n");
    expect(lines[0]).toEqual({ scaleName: "1S GUERRA", days: 31 });
    expect(lines[2]).toEqual({ scaleName: "SO A. FRANCO", days: 16 });
    expect(lines.at(-1)).toEqual({ scaleName: "3S YAN", days: 10 });
    expect(invalid).toEqual(["linha sem número"]);
  });

  it("dias 1 a N do mês, no máximo o fim do mês", () => {
    const r = scaleRange(2027, 2, 31);
    expect(r.beginDate.toISOString().slice(0, 10)).toBe("2027-02-01");
    expect(r.endDate.toISOString().slice(0, 10)).toBe("2027-02-28");
  });

  it("guarda e lê o nome da escala na observação", () => {
    const obs = scaleObservation(2026, 12, "2S  GUSMÃO");
    expect(obs).toBe("Escala 12/2026 (2S GUSMÃO)");
    expect(scaleNameFromObservation(obs)).toBe("2S GUSMÃO");
    expect(scaleNameFromObservation("férias")).toBeNull();
  });

  it("sugere só quando tem certeza", () => {
    const members = [
      { id: "g", name: "GUERRA" },
      { id: "il", name: "ISABELLA LOSCHI" },
      { id: "l", name: "LOSCHI" },
      { id: "f", name: "FRANCO" },
      { id: "gu", name: "Gusmao" },
      { id: "s1", name: "SILVA" },
      { id: "s2", name: "SILVA JUNIOR" },
    ];
    const names = ["1S GUERRA", "2S ISABELLA LOSCHI", "2S LOSCHI", "SO A. FRANCO", "2S GUSMÃO", "1S SILVA", "2S PAZ"];
    const s = suggestScaleMembers(names, members);
    expect(s.map((x) => x.memberId)).toEqual(["g", "il", "l", "f", "gu", "s1", null]);
    expect(s[0].reason).toBe("nome igual");
  });

  it("não sugere quando dois membros servem igual", () => {
    const members = [
      { id: "a", name: "ANA PAULA" },
      { id: "b", name: "ANA MARIA" },
    ];
    expect(suggestScaleMembers(["1S ANA"], members)[0].memberId).toBeNull();
  });

  it("o nome da escala guardado vem primeiro", () => {
    const members = [{ id: "x", name: "PEDRO" }, { id: "y", name: "PAZ" }];
    const s = suggestScaleMembers(["2S PAZ"], members, new Map([["2S PAZ", "x"]]));
    expect(s[0]).toEqual({ memberId: "x", reason: "mês anterior" });
  });
});

describe("afastamentos da escala: lançamento", () => {
  it("só gerentes; lança, troca na reimportação e lembra o nome", async () => {
    const manager = await createUser({ role: "MASTER" });
    loginAs(manager.id);
    await createFaccaMembers("GUERRA\nGUSMAO\nPEDRO PAZ\n", "2026-01");
    const ms = await db.faccaMember.findMany();
    const id = (name: string) => ms.find((m) => m.name == name)!.id;

    const preview = (await previewScaleAbsences("1S GUERRA\t31\n2S GUSMÃO\t9\n2S PAZ\t4"))!;
    expect(preview.lines.map((l) => l.memberId)).toEqual([id("GUERRA"), id("GUSMAO"), id("PEDRO PAZ")]);

    const rows = preview.lines.map((l) => ({ scaleName: l.scaleName, days: l.days, memberId: l.memberId! }));
    expect(await importScaleAbsences("2026-12", rows)).toEqual({ ok: true, created: 3, replaced: 0 });
    const all = (await getAbsences())!;
    const gus = all.find((a) => a.memberId == id("GUSMAO"))!;
    expect(gus).toMatchObject({ beginDate: "2026-12-01", endDate: "2026-12-09", approved: true });

    // Reimportar o mesmo mês troca; um lançado à mão continua
    await db.faccaAbsence.create({
      data: {
        memberId: id("GUSMAO"),
        beginDate: new Date("2026-12-20"),
        endDate: new Date("2026-12-22"),
        status: "APPROVED",
        createdById: manager.id,
      },
    });
    expect(
      await importScaleAbsences("2026-12", [{ scaleName: "2S GUSMÃO", days: 10, memberId: id("GUSMAO") }]),
    ).toEqual({ ok: true, created: 1, replaced: 1 });
    expect(await db.faccaAbsence.count({ where: { memberId: id("GUSMAO") } })).toBe(2);

    // Mês seguinte: o nome da escala ligado à mão é lembrado
    await importScaleAbsences("2026-12", [{ scaleName: "3S PEDRINHO", days: 2, memberId: id("PEDRO PAZ") }]);
    const next = (await previewScaleAbsences("3S PEDRINHO\t5"))!;
    expect(next.lines[0]).toMatchObject({ memberId: id("PEDRO PAZ"), reason: "mês anterior" });

    // Membro repetido não passa
    expect(
      await importScaleAbsences("2027-01", [
        { scaleName: "A", days: 1, memberId: id("GUERRA") },
        { scaleName: "B", days: 1, memberId: id("GUERRA") },
      ]),
    ).toMatchObject({ ok: false });

    loginAs(null);
    expect(await previewScaleAbsences("1S GUERRA\t31")).toBeUndefined();
    expect(await importScaleAbsences("2026-12", rows)).toMatchObject({ ok: false });
  });
});
