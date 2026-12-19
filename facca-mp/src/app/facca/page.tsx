import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";

export const metadata = { title: "FACCA" };

// Área da FACCA. As funções (membros, mensalidades, afastamentos,
// gastos e importação de extrato) entram nos próximos passos.
const FaccaPage = () => {
  return (
    <div className="mx-auto max-w-xl px-4 pt-4">
      <h1 className="mb-4 text-2xl font-bold">FACCA</h1>
      <Card className="p-4">
        <p className="mb-4 text-sm text-secondary-foreground">
          Em breve aqui: membros, mensalidades, afastamentos, gastos e o seu
          saldo na FACCA.
        </p>
        <Link href={"/mp"}>
          <Button variant={"outline"}>Ir para o marketplace</Button>
        </Link>
      </Card>
    </div>
  );
};

export default FaccaPage;
