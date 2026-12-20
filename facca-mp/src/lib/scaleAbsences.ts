// Afastamentos colados da escala: cada linha é "NOME NA ESCALA<TAB>DIAS".
// O gerente liga cada nome a um membro da FACCA e escolhe o mês. Cada linha
// vira um afastamento já aprovado do dia 1 até o dia N do mês.
//
// O afastamento importado guarda na observação o mês e o nome da escala,
// "Escala 12/2026 (2S GUERRA)". Isso serve para duas coisas:
// - importar o mesmo mês de novo troca o afastamento anterior da escala
//   (os lançados à mão ficam);
// - no mês seguinte, o mesmo nome da escala já vem com o membro escolhido.

import { nameTokens } from "./memberLinking";

export interface ScaleLine {
  scaleName: string;
  days: number;
}

/** Postos e graduações que aparecem antes do nome na escala. */
const RANKS = new Set([
  "SO", "SGT", "SUB", "CB", "SD", "TEN", "CAP", "MAJ", "CEL", "TC", "ASP", "CIV", "CV",
]);

/** Partes do nome sem posto, sem acento e em maiúsculas. */
export const scaleTokens = (name: string) =>
  nameTokens(name).filter((t) => !RANKS.has(t));

/** Nome da escala para comparar: maiúsculas, sem acento, espaços simples. */
export const scaleKey = (name: string) =>
  name
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .toUpperCase();

/**
 * Lê o texto colado. Aceita TAB ou espaços antes do número de dias. Linhas
 * sem número no fim vão para `invalid`.
 */
export const parseScaleLines = (text: string) => {
  const lines: ScaleLine[] = [];
  const invalid: string[] = [];
  for (const raw of (text ?? "").split(/\r?\n/)) {
    const line = raw.replace(/\u00a0/g, " ").trim();
    if (!line) continue;
    const match = /^(.*?)[\t ;,]+(\d{1,2})$/.exec(line);
    const name = match?.[1].replace(/\s+/g, " ").trim();
    const days = match ? Number(match[2]) : NaN;
    if (!match || !name || days < 1 || days > 31) {
      invalid.push(line);
      continue;
    }
    lines.push({ scaleName: name, days });
  }
  return { lines, invalid };
};

const pad = (n: number) => String(n).padStart(2, "0");

/** "Escala 12/2026" */
export const scaleMarker = (year: number, month: number) =>
  `Escala ${pad(month)}/${year}`;

/** "Escala 12/2026 (2S GUERRA)" */
export const scaleObservation = (year: number, month: number, scaleName: string) =>
  `${scaleMarker(year, month)} (${scaleName.replace(/\s+/g, " ").trim()})`.slice(0, 200);

/** Nome da escala guardado na observação, ou null se não veio da escala. */
export const scaleNameFromObservation = (observation: string | null | undefined) => {
  const match = /^Escala \d{2}\/\d{4} \((.+)\)$/.exec(observation ?? "");
  return match ? match[1] : null;
};

/** Dias 1 a N do mês (N limitado ao tamanho do mês). */
export const scaleRange = (year: number, month: number, days: number) => {
  const last = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return {
    beginDate: new Date(Date.UTC(year, month - 1, 1)),
    endDate: new Date(Date.UTC(year, month - 1, Math.min(days, last))),
  };
};

export type ScaleMatchReason = "mês anterior" | "nome igual" | "parte do nome";

export interface ScaleSuggestion {
  memberId: string | null;
  reason: ScaleMatchReason | null;
}

const score = (scale: string[], member: string[]) => {
  if (!scale.length || !member.length) return 0;
  if (scale.join(" ") == member.join(" ")) return 3;
  if (scale.every((t) => member.includes(t))) return 2;
  if (member.every((t) => scale.includes(t))) return 1;
  return 0;
};

/**
 * Membro sugerido para cada nome da escala. Primeiro o membro usado para o
 * mesmo nome numa importação anterior; depois só quando o nome bate com um
 * único membro (o mais parecido) e esse membro não é a melhor escolha de
 * outra linha com a mesma certeza. Na dúvida, fica sem sugestão.
 */
export const suggestScaleMembers = (
  scaleNames: string[],
  members: { id: string; name: string }[],
  remembered: Map<string, string> = new Map(), // scaleKey → memberId
): ScaleSuggestion[] => {
  const memberIds = new Set(members.map((m) => m.id));
  const memberTokens = members.map((m) => ({ id: m.id, tokens: scaleTokens(m.name) }));
  const result: ScaleSuggestion[] = scaleNames.map(() => ({ memberId: null, reason: null }));
  const taken = new Set<string>();

  scaleNames.forEach((name, i) => {
    const id = remembered.get(scaleKey(name));
    if (id && memberIds.has(id) && !taken.has(id)) {
      result[i] = { memberId: id, reason: "mês anterior" };
      taken.add(id);
    }
  });

  // Melhor membro de cada linha ainda sem sugestão
  const best = scaleNames.map((name, i) => {
    if (result[i].memberId) return null;
    const tokens = scaleTokens(name);
    let top = 0;
    let ids: string[] = [];
    for (const m of memberTokens) {
      if (taken.has(m.id)) continue;
      const s = score(tokens, m.tokens);
      if (s > top) {
        top = s;
        ids = [m.id];
      } else if (s && s == top) ids.push(m.id);
    }
    return ids.length == 1 ? { id: ids[0], score: top } : null;
  });

  best.forEach((pick, i) => {
    if (!pick) return;
    // Outra linha quer o mesmo membro com a mesma certeza (ou maior)?
    const rival = best.some(
      (other, j) => j != i && other?.id == pick.id && other.score >= pick.score,
    );
    if (rival) return;
    result[i] = {
      memberId: pick.id,
      reason: pick.score == 3 ? "nome igual" : "parte do nome",
    };
  });
  return result;
};
