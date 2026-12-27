import Link from "next/link";
import { ChevronLeftIcon, ChevronRightIcon, ShieldCheckIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { getFaccaOverview } from "@/app/utils/db/facca/overview";
import { getFaccaCashTotals } from "@/app/utils/db/facca/cash";
import { BRL } from "@/app/utils/convertAsCurrency";
import { MONTHS } from "@/lib/faccaFees";
import LoginButton from "./ui/loginButton";
import LinkRequestCard from "./ui/linkRequestCard";
import MembersTable from "./ui/membersTable";
import MyAbsences from "./ui/myAbsences";
import YearSelect from "./ui/yearSelect";
import ReturnButton from "./ui/returnButton";

export const metadata = { title: "FACCA" };
export const dynamic = "force-dynamic";

const money = (value: number | null) => (value === null ? "–" : BRL.format(value));
// saldo negativo em vermelho e positivo em verde, nas cores do tema (funcionam no claro e no escuro)
const balanceClass = (value: number) =>
  value < 0 ? "text-destructive" : value > 0 ? "text-success" : "";

const FaccaPage = async ({
  searchParams,
}: {
  searchParams: Promise<{ ano?: string }>;
}) => {
  const { ano } = await searchParams;
  const [overview, cash] = await Promise.all([
    getFaccaOverview(ano ? Number(ano) : undefined),
    getFaccaCashTotals(ano ? Number(ano) : undefined),
  ]);

  if (!overview) {
    return (
      <div className="mx-auto max-w-xl px-4 pt-4">
        <h1 className="mb-4 text-2xl font-bold">FACCA</h1>
        <Card className="space-y-4 p-4">
          <p className="text-sm text-secondary-foreground">
            Entre com a sua conta para ver as mensalidades da FACCA.
          </p>
          <LoginButton />
        </Card>
      </div>
    );
  }

  const { year, years, me, members, isManager } = overview;
  return (
    <div className="mx-auto max-w-5xl space-y-4 px-4 pt-4 pb-8">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-2xl font-bold">FACCA</h1>
        <div className="flex items-center gap-2">
          <Link href={`/facca?ano=${year - 1}`} aria-label="Ano anterior">
            <Button variant="outline" size="icon">
              <ChevronLeftIcon />
            </Button>
          </Link>
          <span className="font-semibold">{year}</span>
          <Link href={`/facca?ano=${year + 1}`} aria-label="Próximo ano">
            <Button variant="outline" size="icon">
              <ChevronRightIcon />
            </Button>
          </Link>
          {isManager ? (
            <Link href="/facca/manager">
              <Button variant="outline">
                <ShieldCheckIcon className="mr-2" /> Gerência
              </Button>
            </Link>
          ) : (
            <></>
          )}
        </div>
      </div>

      {me?.pausedSince ? (
        <Card className="flex flex-wrap items-center justify-between gap-3 p-4">
          <p className="text-sm">
            Você está afastado da FACCA desde{" "}
            {me.pausedSince.split("-").reverse().join("/")}, e a mensalidade não
            está contando. Quando voltar, aperte o botão.
          </p>
          <ReturnButton />
        </Card>
      ) : (
        <></>
      )}

      {me ? (
        <div className="grid gap-4 md:grid-cols-2">
          <Card className="p-4">
            <p className="text-sm text-secondary-foreground">Seu saldo hoje</p>
            <p className={`mb-1 text-2xl font-bold ${balanceClass(me.balance)}`}>
              {BRL.format(me.balance)}
            </p>
            <p className="mb-4 text-xs text-secondary-foreground">
              {me.balance < 0
                ? `Você deve ${BRL.format(-me.balance)}. Pague pelo Pix da FACCA no menu.`
                : "Nada pendente."}
            </p>
            <h2 className="mb-2 font-semibold">
              Suas mensalidades em {year}
            </h2>
            <table className="w-full text-sm">
              <tbody>
                {MONTHS.map((month, i) => (
                  <tr key={month} className="border-b last:border-0">
                    <td className="py-1">{month}</td>
                    <td className="py-1 text-right">{money(me.fees[i])}</td>
                  </tr>
                ))}
                <tr className="font-semibold">
                  <td className="pt-2">Total</td>
                  <td className="pt-2 text-right">{BRL.format(me.total)}</td>
                </tr>
              </tbody>
            </table>
            <div className="mt-4 flex items-center gap-2 text-sm">
              <span>Pagamentos e extras de</span>
              <YearSelect year={year} years={years} />
            </div>
            {me.extras.length ? (
              <>
                <h2 className="mb-2 mt-4 font-semibold">
                  Créditos e débitos extras em {year}
                </h2>
                <table className="w-full text-sm">
                  <tbody>
                    {me.extras.map((extra) => (
                      <tr key={extra.id} className="border-b last:border-0">
                        <td className="py-1">
                          {extra.date.split("-").reverse().join("/")}
                          {extra.description ? ` · ${extra.description}` : ""}
                        </td>
                        <td className={`py-1 text-right ${balanceClass(extra.value)}`}>
                          {BRL.format(extra.value)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </>
            ) : (
              <></>
            )}
            <h2 className="mb-2 mt-4 font-semibold">Seus pagamentos em {year}</h2>
            {me.payments.length ? (
              <table className="w-full text-sm">
                <tbody>
                  {me.payments.map((payment) => (
                    <tr key={payment.id} className="border-b last:border-0">
                      <td className="py-1">
                        {payment.date.split("-").reverse().join("/")}
                      </td>
                      <td className="py-1 text-right">{BRL.format(payment.value)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <p className="text-sm text-secondary-foreground">
                Nenhum pagamento lançado neste ano.
              </p>
            )}
          </Card>
          <MyAbsences absences={me.absences} />
        </div>
      ) : (
        <LinkRequestCard />
      )}

      <Card className="p-4">
        <h2 className="font-semibold">Mensalidades de {year}</h2>
        <p className="mb-2 text-xs text-secondary-foreground">
          Toque no nome para ver os pagamentos de cada mês.
        </p>
        {members.length ? (
          <MembersTable members={members} year={year} meId={me?.memberId} />
        ) : (
          <p className="text-sm text-secondary-foreground">
            Nenhuma mensalidade neste ano.
          </p>
        )}
      </Card>

      {cash ? (
        <Card className="p-4">
          <h2 className="mb-2 font-semibold">Caixa da FACCA em {year}</h2>
          <div className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
            <div>
              <p className="text-xs text-secondary-foreground">Mensalidades pagas</p>
              <p className="font-semibold">{BRL.format(cash.fees)}</p>
            </div>
            <div>
              <p className="text-xs text-secondary-foreground">Entradas extras</p>
              <p className="font-semibold text-success">{BRL.format(cash.income)}</p>
            </div>
            <div>
              <p className="text-xs text-secondary-foreground">Gastos</p>
              <p className="font-semibold text-destructive">{BRL.format(cash.expenses)}</p>
            </div>
            <div>
              <p className="text-xs text-secondary-foreground">Saldo do ano</p>
              <p className={`font-semibold ${balanceClass(cash.balance)}`}>
                {BRL.format(cash.balance)}
              </p>
            </div>
          </div>
          <p className="mt-2 text-xs text-secondary-foreground">
            Saldo = mensalidades pagas + entradas extras − gastos (compras e outros, FACCA e MP).
          </p>
        </Card>
      ) : (
        <></>
      )}
    </div>
  );
};

export default FaccaPage;
