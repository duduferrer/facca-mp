// Lista de compras colada do app do mercado: cada item vem em três
// linhas, nome, quantidade ("1 unidade", "3 unidades") e total ("R$ 26,39").

export interface ShoppingItem {
  name: string;
  quantity: number;
  total: number;
}

const QTY = /^(\d+(?:[.,]\d+)?)\s*(unidades?|un\.?|und\.?|itens?|x|pacotes?|kg|g)?$/i;
const PRICE = /^R\$\s*(-?[\d.]+(?:,\d{1,2})?)/i;

const money = (value: string) =>
  Number(value.replace(/\./g, "").replace(",", "."));

export const parseShoppingList = (
  text: string,
): { ok: true; items: ShoppingItem[] } | { ok: false; error: string } => {
  const lines = (text ?? "")
    .split(/\r?\n/)
    .map((l) => l.replace(/\s+/g, " ").trim())
    .filter(Boolean);
  const items: ShoppingItem[] = [];
  let name: string[] = [];
  let quantity: number | null = null;
  for (const line of lines) {
    const price = PRICE.exec(line);
    if (price) {
      if (name.length) {
        items.push({
          name: name.join(" "),
          quantity: quantity ?? 1,
          total: Math.round(money(price[1]) * 100) / 100,
        });
      }
      name = [];
      quantity = null;
      continue;
    }
    const qty = QTY.exec(line);
    if (qty && name.length && quantity === null) {
      quantity = Number(qty[1].replace(",", "."));
      continue;
    }
    if (quantity !== null) {
      // linha de nome depois da quantidade, sem preço: recomeça o item
      name = [];
      quantity = null;
    }
    name.push(line);
  }
  const valid = items.filter((i) => i.total > 0 && i.quantity > 0);
  if (!valid.length) {
    return {
      ok: false,
      error: "Não achei itens. Cole a lista com nome, quantidade e valor de cada item.",
    };
  }
  return { ok: true, items: valid };
};

const STOPWORDS = new Set(["de", "da", "do", "das", "dos", "com", "sem", "em", "para", "e"]);

const words = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length > 1 && !STOPWORDS.has(w));

/**
 * Quanto o nome do produto do site se parece com o item da lista (0 a 1):
 * fração das palavras do produto que aparecem no item.
 */
export const nameSimilarity = (productName: string, itemName: string) => {
  const product = words(productName);
  if (!product.length) return 0;
  const item = new Set(words(itemName));
  return product.filter((w) => item.has(w)).length / product.length;
};

/** Produto do site mais parecido com o item, se for parecido o bastante. */
export const bestProductMatch = <T extends { name: string }>(
  products: T[],
  itemName: string,
  minimum = 0.75,
): T | null => {
  let best: T | null = null;
  let bestScore = 0;
  for (const product of products) {
    const score = nameSimilarity(product.name, itemName);
    if (score > bestScore) {
      best = product;
      bestScore = score;
    }
  }
  return bestScore >= minimum ? best : null;
};

export const slugify = (name: string) =>
  name
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

const UNIT_WORDS =
  "unidades?|unid\\.?|und\\.?|uni\\.?|un\\.?|latas?|garrafas?|garrafinhas?|pacotes?|pacotinhos?|sach[eê]s?|rolos?|pe[cç]as?|p[cç]s?|c[aá]psulas?|barras?|barrinhas?|itens?|potes?|copos?|caixinhas?|saquinhos?|tabletes?|bombons?|doses?";

/**
 * Quantas unidades vêm em cada item, tirado do título do anúncio
 * ("Pacote 60 Un", "Kit 6 Latas", "12x350ml", "Pack com 12"). Null se o
 * título não diz.
 */
export const unitsFromName = (name: string): number | null => {
  const text = String(name ?? "");
  const patterns = [
    // "12x350ml", "6 x 1L"
    /\b(\d{1,4})\s*x\s*\d/i,
    // "60 Un", "6 latas", "c/ 12 unidades"
    new RegExp(`\\b(\\d{1,4})\\s*(?:${UNIT_WORDS})(?![a-z])`, "i"),
    // "Kit 6", "Pack com 12", "Fardo 6", "Caixa c/ 24", "Leve 3"
    /\b(?:kit|pack|fardo|caixa|cx\.?|display|leve|c\/)\s*(?:com\s*|c\/\s*)?(\d{1,4})\b(?!\s*(?:ml|l|g|kg|mg|cm|m)\b)/i,
  ];
  for (const pattern of patterns) {
    const n = Number(pattern.exec(text)?.[1]);
    if (Number.isInteger(n) && n >= 2 && n <= 1000) return n;
  }
  return null;
};

/**
 * Lê o desconto da compra digitado ("5", "5,50", "R$ 5,50"). Vazio é zero.
 * Não pode ser negativo nem passar do total da compra.
 */
export const parseDiscount = (
  text: string,
  total: number,
): { ok: true; value: number } | { ok: false; error: string } => {
  const clean = String(text ?? "").replace(/R\$/i, "").replace(/\s+/g, "").trim();
  if (!clean) return { ok: true, value: 0 };
  const normalized = clean.includes(",") ? clean.replace(/\./g, "").replace(",", ".") : clean;
  if (!/^\d+(\.\d{1,2})?$/.test(normalized)) {
    return { ok: false, error: "Desconto inválido. Use só números, como 5,50." };
  }
  const value = Math.round(Number(normalized) * 100) / 100;
  if (value > Math.round(total * 100) / 100) {
    return { ok: false, error: "O desconto não pode passar do total da compra." };
  }
  return { ok: true, value };
};
