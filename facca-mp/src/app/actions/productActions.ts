"use server";

import productsFiltered from "@/app/utils/db/filterProducts";
import CategoryType from "@/app/utils/enumCategories";
import { getCurrentUser } from "@/lib/auth";

/**
 * Server Action to fetch products with optional search and pagination
 * @param category - category slug or "all"
 * @param page - current page (1-indexed)
 * @param search - optional name search term
 */
export async function fetchProducts(
  category: CategoryType,
  page: number,
  search: string,
) {
  // A ordem pelo consumo usa quem está logado (lido da sessão, não do navegador)
  const user = await getCurrentUser();
  return productsFiltered(category, page, 30, String(search ?? "").slice(0, 100), user?.id ?? null);
}
