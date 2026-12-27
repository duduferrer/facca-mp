"use client";

import { createContext, ReactNode, useContext, useState } from "react";

// O texto da busca fica aqui para a barra no cabeçalho (em todas as páginas)
// e a lista de produtos da loja usarem o mesmo valor.
type SearchContextValue = {
  term: string;
  setTerm: (value: string) => void;
  /** Aumenta a cada Enter: a lista busca na hora, sem esperar. */
  submitCount: number;
  submit: () => void;
};

const SearchContext = createContext<SearchContextValue>({
  term: "",
  setTerm: () => {},
  submitCount: 0,
  submit: () => {},
});

export const useSearch = () => useContext(SearchContext);

const SearchProvider = ({ children }: { children: ReactNode }) => {
  const [term, setTerm] = useState("");
  const [submitCount, setSubmitCount] = useState(0);
  return (
    <SearchContext.Provider
      value={{ term, setTerm, submitCount, submit: () => setSubmitCount((n) => n + 1) }}
    >
      {children}
    </SearchContext.Provider>
  );
};

export default SearchProvider;
