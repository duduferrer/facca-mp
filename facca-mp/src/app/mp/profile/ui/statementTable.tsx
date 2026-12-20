"use client";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { BRL } from "@/app/utils/convertAsCurrency";
import { getMyStatement, StatementRow } from "@/app/utils/db/myStatement";
import { useEffect, useState } from "react";

const kindText = { MP: "MP", FACCA: "FACCA", OTHER: "Outra pessoa" };
const br = (day: string) => day.split("-").reverse().join("/");

// Extrato do perfil: MP, FACCA e o que foi pago para outra pessoa.
const StatementTable = () => {
  const [rows, setRows] = useState<StatementRow[] | null>();
  useEffect(() => {
    getMyStatement().then(setRows);
  }, []);
  if (rows === undefined) return <p className="text-sm">Carregando…</p>;
  if (!rows?.length) return <p className="text-sm text-secondary-foreground">Nenhum lançamento.</p>;
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Data</TableHead>
          <TableHead>Para</TableHead>
          <TableHead className="text-center">Valor</TableHead>
          <TableHead className="text-center">Observação</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.map((row) => (
          <TableRow
            key={`${row.kind}-${row.id}`}
            className={row.direction == "in" ? "text-green-400" : "text-red-400"}
          >
            <TableCell className="text-left">{br(row.date)}</TableCell>
            <TableCell className="text-left">{kindText[row.kind]}</TableCell>
            <TableCell className="text-center">
              {row.direction == "out" ? "-" : ""}
              {BRL.format(row.value)}
            </TableCell>
            <TableCell className="text-left">{row.description}</TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
};

export default StatementTable;
