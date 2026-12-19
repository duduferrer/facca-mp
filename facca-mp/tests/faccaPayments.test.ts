import { describe, expect, it } from "vitest";
import { db } from "@/lib/prisma";
import { loginAs } from "./session";
import { createUser } from "./factories";
import {
  createFaccaPayment,
  deleteFaccaPayment,
  getFaccaPayments,
  importFaccaPayments,
  previewFaccaStatement,
} from "@/app/utils/db/facca/payments";
import { createFaccaMembers, updateFaccaMember } from "@/app/utils/db/facca/members";
import { applyOpeningBalances } from "@/app/utils/db/facca/opening";
import { getFaccaOverview } from "@/app/utils/db/facca/overview";
import { StatementEntry } from "@/lib/nubankStatement";
import { todayInBrazil } from "@/lib/faccaFees";

const entry = (id: string, payerName: string | null, value = 50): StatementEntry => ({
  date: "2026-03-05",
  value,
  externalId: `nubank:${id}`,
  description: `Pix - ${payerName ?? ""}`,
  payerName,
});

const setup = async () => {
  const manager = await createUser({ role: "MASTER" });
  const user = await createUser({ name: "Ana Paula Souza" });
  loginAs(manager.id);
  await createFaccaMembers("ANA\nBRUNO", "2026-01");
  const ana = await db.faccaMember.findUniqueOrThrow({ where: { name: "ANA" } });
  const bruno = await db.faccaMember.findUniqueOrThrow({ where: { name: "BRUNO" } });
  await updateFaccaMember(ana.id, {
    name: "ANA",
    activeFrom: "2026-01",
    activeUntil: "",
    userId: user.id,
  });
  return { manager, user, ana, bruno };
};

describe("FACCA: pagamentos", () => {
  it("só gerentes importam, lançam, veem e apagam pagamentos", async () => {
    const { user, ana } = await setup();
    loginAs(user.id);
    expect(await previewFaccaStatement([entry("1", "ANA")])).toBeUndefined();
    expect(
      await importFaccaPayments([{ ...entry("1", "ANA"), memberId: ana.id }]),
    ).toMatchObject({ ok: false });
    expect(await createFaccaPayment(ana.id, "2026-03-01", 50)).toMatchObject({ ok: false });
    expect(await getFaccaPayments()).toBeUndefined();
    expect(await deleteFaccaPayment("x")).toMatchObject({ ok: false });
    expect(await db.faccaPayment.count()).toBe(0);
  });

  it("sugere o membro pelo nome da conta do site ou pelo nome do membro", async () => {
    const { ana, bruno } = await setup();
    const preview = await previewFaccaStatement([
      entry("1", "ANA PAULA SOUZA"),
      entry("2", "bruno"),
      entry("3", "DESCONHECIDO"),
      entry("4", "ANA", -30), // saída: não aparece
    ]);
    expect(preview?.map((p) => p.suggestedMemberId)).toEqual([ana.id, bruno.id, null]);
  });

  it("lança, lembra quem pagou e não lança duas vezes", async () => {
    const { ana } = await setup();
    expect(
      await importFaccaPayments([{ ...entry("1", "FULANO X"), memberId: ana.id }]),
    ).toEqual({ ok: true, created: 1, skipped: 0 });
    const preview = await previewFaccaStatement([entry("1", "FULANO X"), entry("2", "fulano x")]);
    expect(preview?.[0].imported).toBe("ANA");
    expect(preview?.[1]).toMatchObject({ imported: null, suggestedMemberId: ana.id });
    expect(
      await importFaccaPayments([
        { ...entry("1", "FULANO X"), memberId: ana.id },
        { ...entry("2", "FULANO X"), memberId: ana.id },
      ]),
    ).toEqual({ ok: true, created: 1, skipped: 1 });
    expect(await db.faccaPayment.count()).toBe(2);
  });

  it("recusa pagamento sem membro ou com valor inválido", async () => {
    const { ana } = await setup();
    expect(
      await importFaccaPayments([{ ...entry("1", "X"), memberId: "nao-existe" }]),
    ).toMatchObject({ ok: false });
    expect(
      await importFaccaPayments([{ ...entry("1", "X", -5), memberId: ana.id }]),
    ).toMatchObject({ ok: false });
    expect(await createFaccaPayment(ana.id, "2026-03-01", 0)).toMatchObject({ ok: false });
    expect(await db.faccaPayment.count()).toBe(0);
  });

  it("o saldo soma os pagamentos desde o ano do saldo inicial", async () => {
    const { user, ana } = await setup();
    await applyOpeningBalances(2026, [{ name: "ANA", balance: -20, create: false }]);
    await createFaccaPayment(ana.id, "2025-12-20", 999); // antes do saldo inicial
    await createFaccaPayment(ana.id, "2026-02-10", 120);
    loginAs(user.id);
    const overview = await getFaccaOverview(2026);
    const today = todayInBrazil();
    const months = today.year > 2026 ? 12 : today.month; // meses cobrados
    expect(overview?.me?.balance).toBe(-20 + 120 - 50 * months);
    expect(overview?.me?.payments).toEqual([
      expect.objectContaining({ date: "2026-02-10", value: 120 }),
    ]);
  });

  it("gerente lista e apaga pagamentos", async () => {
    const { ana } = await setup();
    await createFaccaPayment(ana.id, "2026-03-01", 50, "dinheiro");
    const [payment] = (await getFaccaPayments())!;
    expect(payment).toMatchObject({ memberName: "ANA", value: 50, description: "dinheiro" });
    expect(await deleteFaccaPayment(payment.id)).toEqual({ ok: true });
    expect(await db.faccaPayment.count()).toBe(0);
  });
});
