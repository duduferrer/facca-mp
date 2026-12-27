"use client";

import Products from "@/components/productsList";
import { useSearch } from "@/app/providers/searchProvider";
import { useEffect, useRef, useState } from "react";
import { Product } from "@prisma/client";
import { fetchProducts } from "@/app/actions/productActions";
import CategoryType from "@/app/utils/enumCategories";
import { Loader2Icon } from "lucide-react";

type Props = {
  products: Product[];
  initialHasMore: boolean;
  /** Faixa do alto: abas de categoria, saldo e atalhos. */
  top: React.ReactNode;
  children?: React.ReactNode;
  categoryName: string;
  category: CategoryType;
};

export const dynamic = "force-dynamic";
export default function HomeClient({
  products: initialProducts,
  initialHasMore,
  top,
  children,
  categoryName,
  category,
}: Props) {
  const [products, setProducts] = useState<Product[]>(initialProducts);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(initialHasMore);
  const [isLoading, setIsLoading] = useState(false);
  // A busca fica no cabeçalho (em todas as páginas); aqui só lemos o texto.
  const { term: searchTerm, submitCount } = useSearch();

  const sentinelRef = useRef<HTMLDivElement>(null);
  const searchTimeoutRef = useRef<ReturnType<typeof setTimeout>>();
  const isLoadingRef = useRef(false);
  // Bloqueia o IntersectionObserver enquanto o debounce de busca está pendente
  const isSearchingRef = useRef(false);
  // Evita o fetch desnecessário no primeiro render (produtos já vêm do SSR)
  const isMountedRef = useRef(false);

  // Cada busca ganha um número; resposta de uma busca antiga é ignorada
  const requestIdRef = useRef(0);

  const runSearch = async (term: string) => {
    const requestId = ++requestIdRef.current;
    isLoadingRef.current = true;
    setIsLoading(true);
    const result = await fetchProducts(category, 1, term.trim());
    if (requestId != requestIdRef.current) return; // chegou depois de outra
    setProducts(result.products);
    setPage(1);
    setHasMore(result.hasMore);
    isLoadingRef.current = false;
    isSearchingRef.current = false; // libera o scroll após a busca
    setIsLoading(false);
  };

  // Busca com debounce ao mudar o searchTerm
  useEffect(() => {
    if (!isMountedRef.current) {
      isMountedRef.current = true;
      // Chegou aqui com busca já digitada (de outra página): busca na hora.
      if (searchTerm.trim()) runSearch(searchTerm);
      return;
    }

    // Sinaliza que uma busca está em andamento — bloqueia o scroll
    isSearchingRef.current = true;
    clearTimeout(searchTimeoutRef.current);
    searchTimeoutRef.current = setTimeout(() => runSearch(searchTerm), 300);

    return () => clearTimeout(searchTimeoutRef.current);
  }, [searchTerm, category]);

  // Enter na busca do cabeçalho: busca na hora, sem esperar
  const lastSubmitRef = useRef(submitCount);
  useEffect(() => {
    if (submitCount == lastSubmitRef.current) return;
    lastSubmitRef.current = submitCount;
    clearTimeout(searchTimeoutRef.current);
    isSearchingRef.current = true;
    runSearch(searchTerm);
  }, [submitCount]);

  // Infinite scroll via IntersectionObserver
  useEffect(() => {
    const sentinel = sentinelRef.current;
    if (!sentinel) return;

    const observer = new IntersectionObserver(
      async ([entry]) => {
        // Não executa se: fora da tela, carregando, buscando ou sem mais páginas
        if (
          !entry.isIntersecting ||
          isLoadingRef.current ||
          isSearchingRef.current ||
          !hasMore
        )
          return;

        isLoadingRef.current = true;
        setIsLoading(true);
        const nextPage = page + 1;
        const requestId = requestIdRef.current;
        const result = await fetchProducts(category, nextPage, searchTerm.trim());
        if (requestId != requestIdRef.current) {
          isLoadingRef.current = false;
          return; // a busca mudou enquanto carregava
        }
        setProducts((prev) => [...prev, ...result.products]);
        setPage(nextPage);
        setHasMore(result.hasMore);
        isLoadingRef.current = false;
        setIsLoading(false);
      },
      { threshold: 0.1 },
    );

    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [hasMore, page, searchTerm, category]);

  const searching = !!searchTerm.trim();
  return (
    <>
      {/* faixa na cor do cabeçalho, que some no fundo, como a faixa amarela do Mercado Livre */}
      <div className="bg-gradient-to-b from-card from-60% to-background pb-4">
        <div className="mx-auto max-w-6xl px-3 md:px-6">{top}</div>
      </div>
      <div className="mx-auto max-w-6xl px-2 md:px-6">
        {children}
        <div className="mt-2 block max-w-full">
          <h2 className="mb-3 px-1 text-lg">
            {searching ? `Resultados para "${searchTerm.trim()}"` : categoryName}
          </h2>
          <Products products={products} />

          {!isLoading && !products.length ? (
            <p className="py-6 text-center text-sm text-muted-foreground">
              Nenhum produto encontrado
              {searching ? ` para "${searchTerm.trim()}"` : ""}.
            </p>
          ) : (
            <></>
          )}

          {/* Sentinel para disparar o infinite scroll */}
          <div ref={sentinelRef} className="h-4 w-full" />

          {/* Spinner de carregamento */}
          {isLoading && (
            <div className="flex justify-center py-4">
              <Loader2Icon
                className="animate-spin text-muted-foreground"
                size={24}
              />
            </div>
          )}

          {/* Mensagem de fim da lista */}
          {!hasMore && !isLoading && products.length > 0 && (
            <p className="text-center text-sm text-muted-foreground py-4">
              Todos os produtos foram carregados
            </p>
          )}
        </div>
      </div>
    </>
  );
}
//TODO adicionar categoria de favoritos
