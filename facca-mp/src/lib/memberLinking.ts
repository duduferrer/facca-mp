// Sugere a ligação entre membros da FACCA (nome como na escala) e contas do
// site (nome e email do Google). Só sugere quando o casamento é único nos
// dois sentidos: o membro bate com uma só conta e a conta com um só membro.

const STOP = new Set(["DA", "DE", "DO", "DAS", "DOS", "E"]);

export const nameTokens = (value: string | null | undefined): string[] =>
  (value ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toUpperCase()
    .replace(/[^A-Z]+/g, " ")
    .split(" ")
    .filter((t) => t.length > 1 && !STOP.has(t));

const emailLetters = (email: string | null | undefined) =>
  (email ?? "")
    .split("@")[0]
    .replace(/[^a-zA-Z]/g, "")
    .toUpperCase();

export type LinkReason = "nome igual" | "parte do nome" | "email";

/** Como (e se) o nome do membro bate com a conta. */
export const matchReason = (
  memberName: string,
  user: { name: string | null; email: string | null },
): LinkReason | null => {
  const member = nameTokens(memberName);
  if (!member.length) return null;
  const userTokens = nameTokens(user.name);
  if (member.join(" ") == userTokens.join(" ")) return "nome igual";
  if (member.every((t) => userTokens.includes(t))) return "parte do nome";
  const joined = member.join("");
  if (joined.length >= 4 && emailLetters(user.email).includes(joined)) return "email";
  return null;
};

export interface LinkSuggestion {
  memberId: string;
  memberName: string;
  userId: string;
  userName: string | null;
  userEmail: string | null;
  reason: LinkReason;
}

/**
 * Para cada membro sem conta, a única conta livre que bate com ele, se essa
 * conta também só bater com ele. O resto volta em "unsure" (várias contas
 * possíveis) ou "unmatched" (nenhuma).
 */
export const suggestMemberLinks = (
  members: { id: string; name: string }[],
  users: { id: string; name: string | null; email: string | null }[],
) => {
  const matches = new Map(
    members.map((m) => [
      m.id,
      users
        .map((u) => ({ user: u, reason: matchReason(m.name, u) }))
        .filter((x): x is { user: (typeof users)[number]; reason: LinkReason } => !!x.reason),
    ]),
  );
  const membersPerUser = new Map<string, number>();
  for (const list of matches.values()) {
    for (const { user } of list)
      membersPerUser.set(user.id, (membersPerUser.get(user.id) ?? 0) + 1);
  }
  const sure: LinkSuggestion[] = [];
  const unsure: string[] = [];
  const unmatched: string[] = [];
  for (const member of members) {
    const list = matches.get(member.id) ?? [];
    if (!list.length) unmatched.push(member.name);
    else if (list.length == 1 && membersPerUser.get(list[0].user.id) == 1) {
      sure.push({
        memberId: member.id,
        memberName: member.name,
        userId: list[0].user.id,
        userName: list[0].user.name,
        userEmail: list[0].user.email,
        reason: list[0].reason,
      });
    } else unsure.push(member.name);
  }
  return { sure, unsure, unmatched };
};

/** Nomes que batem: iguais, ou todas as partes de um estão no outro. */
const namesMatch = (a: string, b: string) => {
  const x = nameTokens(a);
  const y = nameTokens(b);
  if (!x.length || !y.length) return false;
  return x.every((t) => y.includes(t)) || y.every((t) => x.includes(t));
};

export interface MacLinkSuggestion {
  key: string; // grupo de dispositivos (pelo nome)
  ownerName: string;
  devices: number;
  memberId: string;
  memberName: string;
  reason: "conta do site" | "nome";
}

/**
 * Para cada grupo de MACs ainda sem membro: o membro da conta que cadastrou
 * os dispositivos (se todas as contas do grupo levam ao mesmo membro), ou o
 * único membro cujo nome bate com o do grupo, se esse membro também só bater
 * com esse grupo.
 */
export const suggestMacLinks = (
  groups: { key: string; ownerName: string; devices: number; userIds: string[] }[],
  members: { id: string; name: string; userId: string | null }[],
) => {
  const memberOfUser = new Map(members.filter((m) => m.userId).map((m) => [m.userId!, m]));
  const byName = new Map(
    groups.map((g) => [g.key, members.filter((m) => namesMatch(g.ownerName, m.name))]),
  );
  const groupsPerMember = new Map<string, number>();
  for (const list of byName.values()) {
    for (const m of list) groupsPerMember.set(m.id, (groupsPerMember.get(m.id) ?? 0) + 1);
  }
  const sure: MacLinkSuggestion[] = [];
  const unsure: string[] = [];
  const unmatched: string[] = [];
  for (const g of groups) {
    const viaUsers = [
      ...new Set(g.userIds.map((u) => memberOfUser.get(u)?.id).filter(Boolean)),
    ] as string[];
    const base = { key: g.key, ownerName: g.ownerName, devices: g.devices };
    if (viaUsers.length == 1) {
      const m = members.find((x) => x.id == viaUsers[0])!;
      sure.push({ ...base, memberId: m.id, memberName: m.name, reason: "conta do site" });
      continue;
    }
    if (viaUsers.length > 1) {
      unsure.push(g.ownerName);
      continue;
    }
    const list = byName.get(g.key) ?? [];
    if (list.length == 1 && groupsPerMember.get(list[0].id) == 1) {
      sure.push({ ...base, memberId: list[0].id, memberName: list[0].name, reason: "nome" });
    } else if (list.length) unsure.push(g.ownerName);
    else unmatched.push(g.ownerName);
  }
  return { sure, unsure, unmatched };
};
