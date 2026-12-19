import StatementImporter from "./ui/statementImporter";
export const dynamic = "force-dynamic";

const ImportPage = () => {
  return (
    <div className="mt-24 mx-2 lg:mx-auto lg:max-w-4xl">
      <h1 className="font-bold text-lg text-center mb-4">IMPORTAR EXTRATO</h1>
      <StatementImporter />
    </div>
  );
};

export default ImportPage;
