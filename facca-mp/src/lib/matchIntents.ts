// Liga cada entrada do extrato a um "pagar para alguém" em aberto: mesma
// pessoa pagando e mesmo total (diferença de até 1 centavo). Cada pedido é
// usado por uma entrada só, o mais antigo primeiro.

export const matchIntents = <T extends { id: string; payerId: string; total: number }>(
  entries: { key: string; payerId?: string; value: number }[],
  intents: T[],
): Record<string, T> => {
  const used = new Set<string>();
  const result: Record<string, T> = {};
  for (const entry of entries) {
    if (!entry.payerId) continue;
    const intent = intents.find(
      (i) =>
        !used.has(i.id) &&
        i.payerId == entry.payerId &&
        Math.abs(i.total - entry.value) <= 0.01,
    );
    if (intent) {
      used.add(intent.id);
      result[entry.key] = intent;
    }
  }
  return result;
};
