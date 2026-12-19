"use server";
import { TableOrder } from "@/app/mp/manager/purchases/ui/table";
import { db } from "@/lib/prisma";
import { canManage, getCurrentUser } from "@/lib/auth";
import { DateRange } from "react-day-picker";

export const getOrders = async (
  date: DateRange | undefined,
  userID: string | undefined
) => {
  const user = await getCurrentUser();
  // Só o próprio usuário ou um gerente podem ver as compras.
  // Sem userID a busca traria as compras de todos: só gerente.
  if (!user || (userID !== user.id && !canManage(user.role))) return undefined;
  try {
    const orders = await db.order.findMany({
      orderBy: {
        timeStamp: "desc",
      },
      where: {
        AND: {
          userID: userID,
          timeStamp: {
            lte: date?.to,
            gte: date?.from,
          },
        },
      },
      include: {
        productOrder: {
          include: {
            product: true,
          },
          where: {
            quantity: {
              gt: 0,
            },
          },
        },
      },
    });
    const formattedOrders: TableOrder[] = orders.map((order) => ({
      ...order,
      products: order.productOrder.map((product) => ({
        id: product.product.id,
        name: product.product.name,
        quantity: Number(product.quantity),
        price: Number(product.price),
      })),
    }));
    return formattedOrders;
  } catch (e) {
    console.error("Error getting orders", e);
  }
};
