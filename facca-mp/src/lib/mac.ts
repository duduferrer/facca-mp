// Endereços MAC: mesma validação da aba "LISTA MAC" da planilha.
// Troca "-" e "." por ":", tira espaços e confere o formato aa:bb:cc:dd:ee:ff.
// Também aceita os 12 dígitos sem separador.

const MAC_RE = /^([0-9a-f]{2}:){5}[0-9a-f]{2}$/;

/** MAC no formato aa:bb:cc:dd:ee:ff (minúsculo) ou null se inválido. */
export const normalizeMac = (raw: string): string | null => {
  let mac = String(raw ?? "")
    .trim()
    .replace(/\s+/g, "")
    .replace(/[-.]/g, ":")
    .toLowerCase();
  if (/^[0-9a-f]{12}$/.test(mac)) mac = mac.match(/../g)!.join(":");
  return MAC_RE.test(mac) ? mac : null;
};

/**
 * MAC "privado"/aleatório (o celular inventa um por rede). Funciona, mas pode
 * mudar se a pessoa esquecer a rede: vale avisar.
 */
export const isRandomMac = (mac: string) => /^.[26ae]/.test(mac);

/** Conteúdo do mac.txt: um MAC por linha, sem repetidos. */
export const buildMacTxt = (macs: string[]) => {
  const unique = [...new Set(macs.map((m) => normalizeMac(m)).filter((m): m is string => !!m))];
  return unique.length ? unique.join("\n") + "\n" : "";
};

const looksLikeMac = (cell: string) =>
  /^[0-9a-fA-F]{2}([-:. ]?[0-9a-fA-F]{2}){5}$/.test(cell.trim());

export interface MacImportRow {
  name: string;
  macs: string[];
  invalid: string[];
}

/**
 * Lê linhas coladas da planilha (respostas do formulário ou "nome; mac").
 * Em cada linha: o nome é a primeira célula com letras que não é data,
 * email nem MAC; as células com cara de MAC são validadas.
 */
export const parseMacImport = (text: string): MacImportRow[] => {
  const rows: MacImportRow[] = [];
  for (const line of text.split(/\r?\n/)) {
    if (!line.trim()) continue;
    const cells = line.split(/\t|;|,/).map((c) => c.trim()).filter(Boolean);
    let name = "";
    const macs: string[] = [];
    const invalid: string[] = [];
    for (const cell of cells) {
      const mac = normalizeMac(cell);
      if (mac) {
        macs.push(mac);
        continue;
      }
      if (
        looksLikeMac(cell) ||
        /^[0-9a-f]{2}[-:.]/i.test(cell) ||
        /^[0-9a-f:.\- ]{10,}$/i.test(cell)
      ) {
        invalid.push(cell);
        continue;
      }
      if (!name && /\p{L}/u.test(cell) && !cell.includes("@") && !/\d{1,2}\/\d{1,2}\/\d{2,4}/.test(cell)) {
        name = cell;
      }
    }
    if (macs.length || invalid.length) rows.push({ name, macs, invalid });
  }
  return rows;
};
