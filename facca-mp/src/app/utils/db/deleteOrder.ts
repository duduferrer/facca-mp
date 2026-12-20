"use server";
import { audit, memberTarget, userTarget } from "@/lib/audit";

import { ProductsDeleted } from "@/app/mp/manager/purchases/ui/table";
import { db } from "@/lib/prisma";
import { getManager } from "@/lib/auth";

const deleteOrder = async (
  orderID: string,
  userId: string,
  products: ProductsDeleted[]
) => {
  const manager = await getManager();
  if (!manager) return false;
  try {
    const order = await db.order.findFirst({
      where: {
        id: orderID,
      },
    });

    await db.order.delete({
      where: {
        id: orderID,
      },
    });
    await db.user.update({
      where: {
        id: userId,
      },
      data: {
        balance: {
          increment: order?.finalPrice,
        },
      },
    });
    products.map(async (product) => {
      await db.product.update({
        where: {
          id: product.id,
        },
        data: {
          stock: {
            increment: product.quantity,
          },
        },
      });
    });
    await audit({
      action: "mp.compra.apagar",
      target: await userTarget(userId),
      details: { pedido: orderID, valor: order ? Number(order.finalPrice) : null },
    });
    return true;
  } catch (e) {
    console.error(e + "Nao foi possivel deletar o registro");
    await audit({ action: "mp.compra.apagar", target: await userTarget(userId), error: e });
    return false;
  }
};
export default deleteOrder;
