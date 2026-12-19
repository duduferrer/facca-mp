"use client";
import { BRL } from "@/app/utils/convertAsCurrency";
import { Debtor } from "@/app/utils/db/getDebtors";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableFooter,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { toast } from "@/hooks/use-toast";
import { CopyIcon } from "lucide-react";

const DebtorsTable = ({ debtors }: { debtors: Debtor[] | undefined }) => {
  if (debtors == undefined) {
    return <p className="text-center">Houve um erro ao buscar a lista.</p>;
  }
  if (debtors.length == 0) {
    return <p className="text-center">Ninguém está devendo.</p>;
  }

  const total = debtors.reduce((acc, debtor) => acc + debtor.debt, 0);

  // Texto pronto para colar no WhatsApp
  const handleCopyClick = () => {
    const lines = debtors.map(
      (debtor) => `${debtor.name}: ${BRL.format(debtor.debt)}`,
    );
    const text = [
      "*FACCA - Saldos devedores*",
      ...lines,
      "",
      `Total: ${BRL.format(total)}`,
    ].join("\n");
    navigator.clipboard.writeText(text).then(
      () => toast({ title: "Lista copiada!" }),
      () =>
        toast({
          variant: "destructive",
          title: "Não foi possível copiar a lista.",
        }),
    );
  };

  return (
    <>
      <div className="flex justify-between items-center mb-2">
        <p className="text-sm">
          {debtors.length} {debtors.length == 1 ? "pessoa deve" : "pessoas devem"}
        </p>
        <Button variant={"outline"} onClick={handleCopyClick}>
          <CopyIcon className="mr-2 size-4" /> Copiar lista
        </Button>
      </div>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Nome</TableHead>
            <TableHead className="text-center hidden sm:table-cell">
              Email
            </TableHead>
            <TableHead className="text-right">Deve</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {debtors.map((debtor) => (
            <TableRow key={debtor.id}>
              <TableCell className="max-w-48 text-ellipsis text-nowrap overflow-hidden">
                {debtor.name}
              </TableCell>
              <TableCell className="text-center hidden sm:table-cell">
                {debtor.email}
              </TableCell>
              <TableCell className="text-right text-red-600 text-nowrap">
                {BRL.format(debtor.debt)}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
        <TableFooter>
          <TableRow>
            <TableCell className="font-semibold">Total</TableCell>
            <TableCell className="hidden sm:table-cell" />
            <TableCell className="text-right font-semibold text-nowrap">
              {BRL.format(total)}
            </TableCell>
          </TableRow>
        </TableFooter>
      </Table>
    </>
  );
};

export default DebtorsTable;
