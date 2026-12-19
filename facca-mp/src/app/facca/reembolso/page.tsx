import RefundForm from "./refundForm";

export const metadata = { title: "Reembolso" };

const RefundPage = () => (
  <div className="mx-auto max-w-xl space-y-4 px-4 pt-4 pb-8">
    <h1 className="text-2xl font-bold">Reembolso</h1>
    <RefundForm />
  </div>
);

export default RefundPage;
