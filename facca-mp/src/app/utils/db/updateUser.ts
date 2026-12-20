"use server";
import { audit, memberTarget, userTarget } from "@/lib/audit";
import { db } from "@/lib/prisma";
import { getManager } from "@/lib/auth";

export interface UpdateUser {
  id: string;
  name: string;
  role: "ADMIN" | "USER" | "MASTER";
  member: boolean;
  urlPhoto: string;
}

const updateUserDB = async (user: UpdateUser) => {
  const manager = await getManager();
  if (!manager) return false;
  try {
    const before = await db.user.findUnique({ where: { id: user.id } });
    await db.user.update({
      where: {
        id: user.id,
      },
      data: {
        name: user.name.trim(),
        role: user.role,
        member: user.member,
        image: user.urlPhoto,
      },
    });
    await audit({
      action: "usuario.editar",
      target: { type: "usuario", id: user.id, name: user.name.trim() },
      details: {
        antes: { nome: before?.name, tipo: before?.role, membro: before?.member },
        depois: { nome: user.name.trim(), tipo: user.role, membro: user.member },
      },
    });
    return true;
  } catch (e) {
    console.log(e + " Nao foi possivel atualizar o usuario");
    await audit({ action: "usuario.editar", target: await userTarget(user.id), error: e });
    return false;
  }
};

export default updateUserDB;
