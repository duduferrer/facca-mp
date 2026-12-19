// Leitura do saldo final de cada membro na planilha da FACCA (aba
// MENSALIDADES: nomes na coluna B e o saldo na coluna com título "SALDO").

export interface SheetBalance {
  name: string;
  balance: number;
}

/** Nome para comparar: maiúsculas, sem acento e sem espaços repetidos. */
export const nameKey = (name: string) =>
  name
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .toUpperCase();

const text = (value: unknown): string => {
  if (value === null || value === undefined) return "";
  if (typeof value == "object") {
    const v = value as { result?: unknown; richText?: { text: string }[]; text?: string };
    if ("result" in v) return text(v.result);
    if (v.richText) return v.richText.map((r) => r.text).join("");
    if (typeof v.text == "string") return v.text;
    return "";
  }
  return String(value).trim();
};

/** Valor da célula como número: aceita 12.5, "-R$ 24,00", "1.234,56". */
export const toNumber = (value: unknown): number | null => {
  if (typeof value == "number") return Number.isFinite(value) ? value : null;
  if (value && typeof value == "object" && "result" in value) {
    return toNumber((value as { result: unknown }).result);
  }
  let s = text(value).replace(/R\$|\s/g, "");
  if (!s) return null;
  const negative = s.startsWith("-") || (s.startsWith("(") && s.endsWith(")"));
  s = s.replace(/[-()]/g, "");
  if (s.includes(",")) s = s.replace(/\./g, "").replace(",", ".");
  if (!/^\d+(\.\d+)?$/.test(s)) return null;
  const n = Number(s);
  return negative ? -n : n;
};

const cleanName = (value: unknown) => text(value).replace(/\s+/g, " ").trim();

/**
 * Lê as linhas da aba MENSALIDADES (cada linha é uma lista de células).
 * Procura a linha de títulos que tem "SALDO"; os nomes ficam na coluna com
 * título "NOME" ou, se não houver, na coluna B.
 */
export const parseBalanceRows = (
  rows: unknown[][],
): { ok: true; balances: SheetBalance[] } | { ok: false; error: string } => {
  const headerIndex = rows.findIndex((row) =>
    row?.some((cell) => nameKey(text(cell)) == "SALDO"),
  );
  if (headerIndex < 0) {
    return { ok: false, error: "Não achei a coluna SALDO na aba MENSALIDADES." };
  }
  const header = rows[headerIndex].map((cell) => nameKey(text(cell)));
  const balanceCol = header.indexOf("SALDO");
  const nameCol = header.indexOf("NOME") >= 0 ? header.indexOf("NOME") : 1;

  const balances: SheetBalance[] = [];
  const seen = new Set<string>();
  for (const row of rows.slice(headerIndex + 1)) {
    const name = cleanName(row?.[nameCol]);
    if (!name || seen.has(nameKey(name))) continue;
    const balance = toNumber(row?.[balanceCol]);
    if (balance === null) continue;
    seen.add(nameKey(name));
    balances.push({ name, balance: Math.round(balance * 100) / 100 });
  }
  if (!balances.length) {
    return { ok: false, error: "Não achei nenhum nome com saldo na planilha." };
  }
  return { ok: true, balances };
};

/**
 * Lê uma lista colada: um membro por linha, nome e saldo separados por
 * tabulação (como ao copiar duas colunas da planilha) ou por ";".
 */
export const parsePastedBalances = (
  pasted: string,
): { ok: true; balances: SheetBalance[] } | { ok: false; error: string } => {
  const balances: SheetBalance[] = [];
  const seen = new Set<string>();
  for (const line of (pasted ?? "").split(/\r?\n/)) {
    const parts = line.split(/\t|;/);
    if (parts.length < 2) continue;
    const name = cleanName(parts[0]);
    const balance = toNumber(parts[parts.length - 1]);
    if (!name || balance === null || seen.has(nameKey(name))) continue;
    seen.add(nameKey(name));
    balances.push({ name, balance: Math.round(balance * 100) / 100 });
  }
  if (!balances.length) {
    return { ok: false, error: "Cole uma linha por membro: nome e saldo." };
  }
  return { ok: true, balances };
};
