import { Card } from "@/components/ui/card";
import { BRL } from "@/app/utils/convertAsCurrency";
import { getDebtorsLists, PublicDebtor } from "@/app/utils/db/debtorsList";
import LoginButton from "../ui/loginButton";

export const metadata = { title: "Quem deve" };
export const dynamic = "force-dynamic";

// Data e hora no horário de Brasília, ex.: "19/12/2026 às 22:15"
const when = (iso: string) => {
  const parts = new Date(iso).toLocaleString("pt-BR", {
    timeZone: "America/Sao_Paulo",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
  return parts.replace(", ", " às ");
};

const List = ({
  title,
  debtors,
  updatedAt,
}: {
  title: string;
  debtors: PublicDebtor[];
  updatedAt: string | null;
}) => {
  const total = debtors.reduce((sum, d) => sum + d.debt, 0);
  return (
    <Card className="p-4">
      <div className="mb-2 flex items-baseline justify-between gap-2">
        <h2 className="font-semibold">
          {title}
          {updatedAt ? (
            <span className="ml-2 text-xs font-normal text-secondary-foreground">
              atualizado em {when(updatedAt)}
            </span>
          ) : (
            <></>
          )}
        </h2>
        <span className="text-sm text-secondary-foreground">
          {debtors.length ? `Total ${BRL.format(total)}` : ""}
        </span>
      </div>
      {debtors.length ? (
        <table className="w-full text-sm">
          <tbody>
            {debtors.map((d, i) => (
              <tr
                key={i}
                className={`border-b last:border-0 ${d.isMe ? "bg-amber-400/25 font-extrabold" : ""}`}
              >
                <td className={`py-1 ${d.isMe ? "pl-2" : ""}`}>{d.name}</td>
                <td className={`py-1 text-right text-red-600 ${d.isMe ? "pr-2" : ""}`}>
                  {BRL.format(d.debt)}
                </td>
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
          <List title="FACCA" debtors={lists.facca} updatedAt={lists.faccaUpdatedAt} />
          <List title="Marketplace" debtors={lists.mp} updatedAt={lists.mpUpdatedAt} />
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
