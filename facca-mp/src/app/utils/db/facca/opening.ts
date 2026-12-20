"use server";
import { audit, memberTarget, userTarget } from "@/lib/audit";
import { db } from "@/lib/prisma";
import { getManager } from "@/lib/auth";
import { nameKey, SheetBalance } from "@/lib/faccaSheet";
import { roundMoney } from "@/lib/faccaFees";
import { cleanText } from "./shared";

export interface OpeningMatch {
  name: string; // nome na planilha
  balance: number;
  memberId: string | null; // membro do site com o mesmo nome
  memberName: string | null;
  current: { year: number; value: number } | null; // saldo inicial atual
}

const validYear = (year: number) =>
  Number.isInteger(year) && year >= 2020 && year <= 2100;

/**
 * Confere os saldos lidos da planilha com os membros do site, pelo nome
 * (sem diferenciar maiúsculas e acentos). Só gerentes.
 */
export const matchOpeningBalances = async (
  balances: SheetBalance[],
): Promise<{ matches: OpeningMatch[]; missing: string[] } | undefined> => {
  const manager = await getManager();
  if (!manager || !Array.isArray(balances) || balances.length > 1000) {
    return undefined;
  }
  const members = await db.faccaMember.findMany({ include: { opening: true } });
  const byKey = new Map(members.map((m) => [nameKey(m.name), m]));
  const keys = new Set<string>();
  const matches = balances.map(({ name, balance }) => {
    const member = byKey.get(nameKey(String(name))) ?? null;
    keys.add(nameKey(String(name)));
    return {
      name: String(name),
      balance: Number(balance),
      memberId: member?.id ?? null,
      memberName: member?.name ?? null,
      current: member?.opening
        ? { year: member.opening.year, value: Number(member.opening.value) }
        : null,
    };
  });
  const missing = members
    .filter((m) => !keys.has(nameKey(m.name)))
    .map((m) => m.name)
    .sort((a, b) => a.localeCompare(b, "pt-BR"));
  return { matches, missing };
};

/**
 * Grava o saldo final da planilha como saldo inicial do ano escolhido.
 * Quem não é membro no site é cadastrado (se "create" vier marcado),
 * pagando a partir de janeiro desse ano. Rodar de novo substitui os
 * saldos. Só gerentes.
 */
export const applyOpeningBalances = async (
  year: number,
  rows: { name: string; balance: number; create: boolean }[],
): Promise<
  { ok: true; updated: number; created: number } | { ok: false; error: string }
> => {
  const manager = await getManager();
  if (!manager) return { ok: false, error: "Sem permissão." };
  if (!validYear(year)) return { ok: false, error: "Ano inválido." };
  if (!Array.isArray(rows) || !rows.length || rows.length > 1000) {
    return { ok: false, error: "Nenhum saldo para gravar." };
  }
  const clean: { name: string; balance: number; create: boolean }[] = [];
  const seen = new Set<string>();
  for (const row of rows) {
    const name = cleanText(row?.name, 80);
    const balance = Number(row?.balance);
    if (!name || !Number.isFinite(balance) || Math.abs(balance) > 100000) {
      return { ok: false, error: `Saldo inválido para "${row?.name ?? ""}".` };
    }
    if (seen.has(nameKey(name))) continue;
    seen.add(nameKey(name));
    clean.push({ name, balance: roundMoney(balance), create: !!row.create });
  }

  try {
    const result = await db.$transaction(async (tx) => {
      const members = await tx.faccaMember.findMany();
      const byKey = new Map(members.map((m) => [nameKey(m.name), m]));
      let updated = 0;
      let created = 0;
      for (const row of clean) {
        let member = byKey.get(nameKey(row.name));
        if (!member) {
          if (!row.create) continue;
          member = await tx.faccaMember.create({
            data: {
              name: row.name,
              activeFrom: new Date(Date.UTC(year, 0, 1)),
            },
          });
          created++;
        }
        await tx.faccaOpening.upsert({
          where: { memberId: member.id },
          create: {
            memberId: member.id,
            year,
            value: row.balance,
            createdById: manager.id,
          },
          // A data marca até quando a planilha vale (pagamentos depois dela contam)
          update: { year, value: row.balance, createdById: manager.id, createdAt: new Date() },
        });
        updated++;
      }
      return { ok: true as const, updated, created };
    });
    await audit({
      action: "facca.saldo-inicial.gravar",
      target: { type: "membro", name: `${result.updated} membros` },
      details: { ano: year, atualizados: result.updated, criados: result.created, saldos: clean },
    });
    return result;
  } catch (e) {
    console.error("Erro ao gravar saldos iniciais da FACCA " + e);
    await audit({ action: "facca.saldo-inicial.gravar", error: e, details: { ano: year } });
    return { ok: false, error: "Não foi possível gravar os saldos." };
  }
};
