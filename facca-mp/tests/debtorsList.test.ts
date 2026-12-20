import { describe, expect, it } from "vitest";
import { db } from "@/lib/prisma";
import { loginAs } from "./session";
import { createUser } from "./factories";
import { getDebtorsLists, getMyFaccaBalance } from "@/app/utils/db/debtorsList";
import { createFaccaMembers, updateFaccaMember } from "@/app/utils/db/facca/members";
import { applyOpeningBalances } from "@/app/utils/db/facca/opening";

describe("lista de quem deve (para todos)", () => {
  it("precisa estar logado", async () => {
    expect(await getDebtorsLists()).toBeNull();
    expect(await getMyFaccaBalance()).toBeNull();
  });

  it("mostra quem deve na FACCA e no MP, só com nome e valor", async () => {
    const manager = await createUser({ role: "MASTER" });
    const ana = await createUser({ name: "Ana", balance: -12.5 });
    await createUser({ name: "Bia", balance: -40 });
    await createUser({ name: "Caio", balance: 30 });
    loginAs(manager.id);
    const year = new Date().getUTCFullYear() + 1; // ano que ainda não começou
    await createFaccaMembers("ANA\nBRUNO\nCARLA", `${year}-01`);
    await applyOpeningBalances(year, [
      { name: "ANA", balance: -20, create: false },
      { name: "BRUNO", balance: -50, create: false },
      { name: "CARLA", balance: 10, create: false },
    ]);
    const member = await db.faccaMember.findUniqueOrThrow({ where: { name: "ANA" } });
    await updateFaccaMember(member.id, {
      name: "ANA",
      activeFrom: `${year}-01`,
      activeUntil: "",
      userId: ana.id,
    });

    loginAs(ana.id); // usuário comum também vê
    const lists = await getDebtorsLists();
    expect(lists?.facca).toEqual([
      { name: "BRUNO", debt: 50, isMe: false },
      { name: "ANA", debt: 20, isMe: true },
    ]);
    expect(lists?.mp).toEqual([
      { name: "Bia", debt: 40, isMe: false },
      { name: "Ana", debt: 12.5, isMe: true },
    ]);
    expect(JSON.stringify(lists)).not.toContain("@");
    // A FACCA mudou com o saldo inicial; no MP ainda não houve compra nem lançamento
    expect(Date.now() - Date.parse(lists!.faccaUpdatedAt!)).toBeLessThan(60_000);
    expect(lists?.mpUpdatedAt).toBeNull();
    await db.financialOperation.create({
      data: { value: 5, type: "PAYMENT", userID: ana.id, transactionBy: manager.id },
    });
    expect((await getDebtorsLists())?.mpUpdatedAt).not.toBeNull();
    expect(await getMyFaccaBalance()).toBe(-20);
  });

  it("quem não é membro não tem saldo da FACCA", async () => {
    const user = await createUser();
    loginAs(user.id);
    expect(await getMyFaccaBalance()).toBeNull();
  });
});
