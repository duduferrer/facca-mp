import { describe, expect, it } from "vitest";
import ExcelJS from "exceljs";
import {
  nameKey,
  parseBalanceRows,
  parsePastedBalances,
  toNumber,
} from "@/lib/faccaSheet";
import { readFaccaXlsx } from "@/lib/readFaccaXlsx";

describe("leitura da planilha da FACCA", () => {
  it("entende valores em reais", () => {
    expect(toNumber(12.5)).toBe(12.5);
    expect(toNumber("-R$ 24,00")).toBe(-24);
    expect(toNumber("R$ 1.234,56")).toBe(1234.56);
    expect(toNumber({ formula: "SUM(A1)", result: -7.5 })).toBe(-7.5);
    expect(toNumber("abc")).toBeNull();
    expect(toNumber("")).toBeNull();
  });

  it("compara nomes sem acento e sem diferenciar maiúsculas", () => {
    expect(nameKey("  joão  da silva ")).toBe("JOAO DA SILVA");
  });

  it("acha a coluna SALDO e os nomes na coluna B", () => {
    const rows = [
      ["ATUALIZADO", "01/12", "JANEIRO"],
      [null, null, "MENS.", "PAG", "SALDO"],
      [null, "FULANO", 50, 40, { formula: "x", result: -10 }],
      [null, "BELTRANA", 50, 60, "R$ 10,00"],
      [null, "", 0, 0, 0],
      [null, "fulano", 1, 1, 99], // repetido: ignora
    ];
    expect(parseBalanceRows(rows)).toEqual({
      ok: true,
      balances: [
        { name: "FULANO", balance: -10 },
        { name: "BELTRANA", balance: 10 },
      ],
    });
    expect(parseBalanceRows([["A", "B"]])).toMatchObject({ ok: false });
  });

  it("lê uma lista colada", () => {
    expect(parsePastedBalances("FULANO\t-R$ 10,00\nBELTRANA;5\nlixo")).toEqual({
      ok: true,
      balances: [
        { name: "FULANO", balance: -10 },
        { name: "BELTRANA", balance: 5 },
      ],
    });
    expect(parsePastedBalances("nada aqui")).toMatchObject({ ok: false });
  });

  it("lê um arquivo .xlsx com fórmulas", async () => {
    const workbook = new ExcelJS.Workbook();
    workbook.addWorksheet("RESUMO").addRow(["outra aba"]);
    const sheet = workbook.addWorksheet("MENSALIDADES");
    sheet.addRow(["ATUALIZADO", "", "JANEIRO"]);
    sheet.addRow(["", "", "MENS.", "PAGO", "DEVIDO", "SALDO"]);
    sheet.addRow(["", "FULANO", 50, 410, 526.67, { formula: "D3-E3", result: -116.67 }]);
    sheet.addRow(["", "BELTRANA", 50, 115, 100, { formula: "D4-E4", result: 15 }]);
    const buffer = await workbook.xlsx.writeBuffer();
    expect(await readFaccaXlsx(buffer as ArrayBuffer)).toEqual({
      ok: true,
      balances: [
        { name: "FULANO", balance: -116.67 },
        { name: "BELTRANA", balance: 15 },
      ],
    });

    const empty = new ExcelJS.Workbook();
    empty.addWorksheet("OUTRA").addRow(["x"]);
    expect(
      await readFaccaXlsx((await empty.xlsx.writeBuffer()) as ArrayBuffer),
    ).toMatchObject({ ok: false });
  });
});
