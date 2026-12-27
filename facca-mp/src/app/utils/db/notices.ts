"use server";
import { db } from "@/lib/prisma";
import { getBetaUser } from "@/lib/beta";

export type MyNotice = {
  id: string;
  kind: string;
  title: string;
  body: string;
  path: string;
  createdAt: string;
  read: boolean;
};

const LIST_LIMIT = 100;

/** Quantos avisos a pessoa logada ainda não leu (null: sem acesso). */
export const getMyUnreadNoticeCount = async (): Promise<number | null> => {
  const user = await getBetaUser();
  if (!user) return null;
  return db.notice.count({ where: { userId: user.id, readAt: null } });
};

/** Avisos da pessoa logada, do mais novo ao mais antigo (os últimos 100). */
export const getMyNotices = async (): Promise<MyNotice[] | null> => {
  const user = await getBetaUser();
  if (!user) return null;
  const rows = await db.notice.findMany({
    where: { userId: user.id },
    orderBy: { createdAt: "desc" },
    take: LIST_LIMIT,
  });
  return rows.map((n) => ({
    id: n.id,
    kind: n.kind,
    title: n.title,
    body: n.body,
    path: n.path,
    createdAt: n.createdAt.toISOString(),
    read: !!n.readAt,
  }));
};

/** Marca como lidos todos os avisos da pessoa logada. */
export const markMyNoticesRead = async (): Promise<{ ok: boolean }> => {
  const user = await getBetaUser();
  if (!user) return { ok: false };
  await db.notice.updateMany({
    where: { userId: user.id, readAt: null },
    data: { readAt: new Date() },
  });
  return { ok: true };
};
