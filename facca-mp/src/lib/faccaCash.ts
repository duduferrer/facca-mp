// Caixa da FACCA: monta as linhas da lista e os totais do ano.
// Os itens da lista de compras do mesmo dia (FACCA e MP juntos) viram uma
// linha só; os outros lançamentos ficam um por linha.
// Não depende do servidor, então dá para testar sozinho.

export interface CashOp {
  id: string;
  date: string; // "2027-03-15"
  type: "INCOME" | "OUTCOME";
  value: number;
  observation: string | null;
  isMP: boolean;
  isPurchase: boolean;
  paidBy: { id: string; name: string } | null;
  reimbursedAt: string | null; // ISO
  reimbursedBy: string | null; // nome de quem marcou
}

export interface CashLine {
  /** "compra:2027-03-15" para as compras do dia, ou o id do lançamento. */
  key: string;
  kind: "purchase" | "entry";
  date: string;
  type: "INCOME" | "OUTCOME";
  value: number;
  description: string;
  isMP: boolean; // só nos lançamentos (compras juntam FACCA e MP)
  paidBy: { id: string; name: string } | null;
  /** Reembolsado quando todos os itens da linha estão marcados. */
  reimbursed: { at: string; by: string | null } | null;
  /** discount: o desconto da compra (valor negativo), não é um item. */
  items: { id: string; name: string; value: number; isMP: boolean; discount: boolean }[];
}

const round = (value: number) => Math.round(value * 100) / 100;

/** Nome do item da lista de compras, sem o "Compra: " da frente. */
export const purchaseItemName = (observation: string | null) =>
  (observation ?? "").replace(/^Compra:\s*/, "") || "Item";

export const purchaseKey = (date: string) => `compra:${date}`;

/**
 * Desconto da lista de compras: entra nas compras do dia como um gasto
 * negativo, para o total do dia e os gastos do ano já saírem com desconto
 * sem mudar o valor dos itens.
 */
export const PURCHASE_DISCOUNT = "Desconto da compra";

export const isPurchaseDiscount = (observation: string | null) =>
  (observation ?? "").startsWith(PURCHASE_DISCOUNT);

/** Linhas do caixa, da mais nova para a mais antiga. */
export const buildCashLines = (ops: CashOp[]): CashLine[] => {
  const lines: CashLine[] = [];
  const days = new Map<string, CashOp[]>();
  for (const op of ops) {
    if (op.isPurchase && op.type == "OUTCOME") {
      const list = days.get(op.date) ?? [];
      list.push(op);
      days.set(op.date, list);
      continue;
    }
    lines.push({
      key: op.id,
      kind: "entry",
      date: op.date,
      type: op.type,
      value: round(op.value),
      description: op.observation ?? (op.type == "INCOME" ? "Entrada" : "Gasto"),
      isMP: op.isMP,
      paidBy: op.paidBy,
      reimbursed: op.reimbursedAt ? { at: op.reimbursedAt, by: op.reimbursedBy } : null,
      items: [],
    });
  }
  for (const [date, items] of days) {
    const allChecked = items.every((i) => i.reimbursedAt);
    const last = allChecked
      ? items.reduce((a, b) => ((a.reimbursedAt ?? "") > (b.reimbursedAt ?? "") ? a : b))
      : null;
    // Quem pagou: só quando todos os itens dizem a mesma pessoa
    const payer = items[0].paidBy;
    const samePayer = payer && items.every((i) => i.paidBy?.id == payer.id) ? payer : null;
    const count = items.filter((i) => !isPurchaseDiscount(i.observation)).length;
    const discounted = count < items.length;
    lines.push({
      key: purchaseKey(date),
      kind: "purchase",
      date,
      type: "OUTCOME",
      value: round(items.reduce((sum, i) => sum + i.value, 0)),
      description: `Compras do mercado (${count} ${count == 1 ? "item" : "itens"}${discounted ? ", com desconto" : ""})`,
      isMP: false,
      paidBy: samePayer,
      reimbursed: last ? { at: last.reimbursedAt!, by: last.reimbursedBy } : null,
      items: items.map((i) => ({
        id: i.id,
        name: isPurchaseDiscount(i.observation) ? PURCHASE_DISCOUNT : purchaseItemName(i.observation),
        value: round(i.value),
        isMP: i.isMP,
        discount: isPurchaseDiscount(i.observation),
      })),
    });
  }
  return lines.sort(
    (a, b) => b.date.localeCompare(a.date) || (a.kind == "purchase" ? -1 : 1) - (b.kind == "purchase" ? -1 : 1),
  );
};

export interface CashTotals {
  /** Mensalidades pagas no ano (pagamentos lançados). */
  fees: number;
  /** Entradas extras do caixa no ano. */
  income: number;
  /** Gastos do caixa no ano (compras e outros, FACCA e MP). */
  expenses: number;
  /** mensalidades + entradas − gastos */
  balance: number;
}

export const cashTotals = (
  ops: { type: "INCOME" | "OUTCOME"; value: number }[],
  fees: number,
): CashTotals => {
  const income = round(ops.filter((o) => o.type == "INCOME").reduce((s, o) => s + o.value, 0));
  const expenses = round(ops.filter((o) => o.type == "OUTCOME").reduce((s, o) => s + o.value, 0));
  const paid = round(fees);
  return { fees: paid, income, expenses, balance: round(paid + income - expenses) };
};
