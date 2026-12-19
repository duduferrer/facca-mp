import { describe, expect, it } from "vitest";
import { loginAs } from "./session";
import { createUser } from "./factories";
import createFinancialOp from "@/app/utils/db/createFinancialOp";
import getUserOperations from "@/app/utils/db/getUserOperations";

const credit = (userId: string, value: number, observation: string) =>
  createFinancialOp({ userId, type: "REFUND", value, observation, transactionBy: "" });

describe("extrato de usuário (getUserOperations)", () => {
  it("só gerentes veem", async () => {
    const user = await createUser();
    const admin = await createUser({ role: "ADMIN" });
    loginAs(null);
    expect(await getUserOperations(user.id)).toBeUndefined();
    loginAs(user.id);
    expect(await getUserOperations(user.id)).toBeUndefined();
    loginAs(admin.id);
    expect(await getUserOperations(user.id)).toBeUndefined();
  });

  it("mostra do mais novo para o mais antigo, com saldo e quem lançou", async () => {
    const master = await createUser({ role: "MASTER", name: "Dudu" });
    const user = await createUser();
    loginAs(master.id);
    await credit(user.id, 10, "primeiro");
    await new Promise((resolve) => setTimeout(resolve, 10));
    await createFinancialOp({ userId: user.id, type: "PAYMENT", value: 4, observation: "segundo", transactionBy: "" });

    const result = await getUserOperations(user.id);
    expect(result?.balance).toBe(6);
    expect(result?.operations.map((op) => [op.observation, op.type, op.value])).toEqual([
      ["segundo", "PAYMENT", 4],
      ["primeiro", "REFUND", 10],
    ]);
    expect(result?.operations[0].transactionBy).toBe("Dudu");
    expect(result?.hasMore).toBe(false);
  });

  it("pagina e avisa quando tem mais", async () => {
    const master = await createUser({ role: "MASTER" });
    const user = await createUser();
    loginAs(master.id);
    for (let i = 0; i < 3; i++) await credit(user.id, 1, `op ${i}`);
    const page = await getUserOperations(user.id, 2);
    expect(page?.operations).toHaveLength(2);
    expect(page?.hasMore).toBe(true);
  });

  it("usuário que não existe", async () => {
    const master = await createUser({ role: "MASTER" });
    loginAs(master.id);
    expect(await getUserOperations("nao-existe")).toBeUndefined();
  });
});
