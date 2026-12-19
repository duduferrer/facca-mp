// Leitura do extrato em CSV, feita no navegador.
// Segue a mesma regra do mp-script: as linhas de pagamento são as que
// começam com uma data; por padrão o nome é a coluna 2 + coluna 3 e o
// valor é a coluna 4 (contando a partir de 0). As colunas podem ser
// trocadas na tela, caso o banco mude o formato do arquivo.

export interface ColumnConfig {
  date: number;
  name: number[];
  value: number;
}

export const DEFAULT_COLUMNS: ColumnConfig = { date: 0, name: [2, 3], value: 4 };

export interface StatementRow {
  key: string;
  date: string;
  name: string;
  value: number;
}

/** Quebra uma linha de CSV respeitando aspas. */
const splitLine = (line: string, delimiter: string) => {
  const cells: string[] = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const char = line[i];
    if (quoted) {
      if (char == '"' && line[i + 1] == '"') {
        cell += '"';
        i++;
      } else if (char == '"') {
        quoted = false;
      } else {
        cell += char;
      }
    } else if (char == '"') {
      quoted = true;
    } else if (char == delimiter) {
      cells.push(cell.trim());
      cell = "";
    } else {
      cell += char;
    }
  }
  cells.push(cell.trim());
  return cells;
};

const DATE_START = /^\d{1,4}[\/\-.]\d{1,2}[\/\-.]\d{1,4}/;

/** Lê o texto do CSV e devolve as linhas que começam com data. */
export const parseCsv = (text: string): string[][] => {
  const lines = text.replace(/^\uFEFF/, "").split(/\r?\n/);
  const dataLines = lines.filter((line) => DATE_START.test(line.trim().replace(/^"/, "")));
  // Escolhe o separador que dá mais colunas nas linhas de pagamento
  const count = (delimiter: string) =>
    dataLines.reduce((acc, line) => acc + splitLine(line, delimiter).length, 0);
  const delimiter = count(";") > count(",") ? ";" : ",";
  return dataLines
    .map((line) => splitLine(line.trim(), delimiter))
    .filter((cells) => DATE_START.test(cells[0] ?? ""));
};

/** Converte "50.00", "50,00", "1.234,56" ou "R$ 50,00" em número. */
export const parseValue = (raw: string | undefined) => {
  if (!raw) return NaN;
  let value = raw.replace(/R\$|\s/g, "");
  if (value.includes(",")) value = value.replace(/\./g, "").replace(",", ".");
  return Number(value);
};

/** Monta as linhas do extrato a partir das células e da configuração. */
export const buildRows = (
  cells: string[][],
  columns: ColumnConfig,
): StatementRow[] => {
  const seen: Record<string, number> = {};
  return cells.map((row) => {
    const date = row[columns.date] ?? "";
    const name = columns.name
      .map((index) => row[index] ?? "")
      .filter((part) => part != "")
      .join(" / ");
    const value = parseValue(row[columns.value]);
    // Duas linhas iguais no mesmo arquivo recebem #2, #3... na chave
    const baseKey = `${date} | ${name} | ${Number.isFinite(value) ? value.toFixed(2) : "?"}`;
    seen[baseKey] = (seen[baseKey] ?? 0) + 1;
    const key = seen[baseKey] > 1 ? `${baseKey} | #${seen[baseKey]}` : baseKey;
    return { key, date, name, value };
  });
};

const normalize = (text: string) =>
  text
    .normalize("NFD")
    .split("")
    .filter((c) => c.charCodeAt(0) < 0x0300 || c.charCodeAt(0) > 0x036f)
    .join("")
    .toLowerCase();

/**
 * Sugere um usuário pelo nome: o primeiro e o último nome do usuário
 * precisam aparecer no nome do extrato, e só um usuário pode bater.
 */
export const guessUser = (
  statementName: string,
  users: { id: string; name: string }[],
) => {
  const words = new Set(normalize(statementName).split(/[^a-z0-9]+/));
  const matches = users.filter((user) => {
    const parts = normalize(user.name).split(/[^a-z0-9]+/).filter(Boolean);
    if (parts.length < 2) return false;
    return words.has(parts[0]) && words.has(parts[parts.length - 1]);
  });
  return matches.length == 1 ? matches[0].id : "";
};
