import UserStatements from "./ui/userStatements";
export const dynamic = "force-dynamic";

const StatementsPage = () => {
  return (
    <div className="mt-4 mx-2 lg:mx-auto lg:max-w-4xl">
      <h1 className="font-bold text-lg text-center mb-4">EXTRATO DE USUÁRIO</h1>
      <UserStatements />
    </div>
  );
};

export default StatementsPage;
