"use client";
import { SearchIcon, XIcon } from "lucide-react";
import { usePathname, useRouter } from "next/navigation";
import { useSearch } from "@/app/providers/searchProvider";
import { isStorePath } from "@/hooks/use-app-shell";
import { cn } from "@/lib/utils";

// Busca de produtos no cabeçalho: sem acento, por pedaços do nome ou código de
// barras. Na loja a lista filtra enquanto digita; em outra página, digitar
// leva para a loja já com a busca.
const SearchBar = ({ className }: { className?: string }) => {
  const { term, setTerm, submit } = useSearch();
  const pathname = usePathname();
  const router = useRouter();
  const goToStore = () => {
    if (!isStorePath(pathname)) router.push("/mp");
  };
  return (
    <form
      role="search"
      className={cn("relative flex min-w-0", className)}
      onSubmit={(e) => {
        e.preventDefault();
        goToStore();
        submit();
        (document.activeElement as HTMLElement | null)?.blur(); // fecha o teclado
      }}
    >
      <SearchIcon className="pointer-events-none absolute left-4 top-1/2 size-5 -translate-y-1/2 text-muted-foreground" />
      <input
        type="search"
        enterKeyHint="search"
        autoComplete="off"
        aria-label="Buscar produto ou código de barras"
        className="h-11 w-full min-w-0 rounded-full border border-border bg-background pl-11 pr-10 text-base shadow-sm outline-none placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring [&::-webkit-search-cancel-button]:hidden"
        placeholder="Buscar na facca"
        onChange={(e) => {
          setTerm(e.target.value);
          if (e.target.value) goToStore();
        }}
        value={term}
        maxLength={100}
      />
      {term ? (
        <button
          type="button"
          aria-label="Limpar busca"
          className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-muted-foreground"
          onClick={() => setTerm("")}
        >
          <XIcon className="size-4" />
        </button>
      ) : (
        <></>
      )}
    </form>
  );
};

export default SearchBar;
