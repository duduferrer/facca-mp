"use server";
import { db } from "@/lib/prisma";
import { getManager } from "@/lib/auth";
import { User } from "@prisma/client";

const getUsers = async () => {
  const manager = await getManager();
  if (!manager) return undefined;
  try {
    const users: User[] = await db.user.findMany({});
    return users;
  } catch (e) {
    console.error("Erro ao buscar usuarios" + e);
  }
};
export default getUsers;
