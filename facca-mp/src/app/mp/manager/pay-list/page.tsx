import PayListManager from "./payListManager";

export const metadata = { title: "Pagar para alguém" };

const PayListPage = () => (
  <div className="mx-2 mt-4 lg:mx-auto lg:max-w-3xl">
    <h1 className="mb-4 text-center text-lg font-bold">PAGAR PARA ALGUÉM</h1>
    <PayListManager />
  </div>
);

export default PayListPage;
