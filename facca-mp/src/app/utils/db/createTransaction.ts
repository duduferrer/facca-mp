"use server";
import { audit, userTarget } from "@/lib/audit";
import { CartProduct } from "@/app/providers/cartProvider";
import { db } from "@/lib/prisma";
import { Order } from "@prisma/client";
import { getCurrentUser } from "@/lib/auth";

export const addOrderToDB = async (
  cartProducts: CartProduct[],
  userID: string,
) => {
  // Só o próprio usuário logado pode comprar na própria conta
  const user = await getCurrentUser();
  if (!user || user.id !== userID) return false;

  // Itens zerados no carrinho são ignorados; o resto precisa ter
  // quantidade inteira e positiva
  const products = cartProducts.filter((product) => product.quantity !== 0);
  if (
    products.length === 0 ||
    products.some(
      (product) =>
        !Number.isInteger(product.quantity) || product.quantity <= 0,
    )
  ) {
    return false;
  }

  // O desconto é calculado no servidor, a partir do cadastro do usuário
  const discountPercentage = Number(
    process.env.NEXT_PUBLIC_DISCOUNT_PERCENTAGE,
  );
  const discount =
    user.member && Number.isFinite(discountPercentage)
      ? discountPercentage
      : 0;
  try {
    const order: Order = await db.order.create({
      data: {
        userID: userID,
        discount: discount,
        finalPrice: 0,
        productsSum: 0,
        profit: 0,
      },
    });
    let totalPrice = 0; //total price of order, without discounts
    let totalCost = 0;
    await Promise.all(
      products.map(async (product: CartProduct) => {
        const dbProduct = await db.product.findUnique({
          where: {
            id: product.id,
          },
        });
        if (dbProduct != null) {
          await db.productOrder.create({
            data: {
              orderID: order.id,
              productID: product.id,
              price: dbProduct.sellPrice,
              quantity: product.quantity,
              buyPrice: dbProduct.buyPrice,
            },
          });
          totalPrice =
            totalPrice + dbProduct.sellPrice.toNumber() * product.quantity; //store the prices sum of every product
          totalCost =
            totalCost + dbProduct.buyPrice.toNumber() * product.quantity; //store the cost sum of every product

          await db.order.update({
            where: {
              id: order.id,
            },
            data: {
              finalPrice: totalPrice - totalPrice * discount,
              discount: discount,
              productsSum: totalPrice,
              profit: totalPrice - totalPrice * discount - totalCost,
            },
          });
        }
        await db.product.update({
          where: {
            id: product.id,
          },
          data: {
            stock: {
              decrement: product.quantity,
            },
          },
        });
      })
    );
    await db.user.update({
      where: {
        id: userID,
      },
      data: {
        balance: {
          decrement: totalPrice - totalPrice * discount,
        },
      },
    });

    await audit({
      action: "mp.compra",
      target: await userTarget(userID),
      details: {
        pedido: order.id,
        total: totalPrice - totalPrice * discount,
        itens: products.map((p) => ({ produto: p.id, quantidade: p.quantity })),
      },
    });
    return true;
  } catch (error) {
    console.error("Error placing order:", error);
    await audit({ action: "mp.compra", target: await userTarget(userID), error });
    return false;
  }
};
