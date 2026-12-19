"use client";
import { SearchIcon, XIcon } from "lucide-react";
import { Input } from "./ui/input";

type SearchBarProps = {
  setSearchTerm: (value: string) => void;
  searchTerm: string;
  onSubmit?: () => void;
};

// Busca de produtos: sem acento, por pedaços do nome ou código de barras.
const SearchBar = ({ setSearchTerm, searchTerm, onSubmit }: SearchBarProps) => {
  return (
    <form
      role="search"
      className="relative flex py-4"
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit?.();
        (document.activeElement as HTMLElement | null)?.blur(); // fecha o teclado
      }}
    >
      <SearchIcon className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
      <Input
        type="search"
        enterKeyHint="search"
        autoComplete="off"
        className="pl-9 pr-9"
        placeholder="Buscar produto ou código de barras"
        onChange={(e) => setSearchTerm(e.target.value)}
        value={searchTerm}
        maxLength={100}
      />
      {searchTerm ? (
        <button
          type="button"
          aria-label="Limpar busca"
          className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground"
          onClick={() => setSearchTerm("")}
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
