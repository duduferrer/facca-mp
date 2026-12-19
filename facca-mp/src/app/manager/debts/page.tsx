import getDebtors from "@/app/utils/db/getDebtors";
import DebtorsTable from "./ui/debtorsTable";
export const dynamic = "force-dynamic";

const DebtsPage = async () => {
  const debtors = await getDebtors();
  return (
    <div className="mt-24 mx-2 lg:mx-auto lg:max-w-3xl">
      <h1 className="font-bold text-lg text-center mb-4">QUEM DEVE</h1>
      <DebtorsTable debtors={debtors} />
    </div>
  );
};

export default DebtsPage;
