"use server";
// Extrato do perfil: lançamentos do MP e, para quem vê a FACCA, os
// pagamentos da FACCA e o que pagou para outra pessoa. Mais recentes primeiro.
import { db } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { getBetaUser } from "@/lib/beta";

export interface StatementRow {
  id: string;
  /** AAAA-MM-DD */
  date: string;
  /** Sempre positivo; direction diz se entrou ou saiu. */
  value: number;
  direction: "in" | "out";
  /** MP, FACCA ou pago para outra pessoa */
  kind: "MP" | "FACCA" | "OTHER";
  description: string;
}

const PAID_FOR = "Pago para ";
const FROM_STATEMENT = "Extrato: ";

export const getMyStatement = async (): Promise<StatementRow[] | null> => {
  const user = await getCurrentUser();
  if (!user) return null;
  const [operations, beta] = await Promise.all([
    db.financialOperation.findMany({
      where: { userID: user.id },
      orderBy: { timeStamp: "desc" },
      take: 200,
    }),
    getBetaUser(),
  ]);
  const rows: StatementRow[] = operations.map((op) => {
    const observation = op.observation ?? "";
    return {
      id: op.id,
      date: op.timeStamp.toISOString().slice(0, 10),
      value: Number(op.value),
      direction: op.type == "REFUND" ? "in" : "out",
      kind: observation.startsWith(PAID_FOR) ? "OTHER" : "MP",
      description: observation.startsWith(FROM_STATEMENT) ? "Pix recebido" : observation,
    };
  });

  if (beta) {
    const member = await db.faccaMember.findUnique({
      where: { userId: user.id },
      include: {
        payments: { orderBy: { date: "desc" }, take: 200 },
        extras: {
          where: { type: "DEBIT", description: { startsWith: PAID_FOR } },
          orderBy: { date: "desc" },
          take: 200,
        },
      },
    });
    for (const p of member?.payments ?? []) {
      rows.push({
        id: p.id,
        date: p.date.toISOString().slice(0, 10),
        value: Number(p.value),
        direction: "in",
        kind: "FACCA",
        description: "Pagamento da FACCA",
      });
    }
    for (const e of member?.extras ?? []) {
      rows.push({
        id: e.id,
        date: e.date.toISOString().slice(0, 10),
        value: Number(e.value),
        direction: "out",
        kind: "OTHER",
        description: `${e.description} (FACCA)`,
      });
    }
  }
  return rows.sort((a, b) => b.date.localeCompare(a.date));
};
