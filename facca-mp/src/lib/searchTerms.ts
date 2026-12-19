// Prepara o texto da busca de produtos: sem acento, minúsculo, em palavras.
export const normalizeSearch = (text: string) =>
  String(text ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();

/** Palavras da busca (no máximo 6, sem repetir). */
export const searchTokens = (text: string) => [
  ...new Set(normalizeSearch(text).split(" ").filter(Boolean)),
].slice(0, 6);
