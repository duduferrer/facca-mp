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
import { Button } from "@/components/ui/button";
import { useEffect, useState } from "react";

const kindText = { MP: "MP", FACCA: "FACCA", OTHER: "Outra pessoa" };
const br = (day: string) => day.split("-").reverse().join("/");
const PAGE_SIZE = 20;

// Extrato do perfil: MP, FACCA e o que foi pago para outra pessoa.
const StatementTable = () => {
  const [rows, setRows] = useState<StatementRow[] | null>();
  const [page, setPage] = useState(0);
  useEffect(() => {
    getMyStatement().then(setRows);
  }, []);
  if (rows === undefined) return <p className="text-sm">Carregando…</p>;
  if (!rows?.length) return <p className="text-sm text-secondary-foreground">Nenhum lançamento.</p>;
  const pages = Math.ceil(rows.length / PAGE_SIZE);
  const shown = rows.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE);
  return (
    <>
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
          {shown.map((row) => (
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
      {pages > 1 && (
        <div className="mt-2 flex items-center justify-between gap-2 text-sm">
          <Button
            variant="outline"
            size="sm"
            disabled={page == 0}
            onClick={() => setPage(page - 1)}
          >
            Anterior
          </Button>
          <span>
            Página {page + 1} de {pages}
          </span>
          <Button
            variant="outline"
            size="sm"
            disabled={page >= pages - 1}
            onClick={() => setPage(page + 1)}
          >
            Próxima
          </Button>
        </div>
      )}
    </>
  );
};

export default StatementTable;
