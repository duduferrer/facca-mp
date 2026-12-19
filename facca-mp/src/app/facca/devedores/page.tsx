import { Card } from "@/components/ui/card";
import { BRL } from "@/app/utils/convertAsCurrency";
import { getDebtorsLists, PublicDebtor } from "@/app/utils/db/debtorsList";
import LoginButton from "../ui/loginButton";

export const metadata = { title: "Quem deve" };
export const dynamic = "force-dynamic";

const List = ({ title, debtors }: { title: string; debtors: PublicDebtor[] }) => {
  const total = debtors.reduce((sum, d) => sum + d.debt, 0);
  return (
    <Card className="p-4">
      <div className="mb-2 flex items-baseline justify-between">
        <h2 className="font-semibold">{title}</h2>
        <span className="text-sm text-secondary-foreground">
          {debtors.length ? `Total ${BRL.format(total)}` : ""}
        </span>
      </div>
      {debtors.length ? (
        <table className="w-full text-sm">
          <tbody>
            {debtors.map((d, i) => (
              <tr key={i} className={`border-b last:border-0 ${d.isMe ? "font-semibold" : ""}`}>
                <td className="py-1">{d.name}</td>
                <td className="py-1 text-right text-red-600">{BRL.format(d.debt)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <p className="text-sm text-secondary-foreground">Ninguém está devendo.</p>
      )}
    </Card>
  );
};

const DebtorsPage = async () => {
  const lists = await getDebtorsLists();
  return (
    <div className="mx-auto max-w-3xl space-y-4 px-4 pt-4 pb-8">
      <h1 className="text-2xl font-bold">Quem deve</h1>
      {lists ? (
        <div className="grid gap-4 md:grid-cols-2">
          <List title="FACCA" debtors={lists.facca} />
          <List title="Marketplace" debtors={lists.mp} />
        </div>
      ) : (
        <Card className="space-y-4 p-4">
          <p className="text-sm text-secondary-foreground">
            Entre com a sua conta para ver quem está devendo.
          </p>
          <LoginButton />
        </Card>
      )}
    </div>
  );
};

export default DebtorsPage;
