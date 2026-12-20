"use server";
import { audit, memberTarget, userTarget } from "@/lib/audit";
import { db } from "@/lib/prisma";
import { getManager } from "@/lib/auth";

export interface CreateProductI {
  name: string;
  buyPrice: number;
  sellPrice: number;
  barcode: string | null;
  imageURL: string | null;
  stock: number;
  category: string;
}

const createProductDB = async (product: CreateProductI) => {
  const manager = await getManager();
  if (!manager) return false;
  console.log("entrou cpdb");
  const slug = product.name.replace(" ", "-");
  console.log(slug);
  try {
    await db.product.create({
      data: {
        name: product.name.trim(),
        buyPrice: product.buyPrice,
        sellPrice: product.sellPrice,
        barcode: product.barcode ? product.barcode.trim() : "",
        imageURL: product.imageURL,
        stock: product.stock,
        slug: slug,
        categoryID: product.category,
      },
    });
    await audit({
      action: "produto.criar",
      target: { type: "produto", name: product.name.trim() },
      details: { compra: product.buyPrice, venda: product.sellPrice, estoque: product.stock },
    });
    return true;
  } catch (e) {
    console.log(e + " Nao foi possivel criar o produto");
    await audit({
      action: "produto.criar",
      target: { type: "produto", name: product.name },
      error: e,
    });
    return false;
  }
};

export default createProductDB;
