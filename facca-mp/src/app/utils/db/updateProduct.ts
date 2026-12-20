"use server";
import { audit, memberTarget, userTarget } from "@/lib/audit";
import { db } from "@/lib/prisma";
import { getManager } from "@/lib/auth";

export interface UpdateProduct {
  productId: string;
  name: string;
  buyPrice: number;
  sellPrice: number;
  barcode: string | null;
  stockLoss: number;
  imageURL: string | null;
  stock: number;
}

const updateProductDB = async (product: UpdateProduct) => {
  const manager = await getManager();
  if (!manager) return false;
  try {
    await db.product.update({
      where: {
        id: product.productId,
      },
      data: {
        name: product.name.trim(),
        buyPrice: product.buyPrice,
        sellPrice: product.sellPrice,
        barcode: product.barcode ? product.barcode.trim() : "",
        imageURL: product.imageURL,
        stock: product.stock,
      },
    });
    await db.productLosses.create({
      data: {
        quantity: product.stockLoss,
        productID: product.productId,
      },
    });
    await audit({
      action: "produto.editar",
      target: { type: "produto", id: product.productId, name: product.name.trim() },
      details: {
        compra: product.buyPrice,
        venda: product.sellPrice,
        estoque: product.stock,
        perda: product.stockLoss,
      },
    });
    return true;
  } catch (e) {
    console.log(e + " Nao foi possivel atualizar o produto");
    await audit({
      action: "produto.editar",
      target: { type: "produto", id: product.productId, name: product.name },
      error: e,
    });
    return false;
  }
};

export default updateProductDB;
