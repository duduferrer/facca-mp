import AccountMerger from "./ui/accountMerger";
export const dynamic = "force-dynamic";

const MergePage = () => {
  return (
    <div className="mt-24 mx-2 lg:mx-auto lg:max-w-3xl">
      <h1 className="font-bold text-lg text-center mb-4">JUNTAR CONTAS</h1>
      <AccountMerger />
    </div>
  );
};

export default MergePage;
