import { describe, expect, it } from "vitest";
import { db } from "@/lib/prisma";
import { loginAs } from "./session";
import { balanceOf, createUser } from "./factories";
import {
  buildRows,
  DEFAULT_COLUMNS,
  guessUser,
  parseCsv,
  parseValue,
} from "@/app/mp/manager/import/ui/parseStatement";
import {
  getStatementStatus,
  importStatementPayments,
} from "@/app/utils/db/statementImport";

const CSV = `\uFEFFSALDO INICIAL,CREDITOS
100,50

Data,Tipo,Nome,Sobrenome,Valor
18/12/2026,Pix,JOAO,DA SILVA,50.00
18/12/2026,Pix,JOAO,DA SILVA,50.00
19/12/2026,Pix,"MARIA, ANA",SOUZA,"1.234,56"
19/12/2026,Saida,LOJA,X,-20.00
`;

describe("leitura do extrato (mesma regra do mp-script)", () => {
  it("pega só as linhas que começam com data", () => {
    const cells = parseCsv(CSV);
    expect(cells).toHaveLength(4);
    expect(cells[0]).toEqual(["18/12/2026", "Pix", "JOAO", "DA SILVA", "50.00"]);
  });

  it("nome = colunas 3 e 4, valor = coluna 5", () => {
    const rows = buildRows(parseCsv(CSV), DEFAULT_COLUMNS);
    expect(rows[0]).toMatchObject({ date: "18/12/2026", name: "JOAO / DA SILVA", value: 50 });
    expect(rows[2]).toMatchObject({ name: "MARIA, ANA / SOUZA", value: 1234.56 });
    expect(rows[3].value).toBe(-20);
  });

  it("linhas iguais no mesmo arquivo recebem chaves diferentes", () => {
    const rows = buildRows(parseCsv(CSV), DEFAULT_COLUMNS);
    expect(rows[0].key).toBe("18/12/2026 | JOAO / DA SILVA | 50.00");
    expect(rows[1].key).toBe("18/12/2026 | JOAO / DA SILVA | 50.00 | #2");
  });

  it("aceita arquivo separado por ponto e vírgula", () => {
    expect(parseCsv("18/12/2026;Pix;A;B;10,00\n")).toEqual([
      ["18/12/2026", "Pix", "A", "B", "10,00"],
    ]);
  });

  it("entende valores em formato brasileiro e americano", () => {
    expect(parseValue("50.00")).toBe(50);
    expect(parseValue("50,00")).toBe(50);
    expect(parseValue("R$ 1.234,56")).toBe(1234.56);
    expect(parseValue("")).toBeNaN();
  });

  it("sugere o usuário quando o primeiro e o último nome batem, ignorando acento", () => {
    const users = [
      { id: "1", name: "João Silva" },
      { id: "2", name: "Maria Souza" },
    ];
    expect(guessUser("JOAO / DA SILVA", users)).toBe("1");
    expect(guessUser("FULANO / DE TAL", users)).toBe("");
  });

  it("não sugere quando dois usuários batem", () => {
    const users = [
      { id: "1", name: "João Silva" },
      { id: "2", name: "João Pedro Silva" },
    ];
    expect(guessUser("JOAO / DA SILVA", users)).toBe("");
  });
});

describe("lançar extrato", () => {
  it("credita o saldo e não lança a mesma linha duas vezes", async () => {
    const master = await createUser({ role: "MASTER" });
    const joao = await createUser({ name: "João Silva", balance: -50 });
    loginAs(master.id);
    const key = "18/12/2026 | JOAO / DA SILVA | 50.00";

    expect(await importStatementPayments([{ key, userId: joao.id, value: 50 }])).toEqual({
      imported: 1,
      skipped: 0,
      failed: 0,
    });
    expect(await balanceOf(joao.id)).toBe(0);

    expect(await importStatementPayments([{ key, userId: joao.id, value: 50 }])).toEqual({
      imported: 0,
      skipped: 1,
      failed: 0,
    });
    expect(await balanceOf(joao.id)).toBe(0);

    const op = await db.financialOperation.findFirstOrThrow();
    expect(op.type).toBe("REFUND");
    expect(op.transactionBy).toBe(master.id);
  });

  it("recusa valor zero, negativo ou sem usuário", async () => {
    const master = await createUser({ role: "MASTER" });
    const user = await createUser();
    loginAs(master.id);
    const result = await importStatementPayments([
      { key: "a", userId: user.id, value: -20 },
      { key: "b", userId: user.id, value: 0 },
      { key: "c", userId: "", value: 10 },
    ]);
    expect(result).toEqual({ imported: 0, skipped: 0, failed: 3 });
    expect(await balanceOf(user.id)).toBe(0);
  });

  it("mostra o que já foi lançado e sugere o usuário pelo último lançamento", async () => {
    const master = await createUser({ role: "MASTER" });
    const joao = await createUser({ name: "Joãozinho" });
    loginAs(master.id);
    await importStatementPayments([
      { key: "18/12/2026 | JOAO / DA SILVA | 50.00", userId: joao.id, value: 50 },
    ]);
    const status = await getStatementStatus([
      "18/12/2026 | JOAO / DA SILVA | 50.00",
      "20/12/2026 | JOAO / DA SILVA | 30.00",
    ]);
    expect(status?.imported).toEqual({
      "18/12/2026 | JOAO / DA SILVA | 50.00": "Joãozinho",
    });
    expect(status?.suggestions["JOAO / DA SILVA"]).toBe(joao.id);
  });
});
