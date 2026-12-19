import LinksManager from "./linksManager";

export const metadata = { title: "Ligação de contas" };

const LinksPage = () => (
  <div className="mx-2 mt-4 lg:mx-auto lg:max-w-3xl">
    <h1 className="mb-4 text-center text-lg font-bold">LIGAÇÃO DE CONTAS</h1>
    <LinksManager />
  </div>
);

export default LinksPage;
