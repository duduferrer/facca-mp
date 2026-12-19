// Sessão falsa usada nos testes: cada teste escolhe quem está logado
export const session: { current: null | { user: { id: string } } } = {
  current: null,
};

export const loginAs = (userId: string | null) => {
  session.current = userId ? { user: { id: userId } } : null;
};
