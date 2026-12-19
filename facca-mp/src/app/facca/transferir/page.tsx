import TransferForm from "./transferForm";

export const metadata = { title: "Transferir saldo" };

const TransferPage = () => (
  <div className="mx-auto max-w-xl space-y-4 px-4 pt-4 pb-8">
    <h1 className="text-2xl font-bold">Transferir saldo</h1>
    <TransferForm />
  </div>
);

export default TransferPage;
