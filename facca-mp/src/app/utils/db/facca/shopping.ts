"use server";
import { audit, memberTarget, userTarget } from "@/lib/audit";
import { db } from "@/lib/prisma";
import { getManager } from "@/lib/auth";
import { roundMoney, todayDateInBrazil } from "@/lib/faccaFees";
import { bestProductMatch, ShoppingItem, slugify } from "@/lib/shoppingList";
import { PURCHASE_DISCOUNT } from "@/lib/faccaCash";
import { isImageLink } from "@/lib/imageSearch";
import { cleanText } from "./shared";

export interface ShoppingProduct {
  id: string;
  name: string;
  buyPrice: number;
  sellPrice: number;
  stock: number;
}

/**
 * Produtos do site, categorias e, para cada item da lista, o produto mais
 * parecido. Só gerentes.
 */
export const previewShoppingList = async (
  items: ShoppingItem[],
): Promise<
  | {
      products: ShoppingProduct[];
      categories: { id: string; name: string }[];
      suggestions: (string | null)[];
    }
  | undefined
> => {
  const manager = await getManager();
  if (!manager || !Array.isArray(items) || items.length > 300) return undefined;
  const [products, categories] = await Promise.all([
    db.product.findMany({ orderBy: { name: "asc" } }),
    db.category.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true } }),
  ]);
  const list = products.map((p) => ({
    id: p.id,
    name: p.name,
    buyPrice: Number(p.buyPrice),
    sellPrice: Number(p.sellPrice),
    stock: p.stock,
  }));
  return {
    products: list,
    categories,
    suggestions: items.map((item) => bestProductMatch(list, String(item.name))?.id ?? null),
  };
};

export interface ShoppingLine {
  name: string;
  total: number;
  quantity: number;
  isMP: boolean;
  // Só para itens do MP:
  productId?: string; // produto que já existe
  newProduct?: { name: string; categoryId: string; sellPrice: number; imageURL?: string };
  stockQuantity?: number; // quantas unidades entram no estoque
  updateCost?: boolean; // atualiza o custo do produto com o desta compra
  newSellPrice?: number; // atualiza o preço de venda do produto que já existe
}

/**
 * Lança cada item como gasto (FACCA ou MP). Nos itens do MP, soma as
 * unidades ao estoque do produto e, se pedido, atualiza o custo; produtos
 * novos são cadastrados com custo = total / unidades. O desconto da compra
 * não muda os itens: entra como um gasto negativo nas compras do dia. Só
 * gerentes.
 */
export const applyShoppingList = async (
  lines: ShoppingLine[],
  discount = 0,
): Promise<
  | { ok: true; expenses: number; products: number; created: number; discount: number }
  | { ok: false; error: string }
> => {
  const manager = await getManager();
  if (!manager) return { ok: false, error: "Sem permissão." };
  if (!Array.isArray(lines) || !lines.length || lines.length > 300) {
    return { ok: false, error: "A lista está vazia." };
  }
  for (const line of lines) {
    const total = Number(line?.total);
    if (!cleanText(line?.name, 200) || !Number.isFinite(total) || total <= 0 || total > 9999.99) {
      return { ok: false, error: `Valor inválido em "${line?.name ?? ""}".` };
    }
    if (!line.isMP) continue;
    const units = Number(line.stockQuantity);
    if (!Number.isInteger(units) || units < 1 || units > 10000) {
      return { ok: false, error: `Quantidade para o estoque inválida em "${line.name}".` };
    }
    if (line.newProduct) {
      const sell = Number(line.newProduct.sellPrice);
      if (!cleanText(line.newProduct.name, 120) || !Number.isFinite(sell) || sell <= 0) {
        return { ok: false, error: `Confira o produto novo "${line.name}".` };
      }
      if (line.newProduct.imageURL && !isImageLink(String(line.newProduct.imageURL))) {
        return { ok: false, error: `Endereço da foto inválido em "${line.newProduct.name}".` };
      }
      if (!line.newProduct.categoryId) {
        return { ok: false, error: `Escolha a categoria de "${line.newProduct.name}".` };
      }
    }
    if (line.newSellPrice !== undefined && line.newSellPrice !== null) {
      const sell = Number(line.newSellPrice);
      if (!Number.isFinite(sell) || sell <= 0 || sell > 9999.99) {
        return { ok: false, error: `Preço de venda inválido em "${line.name}".` };
      }
    }
  }

  const listTotal = roundMoney(lines.reduce((sum, l) => sum + Number(l.total), 0));
  const discountValue = roundMoney(Number(discount) || 0);
  if (!Number.isFinite(discountValue) || discountValue < 0) {
    return { ok: false, error: "Desconto inválido." };
  }
  if (discountValue > listTotal) {
    return { ok: false, error: "O desconto não pode passar do total da compra." };
  }

  try {
    const day = todayDateInBrazil();
    const result = await db.$transaction(async (tx) => {
      let products = 0;
      let created = 0;
      for (const line of lines) {
        const name = cleanText(line.name, 200)!;
        const total = roundMoney(Number(line.total));
        await tx.fACCAOperation.create({
          data: {
            type: "OUTCOME",
            date: day,
            isPurchase: true,
            value: total,
            isMP: !!line.isMP,
            observation: `Compra: ${name} (${Number(line.quantity) || 1}x)`,
            transactionBy: manager.id,
          },
        });
        if (!line.isMP) continue;
        const units = Number(line.stockQuantity);
        const unitCost = roundMoney(total / units);
        if (line.newProduct) {
          const category = await tx.category.findUnique({
            where: { id: line.newProduct.categoryId },
          });
          if (!category) throw new Error("Categoria não encontrada.");
          const productName = cleanText(line.newProduct.name, 120)!;
          await tx.product.create({
            data: {
              name: productName,
              slug: slugify(productName),
              categoryID: category.id,
              buyPrice: unitCost,
              sellPrice: roundMoney(Number(line.newProduct.sellPrice)),
              stock: units,
              barcode: "",
              imageURL: line.newProduct.imageURL
                ? String(line.newProduct.imageURL).trim()
                : null,
            },
          });
          created++;
        } else if (line.productId) {
          const updated = await tx.product.updateMany({
            where: { id: line.productId },
            data: {
              stock: { increment: units },
              ...(line.updateCost ? { buyPrice: unitCost } : {}),
              ...(line.newSellPrice ? { sellPrice: roundMoney(Number(line.newSellPrice)) } : {}),
            },
          });
          if (!updated.count) throw new Error("Produto não encontrado.");
          products++;
        }
      }
      if (discountValue > 0) {
        await tx.fACCAOperation.create({
          data: {
            type: "OUTCOME",
            date: day,
            isPurchase: true,
            value: -discountValue,
            isMP: false,
            observation: PURCHASE_DISCOUNT,
            transactionBy: manager.id,
          },
        });
      }
      return {
        ok: true as const,
        expenses: lines.length,
        products,
        created,
        discount: discountValue,
      };
    });
    await audit({
      action: "compras.lancar-lista",
      target: { type: "caixa" },
      details: {
        itens: lines.map((l) => ({
          nome: l.name,
          total: Number(l.total),
          mp: !!l.isMP,
          unidades: l.isMP ? Number(l.stockQuantity) : undefined,
          novoCusto: l.isMP && l.updateCost ? true : undefined,
          novoPreco: l.newSellPrice ? Number(l.newSellPrice) : undefined,
        })),
        desconto: discountValue || undefined,
        produtosAtualizados: result.products,
        produtosNovos: result.created,
      },
    });
    return result;
  } catch (e) {
    console.error("Erro ao lançar lista de compras " + e);
    await audit({ action: "compras.lancar-lista", error: e, details: { itens: lines.length } });
    return { ok: false, error: "Não foi possível lançar a lista. Nada foi gravado." };
  }
};

export interface FaccaExpense {
  id: string;
  date: string;
  value: number;
  isMP: boolean;
  type: "INCOME" | "OUTCOME";
  observation: string | null;
}

/** Últimos lançamentos de caixa da FACCA (gastos e entradas). Só gerentes. */
export const getFaccaExpenses = async (): Promise<FaccaExpense[] | undefined> => {
  const manager = await getManager();
  if (!manager) return undefined;
  const ops = await db.fACCAOperation.findMany({
    orderBy: [{ date: "desc" }, { timeStamp: "desc" }],
    take: 50,
  });
  return ops.map((op) => ({
    id: op.id,
    date: op.date.toISOString().slice(0, 10),
    value: Number(op.value),
    isMP: op.isMP,
    type: op.type,
    observation: op.observation,
  }));
};
