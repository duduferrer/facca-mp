import { describe, expect, it } from "vitest";
import { db } from "@/lib/prisma";
import { loginAs } from "./session";
import { createUser } from "./factories";
import { getMyStatement } from "@/app/utils/db/myStatement";

const day = (iso: string) => new Date(`${iso}T00:00:00Z`);

describe("extrato do perfil", () => {
  it("separa MP, FACCA e pago para outra pessoa, do mais recente ao mais antigo", async () => {
    const manager = await createUser({ role: "MASTER" });
    const ana = await createUser({ name: "Ana" });
    const member = await db.faccaMember.create({
      data: { name: "ANA", activeFrom: day("2026-01-01"), userId: ana.id },
    });
    await db.financialOperation.create({
      data: {
        type: "REFUND",
        value: 30,
        observation: "Extrato: 10/12/2026 | ANA | 30,00",
        userID: ana.id,
        transactionBy: manager.id,
      },
    });
    await db.financialOperation.create({
      data: {
        type: "PAYMENT",
        value: 10,
        observation: "Pago para Bia",
        userID: ana.id,
        transactionBy: manager.id,
      },
    });
    await db.faccaPayment.create({
      data: { memberId: member.id, date: day("2026-01-05"), value: 50, createdById: manager.id },
    });
    await db.faccaExtra.createMany({
      data: [
        {
          memberId: member.id,
          type: "DEBIT",
          value: 20,
          description: "Pago para CADU",
          date: day("2026-02-01"),
          createdById: manager.id,
        },
        // Outros extras ficam só na página da FACCA
        {
          memberId: member.id,
          type: "CREDIT",
          value: 5,
          description: "Reembolso: copos",
          date: day("2026-02-02"),
          createdById: manager.id,
        },
      ],
    });

    loginAs(ana.id);
    const rows = (await getMyStatement())!;
    expect(rows.map((r) => [r.kind, r.direction, r.value, r.description])).toEqual([
      ["OTHER", "out", 10, "Pago para Bia"],
      ["MP", "in", 30, "Pix recebido"],
      ["OTHER", "out", 20, "Pago para CADU (FACCA)"],
      ["FACCA", "in", 50, "Pagamento da FACCA"],
    ]);
  });

  it("sem acesso à FACCA mostra só o MP; sem login, nada", async () => {
    expect(await getMyStatement()).toBeNull();
    await db.appSetting.deleteMany({ where: { key: "betaOpen" } }); // FACCA ainda em beta
    const manager = await createUser({ role: "MASTER" });
    const bia = await createUser({ name: "Bia" });
    const member = await db.faccaMember.create({
      data: { name: "BIA", activeFrom: day("2026-01-01"), userId: bia.id },
    });
    await db.faccaPayment.create({
      data: { memberId: member.id, date: day("2026-01-05"), value: 50, createdById: manager.id },
    });
    loginAs(bia.id);
    expect(await getMyStatement()).toEqual([]);
  });
});
