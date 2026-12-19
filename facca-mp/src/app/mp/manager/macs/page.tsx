import MacManager from "./macManager";

export const metadata = { title: "Endereços MAC" };

const MacsPage = () => (
  <div className="mx-2 mt-4 lg:mx-auto lg:max-w-3xl">
    <h1 className="mb-4 text-center text-lg font-bold">ENDEREÇOS MAC (WI-FI)</h1>
    <MacManager />
  </div>
);

export default MacsPage;
