import { describe, expect, it } from "vitest";
import {
  parseNubankCsv,
  payerFromDescription,
  splitCsvLine,
} from "@/lib/nubankStatement";

// Extrato de exemplo, com nomes inventados
const csv = [
  "Data,Valor,Identificador,Descrição",
  '01/03/2027,50.00,abc-1,"Transferência recebida pelo Pix - FULANO DE TAL - •••.123.456-•• - BANCO X"',
  "02/03/2027,-26.39,abc-2,Compra no débito - MERCADO",
  "03/03/2027,33.33,abc-3,Transferência recebida pelo Pix - BELTRANA SOUZA - •••.987.654-••",
  "04/03/2027,10.00,,Depósito sem nome",
  "linha estranha",
].join("\n");

describe("extrato do Nubank", () => {
  it("separa células com aspas", () => {
    expect(splitCsvLine('a,"b, c",d')).toEqual(["a", "b, c", "d"]);
    expect(splitCsvLine('"x ""y"""')).toEqual(['x "y"']);
  });

  it("pega o nome depois do primeiro traço, como o facca_script", () => {
    expect(payerFromDescription("Pix - FULANO  DE TAL - CPF")).toBe("FULANO DE TAL");
    expect(payerFromDescription("Depósito sem nome")).toBeNull();
  });

  it("lê data, valor, identificador e quem pagou", () => {
    const result = parseNubankCsv(csv);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.entries).toHaveLength(4);
    expect(result.entries[0]).toEqual({
      date: "2027-03-01",
      value: 50,
      externalId: "nubank:abc-1",
      description:
        "Transferência recebida pelo Pix - FULANO DE TAL - •••.123.456-•• - BANCO X",
      payerName: "FULANO DE TAL",
    });
    expect(result.entries[1].value).toBe(-26.39);
    // sem identificador: monta um a partir da linha
    expect(result.entries[3].externalId).toBe("nubank:2027-03-04|10|Depósito sem nome");
  });

  it("recusa arquivo vazio ou de outro formato", () => {
    expect(parseNubankCsv("")).toMatchObject({ ok: false });
    expect(parseNubankCsv("a,b,c\n1,2,3")).toMatchObject({ ok: false });
  });
});
