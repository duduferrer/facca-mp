import { getFaccaAnnualSummary } from "@/app/utils/db/facca/annual";
import YearSelect from "@/app/facca/ui/yearSelect";
import AnnualTable from "./ui/annualTable";

export const metadata = { title: "Resumo do ano - FACCA" };
export const dynamic = "force-dynamic";

const FaccaAnnualPage = async ({
  searchParams,
}: {
  searchParams: Promise<{ ano?: string }>;
}) => {
  const { ano } = await searchParams;
  const summary = await getFaccaAnnualSummary(ano ? Number(ano) : undefined);
  if (!summary) {
    return <p className="mt-8 text-center">Sem permissão.</p>;
  }
  return (
    <div className="mx-2 mt-4 pb-8">
      <div className="mb-4 flex flex-wrap items-center justify-center gap-3">
        <h1 className="text-lg font-bold">RESUMO DO ANO</h1>
        <YearSelect year={summary.year} years={summary.years} path="/facca/manager/resumo" />
      </div>
      {summary.rows.length ? (
        <AnnualTable rows={summary.rows} year={summary.year} />
      ) : (
        <p className="text-center text-sm text-muted-foreground">
          Nenhum membro com mensalidade, pagamento ou extra em {summary.year}.
        </p>
      )}
    </div>
  );
};

export default FaccaAnnualPage;
