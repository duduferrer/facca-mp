"use server";
import { audit, memberTarget, userTarget } from "@/lib/audit";
import { db } from "@/lib/prisma";
import { getManager } from "@/lib/auth";

const setProductNotVisible = async (productId: string) => {
  const manager = await getManager();
  if (!manager) return false;
  try {
    const product = await db.product.update({
      where: {
        id: productId,
      },
      data: {
        isVisible: false,
      },
    });
    await audit({
      action: "produto.esconder",
      target: { type: "produto", id: productId, name: product.name },
    });
    return true;
  } catch (e) {
    console.log("Nao foi possivel deletar" + e);
    await audit({
      action: "produto.esconder",
      target: { type: "produto", id: productId },
      error: e,
    });
    return false;
  }
};
export default setProductNotVisible;
