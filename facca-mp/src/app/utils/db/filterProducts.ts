import CategoryType from "@/app/utils/enumCategories";
import { db } from "@/lib/prisma";
import { Prisma, Product } from "@prisma/client";
import { normalizeSearch, searchTokens } from "@/lib/searchTerms";

/**
 * Lista de produtos da loja, filtrada por categoria e busca, com paginação.
 *
 * Busca: ignora acento, maiúscula e pontuação; cada palavra digitada precisa
 * aparecer em alguma parte do nome (em qualquer ordem), ou o texto pode ser o
 * código de barras. Os nomes que começam com o que foi digitado vêm primeiro.
 *
 * Ordem: o que a pessoa mais comprou nos últimos 180 dias, depois os mais
 * vendidos de todos nos últimos 90 dias, depois o nome.
 *
 * @param userId - quem está vendo (para a ordem pelo consumo); opcional
 */
const productsFiltered = async (
  category: CategoryType,
  page: number = 1,
  limit: number = 30,
  search: string = "",
  userId: string | null = null,
) => {
  const skip = Math.max(0, (page - 1) * limit);
  const tokens = searchTokens(search);
  const phrase = normalizeSearch(search);
  // Escapa % e _ para não virarem curinga no LIKE
  const like = (s: string) => s.replace(/[\\%_]/g, (c) => "\\" + c);
  const name = Prisma.sql`unaccent(lower(p.name))`;

  const conditions: Prisma.Sql[] = [Prisma.sql`p."isVisible" = true`];
  if (category !== "all") conditions.push(Prisma.sql`c.slug = ${category}`);
  for (const token of tokens) {
    conditions.push(
      Prisma.sql`(${name} LIKE ${"%" + like(token) + "%"} OR p.barcode = ${token})`,
    );
  }
  const where = Prisma.join(conditions, " AND ");

  const matchRank = tokens.length
    ? Prisma.sql`CASE
        WHEN p.barcode = ${phrase} THEN 0
        WHEN ${name} LIKE ${like(phrase) + "%"} THEN 1
        WHEN ${name} LIKE ${"% " + like(phrase) + "%"} THEN 2
        ELSE 3 END,`
    : Prisma.empty;

  const [products, countResult] = await Promise.all([
    db.$queryRaw<Product[]>`
      WITH mine AS (
        SELECT po."productID" AS pid, SUM(po.quantity) AS q
        FROM "ProductOrder" po JOIN "Order" o ON o.id = po."orderID"
        WHERE o."userID" = ${userId ?? ""} AND o."timeStamp" >= now() - interval '180 days'
        GROUP BY po."productID"
      ), everyone AS (
        SELECT po."productID" AS pid, SUM(po.quantity) AS q
        FROM "ProductOrder" po JOIN "Order" o ON o.id = po."orderID"
        WHERE o."timeStamp" >= now() - interval '90 days'
        GROUP BY po."productID"
      )
      SELECT p.* FROM "Product" p
      JOIN "Category" c ON p."categoryID" = c.id
      LEFT JOIN mine m ON m.pid = p.id
      LEFT JOIN everyone e ON e.pid = p.id
      WHERE ${where}
      ORDER BY ${matchRank} COALESCE(m.q, 0) DESC, COALESCE(e.q, 0) DESC, p.name ASC, p.id ASC
      LIMIT ${limit} OFFSET ${skip}
    `,
    db.$queryRaw<[{ count: bigint }]>`
      SELECT COUNT(*) AS count FROM "Product" p
      JOIN "Category" c ON p."categoryID" = c.id
      WHERE ${where}
    `,
  ]);

  const total = Number(countResult[0].count);
  return { products, total, hasMore: skip + products.length < total };
};
export default productsFiltered;
