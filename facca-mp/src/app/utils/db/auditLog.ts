"use server";
import { db } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { canReadAuditLog } from "@/lib/audit";
import { Prisma } from "@prisma/client";

export interface AuditRow {
  id: string;
  createdAt: string;
  action: string;
  actorName: string | null;
  targetType: string | null;
  targetName: string | null;
  os: string | null;
  error: string | null;
  details: string | null;
}

const AUDIT_PAGE_SIZE = 50;

/** Registro do site, mais novo primeiro, 50 por página. Só gerentes. */
export const getAuditLog = async (
  page = 0,
  search = "",
  onlyErrors = false,
): Promise<{ rows: AuditRow[]; total: number; pageSize: number } | undefined> => {
  const user = await getCurrentUser();
  if (!user || !canReadAuditLog(user.role)) return undefined;
  const text = String(search ?? "")
    .trim()
    .slice(0, 100);
  const where: Prisma.AuditLogWhereInput = {
    ...(onlyErrors ? { error: { not: null } } : {}),
    ...(text
      ? {
          OR: [
            { action: { contains: text, mode: "insensitive" } },
            { actorName: { contains: text, mode: "insensitive" } },
            { targetName: { contains: text, mode: "insensitive" } },
          ],
        }
      : {}),
  };
  const pageNumber = Math.max(0, Math.floor(Number(page)) || 0);
  const [rows, total] = await Promise.all([
    db.auditLog.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: pageNumber * AUDIT_PAGE_SIZE,
      take: AUDIT_PAGE_SIZE,
    }),
    db.auditLog.count({ where }),
  ]);
  return {
    total,
    pageSize: AUDIT_PAGE_SIZE,
    rows: rows.map((r) => ({
      id: r.id,
      createdAt: r.createdAt.toISOString(),
      action: r.action,
      actorName: r.actorName,
      targetType: r.targetType,
      targetName: r.targetName,
      os: r.os,
      error: r.error,
      details: r.details ? JSON.stringify(r.details) : null,
    })),
  };
};
