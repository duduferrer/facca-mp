import { describe, expect, it } from "vitest";
import { loginAs } from "./session";
import { createUser } from "./factories";
import getDebtors from "@/app/utils/db/getDebtors";

describe("quem deve (getDebtors)", () => {
  it("lista só saldos negativos, do maior devedor para o menor", async () => {
    const master = await createUser({ role: "MASTER", balance: 5 });
    await createUser({ name: "Ana", balance: -12.5 });
    await createUser({ name: "Bruno", balance: -40 });
    await createUser({ name: "Caio", balance: 0 });
    await createUser({ name: "Duda", balance: 30 });
    loginAs(master.id);
    const debtors = await getDebtors();
    expect(debtors?.map((d) => [d.name, d.debt])).toEqual([
      ["Bruno", 40],
      ["Ana", 12.5],
    ]);
  });

  it("lista vazia quando ninguém deve", async () => {
    const master = await createUser({ role: "MASTER" });
    loginAs(master.id);
    expect(await getDebtors()).toEqual([]);
  });
});
