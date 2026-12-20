// Sugere, para cada entrada (Pix do extrato ou pagamento lançado à mão),
// quais itens pendentes de "pagar para alguém" de quem pagou dar baixa:
// do mais antigo para o mais novo, enquanto o valor do pagamento cobre
// (1 centavo de folga). Cada item vai para uma entrada só. O gerente
// confirma ou desmarca antes de lançar.

export const pickIntents = <T extends { id: string; payerId: string; amount: number }>(
  entries: { key: string; payerId?: string; value: number }[],
  intents: T[], // já do mais antigo para o mais novo
): Record<string, T[]> => {
  const used = new Set<string>();
  const result: Record<string, T[]> = {};
  for (const entry of entries) {
    if (!entry.payerId) continue;
    let left = Math.round(entry.value * 100);
    const chosen: T[] = [];
    for (const intent of intents) {
      if (used.has(intent.id) || intent.payerId != entry.payerId) continue;
      const cents = Math.round(intent.amount * 100);
      if (cents > left + 1) continue;
      chosen.push(intent);
      used.add(intent.id);
      left -= cents;
    }
    if (chosen.length) result[entry.key] = chosen;
  }
  return result;
};

/** Itens pendentes de uma pessoa (para o lançamento manual). */
export const pendingOf = <T extends { payerId: string }>(intents: T[], payerId: string) =>
  intents.filter((i) => i.payerId == payerId);

/**
 * Itens que aparecem numa entrada: os sugeridos para ela e os pendentes da
 * mesma pessoa que não foram sugeridos para outra entrada.
 */
export const optionsFor = <T extends { id: string; payerId: string }>(
  key: string,
  payerId: string | undefined,
  intents: T[],
  suggested: Record<string, T[]>,
): T[] => {
  if (!payerId) return [];
  const elsewhere = new Set(
    Object.entries(suggested)
      .filter(([k]) => k != key)
      .flatMap(([, list]) => list.map((i) => i.id)),
  );
  return intents.filter((i) => i.payerId == payerId && !elsewhere.has(i.id));
};
