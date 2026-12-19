// Leitura do extrato da conta do Nubank em CSV (cabeçalho: Data, Valor,
// Identificador, Descrição), com a mesma regra do facca_script: o nome de
// quem pagou é o trecho depois do primeiro "-" da descrição.

export interface StatementEntry {
  date: string; // "2027-03-05"
  value: number; // positivo = entrada
  externalId: string; // Identificador do Nubank (ou um id montado)
  description: string;
  payerName: string | null;
}

/** Separa uma linha de CSV, respeitando aspas. */
export const splitCsvLine = (line: string, separator = ","): string[] => {
  const cells: string[] = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (quoted) {
      if (c == '"' && line[i + 1] == '"') {
        cell += '"';
        i++;
      } else if (c == '"') {
        quoted = false;
      } else {
        cell += c;
      }
    } else if (c == '"') {
      quoted = true;
    } else if (c == separator) {
      cells.push(cell);
      cell = "";
    } else {
      cell += c;
    }
  }
  cells.push(cell);
  return cells.map((c) => c.trim());
};

const normalize = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .toLowerCase();

/** "05/03/2027" ou "2027-03-05" → "2027-03-05" */
const parseDate = (value: string): string | null => {
  let m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(value);
  if (m) return `${m[3]}-${m[2]}-${m[1]}`;
  m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  return m ? value : null;
};

/** "50.00", "-26,39", "1.234,56" → número */
const parseValue = (value: string): number | null => {
  let s = value.replace(/R\$|\s/g, "");
  if (s.includes(",")) s = s.replace(/\./g, "").replace(",", ".");
  if (!/^-?\d+(\.\d+)?$/.test(s)) return null;
  return Number(s);
};

/** Nome de quem pagou: o que vem depois do primeiro " - " da descrição. */
export const payerFromDescription = (description: string) => {
  const parts = description.split("-");
  if (parts.length < 2) return null;
  const name = parts[1].replace(/\s+/g, " ").trim();
  return name || null;
};

export const parseNubankCsv = (
  text: string,
): { ok: true; entries: StatementEntry[] } | { ok: false; error: string } => {
  const lines = (text ?? "").replace(/^\uFEFF/, "").split(/\r?\n/).filter((l) => l.trim());
  if (!lines.length) return { ok: false, error: "O arquivo está vazio." };
  const separator = lines[0].includes(";") && !lines[0].includes(",") ? ";" : ",";
  const header = splitCsvLine(lines[0], separator).map(normalize);
  const hasHeader = header.includes("valor") || header.includes("data");
  const col = (name: string, fallback: number) =>
    hasHeader && header.indexOf(name) >= 0 ? header.indexOf(name) : fallback;
  const dateCol = col("data", 0);
  const valueCol = col("valor", 1);
  const idCol = col("identificador", 2);
  const descCol = col("descricao", 3);

  const entries: StatementEntry[] = [];
  for (const line of hasHeader ? lines.slice(1) : lines) {
    const cells = splitCsvLine(line, separator);
    const date = parseDate(cells[dateCol] ?? "");
    const value = parseValue(cells[valueCol] ?? "");
    if (!date || value === null) continue;
    const description = (cells[descCol] ?? "").replace(/\s+/g, " ").trim();
    const id = (cells[idCol] ?? "").trim();
    entries.push({
      date,
      value: Math.round(value * 100) / 100,
      externalId: id ? `nubank:${id}` : `nubank:${date}|${value}|${description}`,
      description,
      payerName: payerFromDescription(description),
    });
  }
  if (!entries.length) {
    return {
      ok: false,
      error: "Não achei lançamentos. Use o extrato da conta do Nubank em CSV.",
    };
  }
  return { ok: true, entries };
};
