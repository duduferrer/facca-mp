import { describe, expect, it } from "vitest";
import { db } from "@/lib/prisma";
import { loginAs } from "./session";
import { createUser } from "./factories";
import { audit, osFromUserAgent } from "@/lib/audit";
import { getAuditLog } from "@/app/utils/db/auditLog";
import createFinancialOp from "@/app/utils/db/createFinancialOp";
import { transferBalance } from "@/app/utils/db/transferBalance";

describe("registro", () => {
  it("reconhece o sistema pelo navegador", () => {
    expect(osFromUserAgent("Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)")).toBe("iOS");
    expect(osFromUserAgent("Mozilla/5.0 (Linux; Android 14; Pixel 8)")).toBe("Android");
    expect(osFromUserAgent("Mozilla/5.0 (Windows NT 10.0; Win64; x64)")).toBe("Windows");
    expect(osFromUserAgent("Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0)")).toBe("macOS");
    expect(osFromUserAgent("Mozilla/5.0 (X11; Linux x86_64)")).toBe("Linux");
    expect(osFromUserAgent("Wget/1.21")).toBe("Roteador");
    expect(osFromUserAgent(null)).toBeNull();
  });

  it("grava quem fez, quem sofreu e o sistema", async () => {
    const manager = await createUser({ name: "Gerente", role: "MASTER" });
    const ana = await createUser({ name: "Ana", balance: -10 });
    loginAs(manager.id);
    await createFinancialOp({
      userId: ana.id,
      type: "REFUND",
      value: 10,
      observation: "pix",
      transactionBy: manager.id,
    });
    await audit({ action: "teste", userAgent: "Mozilla/5.0 (iPhone)" });
    const [op, test] = await db.auditLog.findMany({ orderBy: { createdAt: "asc" } });
    expect(op).toMatchObject({
      action: "mp.saldo.adicionar",
      actorId: manager.id,
      actorName: "Gerente",
      targetType: "usuario",
      targetId: ana.id,
      targetName: "Ana",
      error: null,
    });
    expect(test.os).toBe("iOS");
  });

  it("grava o erro quando a ação falha", async () => {
    const ana = await createUser({ name: "Ana", balance: 0 });
    loginAs(ana.id);
    // sem membro da FACCA não chega a tentar; com membro e sem saldo, dá erro
    await db.faccaMember.create({
      data: { name: "ANA", activeFrom: new Date("2027-01-01"), userId: ana.id },
    });
    const result = await transferBalance("MP", 5);
    expect(result.ok).toBe(false);
    const log = await db.auditLog.findFirstOrThrow();
    expect(log.action).toBe("transferencia.mp-para-facca");
    expect(log.error).toContain("saldo do MP");
  });

  it("só gerentes leem, com busca e só erros", async () => {
    const manager = await createUser({ name: "Gerente", role: "MASTER" });
    const ana = await createUser({ name: "Ana" });
    await audit({ action: "login", actor: { id: ana.id, name: "Ana" } });
    await audit({ action: "mp.compra", actor: { id: ana.id, name: "Ana" }, error: "falhou" });
    await audit({ action: "login", actor: { id: manager.id, name: "Gerente" } });

    loginAs(ana.id);
    expect(await getAuditLog()).toBeUndefined();
    loginAs(null);
    expect(await getAuditLog()).toBeUndefined();

    loginAs(manager.id);
    const all = await getAuditLog();
    expect(all?.total).toBe(3);
    expect(all?.rows[0].actorName).toBe("Gerente"); // mais novo primeiro
    expect((await getAuditLog(0, "ana"))?.total).toBe(2);
    expect((await getAuditLog(0, "", true))?.rows.map((r) => r.error)).toEqual(["falhou"]);
  });

  it("uma falha ao gravar não quebra a ação", async () => {
    await expect(
      audit({ action: "x".repeat(10), details: { circular: undefined }, actor: null }),
    ).resolves.toBeUndefined();
  });
});
