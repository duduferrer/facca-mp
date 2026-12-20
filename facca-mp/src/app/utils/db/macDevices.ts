"use server";
import { audit, memberTarget, userTarget } from "@/lib/audit";
import { getBetaUser } from "@/lib/beta";
import { db } from "@/lib/prisma";
import { getManager } from "@/lib/auth";
import { isRandomMac, normalizeMac, parseMacImport } from "@/lib/mac";
import { approvedMacTxt, newRouterToken, sha256 } from "@/lib/macTxt";
import { notifyManagers } from "@/lib/managerAlerts";
import { MacLinkSuggestion, suggestMacLinks } from "@/lib/memberLinking";

type Result = { ok: true } | { ok: false; error: string };

/** Compara nomes sem acento, caixa ou espaços extras. */
const nameKey = (name: string) =>
  name.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\s+/g, " ").trim().toUpperCase();

/** Membro da FACCA com esse nome (para agrupar), se houver. */
const findMemberByName = async (name: string) => {
  const key = nameKey(name);
  if (!key) return null;
  const members = await db.faccaMember.findMany({ select: { id: true, name: true } });
  return members.find((m) => nameKey(m.name) == key) ?? null;
};

/** Grupo de uma pessoa: o membro da FACCA, ou o nome quando não está ligado a um membro. */
const groupKey = (d: { memberId: string | null; ownerName: string }) =>
  d.memberId ? "m:" + d.memberId : "n:" + nameKey(d.ownerName);

const groupWhere = (key: string) =>
  key.startsWith("m:") ? { memberId: key.slice(2) } : null;

export interface MacDeviceItem {
  id: string;
  userId: string | null;
  ownerName: string;
  label: string;
  mac: string;
  random: boolean;
  status: "PENDING" | "APPROVED" | "REJECTED";
  createdAt: string;
}

const toItem = (d: {
  id: string;
  userId: string | null;
  ownerName: string;
  label: string;
  mac: string;
  status: "PENDING" | "APPROVED" | "REJECTED";
  createdAt: Date;
}): MacDeviceItem => ({
  id: d.id,
  userId: d.userId,
  ownerName: d.ownerName,
  label: d.label,
  mac: d.mac,
  random: isRandomMac(d.mac),
  status: d.status,
  createdAt: d.createdAt.toISOString().slice(0, 10),
});

const alertNewDevice = (name: string) =>
  notifyManagers({
    kind: "mac",
    title: "Dispositivo para aprovar",
    body: `${name.split(" ")[0] || "Alguém"} cadastrou um dispositivo no Wi-Fi.`,
    path: "/mp/manager/macs",
  });

const cleanLabel = (label: string) => String(label ?? "").trim().slice(0, 60);

// ---------- Pessoa ----------

/** Dispositivos da pessoa: os dela e os do membro da FACCA ligado à conta. */
const myDevicesWhere = async (userId: string) => {
  const member = await db.faccaMember.findUnique({ where: { userId }, select: { id: true } });
  return member ? { OR: [{ userId }, { memberId: member.id }] } : { userId };
};

export const getMyMacDevices = async (): Promise<MacDeviceItem[] | null> => {
  const user = await getBetaUser();
  if (!user) return null;
  const devices = await db.macDevice.findMany({
    where: await myDevicesWhere(user.id),
    orderBy: { createdAt: "asc" },
  });
  return devices.map(toItem);
};

/** A pessoa cadastra um dispositivo; fica esperando o gerente aprovar. */
export const requestMyMacDevice = async (rawMac: string, label: string): Promise<Result> => {
  const user = await getBetaUser();
  if (!user) return { ok: false, error: "Faça login." };
  const mac = normalizeMac(rawMac);
  if (!mac) return { ok: false, error: "MAC inválido. Use o formato AA:BB:CC:DD:EE:FF." };
  const pending = await db.macDevice.count({ where: { userId: user.id, status: "PENDING" } });
  if (pending >= 10) return { ok: false, error: "Você já tem muitos dispositivos esperando aprovação." };

  const existing = await db.macDevice.findUnique({ where: { mac } });
  if (existing) {
    if (existing.userId == user.id && existing.status == "REJECTED") {
      await db.macDevice.update({
        where: { id: existing.id },
        data: { status: "PENDING", label: cleanLabel(label), reviewedAt: null, reviewedById: null },
      });
      await audit({ action: "mac.pedir", target: await userTarget(user.id), details: { mac } });
      await alertNewDevice(existing.ownerName);
      return { ok: true };
    }
    return {
      ok: false,
      error: existing.userId == user.id ? "Você já cadastrou esse dispositivo." : "Esse MAC já está cadastrado.",
    };
  }
  const [dbUser, member] = await Promise.all([
    db.user.findUnique({ where: { id: user.id }, select: { name: true } }),
    db.faccaMember.findUnique({ where: { userId: user.id }, select: { id: true, name: true } }),
  ]);
  await db.macDevice.create({
    data: {
      userId: user.id,
      memberId: member?.id ?? null,
      ownerName: member?.name ?? dbUser?.name ?? "",
      label: cleanLabel(label),
      mac,
      status: "PENDING",
    },
  });
  await audit({ action: "mac.pedir", target: await userTarget(user.id), details: { mac } });
  await alertNewDevice(member?.name ?? dbUser?.name ?? "");
  return { ok: true };
};

/** A pessoa tira um dispositivo seu da lista. */
export const removeMyMacDevice = async (id: string): Promise<Result> => {
  const user = await getBetaUser();
  if (!user) return { ok: false, error: "Faça login." };
  const device = await db.macDevice.findFirst({
    where: { AND: [{ id }, await myDevicesWhere(user.id)] },
  });
  if (!device) return { ok: false, error: "Dispositivo não encontrado." };
  await db.macDevice.delete({ where: { id: device.id } });
  await audit({ action: "mac.tirar", target: await userTarget(user.id), details: { mac: device.mac } });
  return { ok: true };
};

// ---------- Gerente ----------

export interface MacGroup {
  key: string;
  name: string;
  memberId: string | null;
  devices: MacDeviceItem[];
}

/** Dispositivos agrupados por membro da FACCA (ou pelo nome). */
export const getMacGroups = async (): Promise<
  { groups: MacGroup[]; members: { id: string; name: string }[] } | undefined
> => {
  if (!(await getManager())) return undefined;
  const [devices, members] = await Promise.all([
    db.macDevice.findMany({
      include: { member: { select: { name: true } } },
      orderBy: { createdAt: "asc" },
    }),
    db.faccaMember.findMany({ select: { id: true, name: true }, orderBy: { name: "asc" } }),
  ]);
  const groups = new Map<string, MacGroup>();
  for (const d of devices) {
    const key = groupKey(d);
    if (!groups.has(key)) {
      groups.set(key, {
        key,
        name: d.member?.name ?? d.ownerName,
        memberId: d.memberId,
        devices: [],
      });
    }
    groups.get(key)!.devices.push(toItem(d));
  }
  return {
    groups: [...groups.values()].sort((x, y) => x.name.localeCompare(y.name, "pt-BR")),
    members,
  };
};

const devicesOfGroup = async (key: string) => {
  const where = groupWhere(key);
  if (where) return db.macDevice.findMany({ where, select: { id: true } });
  const name = key.slice(2);
  const all = await db.macDevice.findMany({
    where: { memberId: null },
    select: { id: true, ownerName: true },
  });
  return all.filter((d) => nameKey(d.ownerName) == name);
};

/** Liga todos os dispositivos de uma pessoa a um membro da FACCA (ou desliga). */
export const setMacGroupMember = async (key: string, memberId: string | null): Promise<Result> => {
  if (!(await getManager())) return { ok: false, error: "Sem permissão." };
  let member: { id: string; name: string } | null = null;
  if (memberId) {
    member = await db.faccaMember.findUnique({ where: { id: memberId }, select: { id: true, name: true } });
    if (!member) return { ok: false, error: "Membro não encontrado." };
  }
  const ids = (await devicesOfGroup(key)).map((d) => d.id);
  if (!ids.length) return { ok: false, error: "Pessoa não encontrada." };
  await db.macDevice.updateMany({
    where: { id: { in: ids } },
    data: member ? { memberId: member.id, ownerName: member.name } : { memberId: null },
  });
  await audit({
    action: member ? "mac.ligar-membro" : "mac.desligar-membro",
    target: member ? { type: "membro", id: member.id, name: member.name } : { type: "mac", name: key },
    details: { dispositivos: ids.length },
  });
  return { ok: true };
};

/** Exclui a pessoa: todos os dispositivos dela saem da lista e do mac.txt. */
export const deleteMacGroup = async (key: string): Promise<Result & { deleted?: number }> => {
  if (!(await getManager())) return { ok: false, error: "Sem permissão." };
  const ids = (await devicesOfGroup(key)).map((d) => d.id);
  if (!ids.length) return { ok: false, error: "Pessoa não encontrada." };
  const { count } = await db.macDevice.deleteMany({ where: { id: { in: ids } } });
  await audit({ action: "mac.excluir-pessoa", target: { type: "mac", name: key }, details: { apagados: count } });
  return { ok: true, deleted: count };
};

const review = async (id: string, status: "APPROVED" | "REJECTED"): Promise<Result> => {
  const manager = await getManager();
  if (!manager) return { ok: false, error: "Sem permissão." };
  const { count } = await db.macDevice.updateMany({
    where: { id },
    data: { status, reviewedById: manager.id, reviewedAt: new Date() },
  });
  if (!count) return { ok: false, error: "Dispositivo não encontrado." };
  const device = await db.macDevice.findUnique({ where: { id } });
  await audit({
    action: status == "APPROVED" ? "mac.aprovar" : "mac.recusar",
    target: { type: "mac", id, name: device?.ownerName },
    details: { mac: device?.mac },
  });
  return { ok: true };
};

export const approveMacDevice = async (id: string) => review(id, "APPROVED");
export const rejectMacDevice = async (id: string) => review(id, "REJECTED");

export const deleteMacDevice = async (id: string): Promise<Result> => {
  if (!(await getManager())) return { ok: false, error: "Sem permissão." };
  const device = await db.macDevice.findUnique({ where: { id: String(id) } });
  await db.macDevice.deleteMany({ where: { id } });
  if (device) {
    await audit({
      action: "mac.apagar",
      target: { type: "mac", id, name: device.ownerName },
      details: { mac: device.mac },
    });
  }
  return { ok: true };
};

/** Gerente cadastra direto (já aprovado). */
export const addMacDevice = async (data: {
  ownerName?: string;
  memberId?: string | null;
  mac: string;
  label?: string;
}): Promise<Result> => {
  const manager = await getManager();
  if (!manager) return { ok: false, error: "Sem permissão." };
  const mac = normalizeMac(data.mac);
  if (!mac) return { ok: false, error: "MAC inválido. Use o formato AA:BB:CC:DD:EE:FF." };
  let ownerName = String(data.ownerName ?? "").trim().slice(0, 80);
  let member: { id: string; name: string; userId?: string | null } | null = null;
  if (data.memberId) {
    member = await db.faccaMember.findUnique({
      where: { id: data.memberId },
      select: { id: true, name: true, userId: true },
    });
    if (!member) return { ok: false, error: "Membro não encontrado." };
  } else if (ownerName) {
    member = await findMemberByName(ownerName);
  }
  if (member) ownerName = member.name;
  if (!ownerName) return { ok: false, error: "Escolha o membro ou informe o nome." };
  if (await db.macDevice.findUnique({ where: { mac } })) {
    return { ok: false, error: "Esse MAC já está cadastrado." };
  }
  await db.macDevice.create({
    data: {
      ownerName,
      memberId: member?.id ?? null,
      userId: member?.userId ?? null,
      mac,
      label: cleanLabel(data.label ?? ""),
      status: "APPROVED",
      reviewedById: manager.id,
      reviewedAt: new Date(),
    },
  });
  await audit({ action: "mac.cadastrar", target: { type: "mac", name: ownerName }, details: { mac } });
  return { ok: true };
};

/**
 * Importa linhas coladas da planilha. Os MACs entram aprovados; os repetidos
 * são ignorados e os inválidos voltam na resposta.
 */
export const importMacDevices = async (
  text: string,
): Promise<
  | { ok: true; created: number; duplicates: number; invalid: { name: string; value: string }[] }
  | { ok: false; error: string }
> => {
  const manager = await getManager();
  if (!manager) return { ok: false, error: "Sem permissão." };
  const rows = parseMacImport(String(text ?? "").slice(0, 200_000));
  if (!rows.length) return { ok: false, error: "Nenhum MAC encontrado no texto." };

  const existing = new Set((await db.macDevice.findMany({ select: { mac: true } })).map((d) => d.mac));
  const invalid: { name: string; value: string }[] = [];
  const members = await db.faccaMember.findMany({ select: { id: true, name: true, userId: true } });
  const memberByKey = new Map(members.map((m) => [nameKey(m.name), m]));
  const toCreate: { ownerName: string; mac: string; memberId: string | null; userId: string | null }[] = [];
  let duplicates = 0;
  for (const row of rows) {
    for (const value of row.invalid) invalid.push({ name: row.name, value });
    for (const mac of row.macs) {
      if (existing.has(mac)) {
        duplicates++;
        continue;
      }
      existing.add(mac);
      const member = memberByKey.get(nameKey(row.name));
      toCreate.push({
        ownerName: member?.name ?? (row.name || "Sem nome").slice(0, 80),
        memberId: member?.id ?? null,
        userId: member?.userId ?? null,
        mac,
      });
    }
  }
  const now = new Date();
  await db.macDevice.createMany({
    data: toCreate.map((d) => ({
      ...d,
      status: "APPROVED" as const,
      reviewedById: manager.id,
      reviewedAt: now,
    })),
    skipDuplicates: true,
  });
  await audit({
    action: "mac.importar",
    target: { type: "mac" },
    details: { criados: toCreate.length, repetidos: duplicates, invalidos: invalid.length },
  });
  return { ok: true, created: toCreate.length, duplicates, invalid };
};

/** Conteúdo do mac.txt com os dispositivos aprovados. */
export const getMacTxt = async (): Promise<string | null> => {
  if (!(await getManager())) return null;
  return approvedMacTxt();
};

// ---------- Roteadores ----------

export interface MacRouterItem {
  id: string;
  name: string;
  tokenHint: string;
  lastFetchAt: string | null;
  upToDate: boolean;
}

export const getMacRouters = async (): Promise<MacRouterItem[] | undefined> => {
  if (!(await getManager())) return undefined;
  const [routers, txt] = await Promise.all([
    db.macRouter.findMany({ orderBy: { createdAt: "asc" } }),
    approvedMacTxt(),
  ]);
  const current = sha256(txt);
  return routers.map((r) => ({
    id: r.id,
    name: r.name,
    tokenHint: r.tokenHint,
    lastFetchAt: r.lastFetchAt?.toISOString() ?? null,
    upToDate: r.lastHash == current,
  }));
};

/** Cadastra um roteador. O token aparece só nesta resposta. */
export const createMacRouter = async (
  name: string,
): Promise<{ ok: true; token: string } | { ok: false; error: string }> => {
  if (!(await getManager())) return { ok: false, error: "Sem permissão." };
  const clean = String(name ?? "").trim().slice(0, 60);
  if (!clean) return { ok: false, error: "Informe o nome do roteador." };
  if (await db.macRouter.findUnique({ where: { name: clean } })) {
    return { ok: false, error: "Já existe um roteador com esse nome." };
  }
  const { token, tokenHash, tokenHint } = newRouterToken();
  const router = await db.macRouter.create({ data: { name: clean, tokenHash, tokenHint } });
  await audit({ action: "roteador.criar", target: { type: "roteador", id: router.id, name: clean } });
  return { ok: true, token };
};

/** Gera um token novo; o antigo para de funcionar na hora. */
export const regenerateMacRouterToken = async (
  id: string,
): Promise<{ ok: true; token: string } | { ok: false; error: string }> => {
  if (!(await getManager())) return { ok: false, error: "Sem permissão." };
  const { token, tokenHash, tokenHint } = newRouterToken();
  const { count } = await db.macRouter.updateMany({ where: { id }, data: { tokenHash, tokenHint } });
  if (!count) return { ok: false, error: "Roteador não encontrado." };
  const router = await db.macRouter.findUnique({ where: { id } });
  await audit({ action: "roteador.novo-token", target: { type: "roteador", id, name: router?.name } });
  return { ok: true, token };
};

export const deleteMacRouter = async (id: string): Promise<Result> => {
  if (!(await getManager())) return { ok: false, error: "Sem permissão." };
  const router = await db.macRouter.findUnique({ where: { id: String(id) } });
  await db.macRouter.deleteMany({ where: { id } });
  if (router) {
    await audit({ action: "roteador.apagar", target: { type: "roteador", id, name: router.name } });
  }
  return { ok: true };
};

/**
 * Ligações sugeridas entre grupos de MAC sem membro e membros da FACCA, só
 * quando o casamento é seguro (ver memberLinking.ts). Só gerentes.
 */
export const getMacLinkSuggestions = async (): Promise<
  { sure: MacLinkSuggestion[]; unsure: string[]; unmatched: string[] } | undefined
> => {
  if (!(await getManager())) return undefined;
  const [devices, members] = await Promise.all([
    db.macDevice.findMany({
      where: { memberId: null },
      select: { ownerName: true, userId: true, memberId: true },
    }),
    db.faccaMember.findMany({ select: { id: true, name: true, userId: true } }),
  ]);
  const groups = new Map<
    string,
    { key: string; ownerName: string; devices: number; userIds: string[] }
  >();
  for (const d of devices) {
    const key = groupKey(d);
    const g = groups.get(key) ?? { key, ownerName: d.ownerName, devices: 0, userIds: [] };
    g.devices++;
    if (d.userId && !g.userIds.includes(d.userId)) g.userIds.push(d.userId);
    groups.set(key, g);
  }
  const result = suggestMacLinks([...groups.values()], members);
  result.sure.sort((a, b) => a.ownerName.localeCompare(b.ownerName, "pt-BR"));
  result.unsure.sort((a, b) => a.localeCompare(b, "pt-BR"));
  result.unmatched.sort((a, b) => a.localeCompare(b, "pt-BR"));
  return result;
};

/**
 * Liga os grupos escolhidos aos membros. Dispositivos sem conta do site
 * passam a ser da conta ligada ao membro, se houver. Só gerentes.
 */
export const applyMacLinks = async (
  pairs: { key: string; memberId: string }[],
): Promise<{ ok: true; linked: number; skipped: number } | { ok: false; error: string }> => {
  if (!(await getManager())) return { ok: false, error: "Sem permissão." };
  if (!Array.isArray(pairs) || !pairs.length) return { ok: false, error: "Nada para ligar." };
  if (pairs.length > 300) return { ok: false, error: "Muitas ligações de uma vez." };
  let linked = 0;
  let skipped = 0;
  for (const pair of pairs) {
    const key = String(pair?.key ?? "");
    const member = await db.faccaMember.findUnique({
      where: { id: String(pair?.memberId ?? "") },
      select: { id: true, name: true, userId: true },
    });
    // só grupos ainda sem membro
    const ids = key.startsWith("n:") ? (await devicesOfGroup(key)).map((d) => d.id) : [];
    if (!member || !ids.length) {
      skipped++;
      continue;
    }
    await db.macDevice.updateMany({
      where: { id: { in: ids } },
      data: { memberId: member.id, ownerName: member.name },
    });
    if (member.userId) {
      await db.macDevice.updateMany({
        where: { id: { in: ids }, userId: null },
        data: { userId: member.userId },
      });
    }
    await audit({
      action: "mac.ligar-membro",
      target: { type: "membro", id: member.id, name: member.name },
      details: { dispositivos: ids.length },
    });
    linked++;
  }
  return { ok: true, linked, skipped };
};
