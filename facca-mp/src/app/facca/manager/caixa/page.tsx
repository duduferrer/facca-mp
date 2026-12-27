import CashManager from "./ui/cashManager";

export const metadata = { title: "Caixa da FACCA" };

const FaccaCashPage = () => (
  <div className="mx-2 mt-4 lg:mx-auto lg:max-w-3xl">
    <h1 className="mb-4 text-center text-lg font-bold">CAIXA DA FACCA</h1>
    <CashManager />
  </div>
);

export default FaccaCashPage;
