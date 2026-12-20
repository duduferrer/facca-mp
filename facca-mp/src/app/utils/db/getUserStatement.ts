"use server";
import { db } from "@/lib/prisma";
import { canManage, getCurrentUser } from "@/lib/auth";

const getUserStatement = async (userID: string) => {
  const user = await getCurrentUser();
  // Só o próprio usuário ou um gerente podem ver o extrato
  if (!user || (user.id !== userID && !canManage(user.role))) return [];
  const statement = db.financialOperation.findMany({
    where: {
      userID: {
        equals: userID,
      },
    },
    // Os mais recentes primeiro
    orderBy: { timeStamp: "desc" },
  });
  return statement;
};

export default getUserStatement;
