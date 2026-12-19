"use server";
import { db } from "@/lib/prisma";
import { getManager } from "@/lib/auth";

const setProductNotVisible = async (productId: string) => {
  const manager = await getManager();
  if (!manager) return false;
  try {
    await db.product.update({
      where: {
        id: productId,
      },
      data: {
        isVisible: false,
      },
    });
    return true;
  } catch (e) {
    console.log("Nao foi possivel deletar" + e);
    return false;
  }
};
export default setProductNotVisible;
