"use server";
import { db } from "@/lib/prisma";
import { getManager } from "@/lib/auth";
import { applyPayIntent } from "./payIntentsApply";
import { audit, userTarget } from "@/lib/audit";

// Toda linha de extrato lançada fica marcada com este prefixo na observação
// da operação. É assim que o site sabe o que já foi lançado (para não
// lançar duas vezes) e de quem era cada nome do extrato (para sugerir).
const OBS_PREFIX = "Extrato: ";

/** Separa o nome do extrato de uma chave "data | nome | valor". */
const nameFromKey = (key: string) => key.split(" | ")[1]?.trim() ?? "";

export interface StatementUser {
  id: string;
  name: string;
}

/** Usuários para escolher em cada linha do extrato. Só gerentes. */
export const getStatementUsers = async (): Promise<StatementUser[]> => {
  const manager = await getManager();
  if (!manager) return [];
  const users = await db.user.findMany({
    select: { id: true, name: true, email: true },
    orderBy: { name: "asc" },
  });
  return users.map((user) => ({
    id: user.id,
    name: user.name ?? user.email ?? user.id,
  }));
};

export interface StatementStatus {
  /** chaves que já foram lançadas antes -> nome da conta que recebeu */
  imported: Record<string, string>;
  /** nome do extrato -> id do usuário usado da última vez */
  suggestions: Record<string, string>;
}

/**
 * Para as linhas lidas do extrato, diz quais já foram lançadas e sugere o
 * usuário de cada nome, com base nos lançamentos anteriores. Só gerentes.
 */
export const getStatementStatus = async (
  keys: string[],
): Promise<StatementStatus | undefined> => {
  const manager = await getManager();
  if (!manager) return undefined;

  const imported = await db.financialOperation.findMany({
    where: { observation: { in: keys.map((key) => OBS_PREFIX + key) } },
    select: {
      observation: true,
      user: { select: { name: true, email: true } },
    },
  });

  const names = new Set(keys.map(nameFromKey));
  const previous = await db.financialOperation.findMany({
    where: { observation: { startsWith: OBS_PREFIX } },
    orderBy: { timeStamp: "desc" },
    select: { observation: true, userID: true },
  });
  const suggestions: Record<string, string> = {};
  for (const op of previous) {
    const name = nameFromKey(op.observation!.slice(OBS_PREFIX.length));
    // a primeira encontrada é a mais recente
    if (names.has(name) && !(name in suggestions)) {
      suggestions[name] = op.userID;
    }
  }

  return {
    imported: Object.fromEntries(
      imported.map((op) => [
        op.observation!.slice(OBS_PREFIX.length),
        op.user.name ?? op.user.email ?? "conta sem nome",
      ]),
    ),
    suggestions,
  };
};

export interface StatementPayment {
  key: string;
  userId: string;
  value: number;
  // "Pagar para alguém": itens pendentes de quem pagou que recebem baixa
  intentIds?: string[];
}

export interface ImportResult {
  imported: number;
  skipped: number;
  failed: number;
}

/**
 * Lança cada pagamento do extrato como crédito (REFUND) no saldo do usuário
 * escolhido. Linhas já lançadas antes são puladas. Só gerentes.
 */
export const importStatementPayments = async (
  payments: StatementPayment[],
): Promise<ImportResult | undefined> => {
  const manager = await getManager();
  if (!manager) return undefined;

  const result: ImportResult = { imported: 0, skipped: 0, failed: 0 };
  for (const payment of payments) {
    const value = Math.round(Number(payment.value) * 100) / 100;
    if (!payment.key || !payment.userId || !(value > 0) || value > 9999.99) {
      result.failed++;
      continue;
    }
    const observation = OBS_PREFIX + payment.key;
    try {
      const alreadyImported = await db.financialOperation.findFirst({
        where: { observation },
        select: { id: true },
      });
      if (alreadyImported) {
        result.skipped++;
        continue;
      }
      const done: string[] = [];
      await db.$transaction(async (tx) => {
        await tx.financialOperation.create({
          data: {
            type: "REFUND",
            value,
            observation,
            transactionBy: manager.id,
            userID: payment.userId,
          },
        });
        await tx.user.update({
          where: { id: payment.userId },
          data: { balance: { increment: value } },
        });
        const ids = Array.isArray(payment.intentIds) ? payment.intentIds.slice(0, 50) : [];
        for (const intentId of ids) {
          if (await applyPayIntent(tx, String(intentId), { userId: payment.userId }, manager.id)) {
            done.push(String(intentId));
          }
        }
      });
      result.imported++;
      await audit({
        action: "mp.pagamento.importar",
        target: await userTarget(payment.userId),
        details: { valor: value, extrato: payment.key, pagarParaAlguem: done },
      });
    } catch (e) {
      console.error("Nao foi possivel lancar o pagamento " + e);
      result.failed++;
      await audit({
        action: "mp.pagamento.importar",
        target: await userTarget(payment.userId),
        error: e,
        details: { valor: value, extrato: payment.key },
      });
    }
  }
  return result;
};
