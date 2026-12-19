"use client";
import { BRL } from "@/app/utils/convertAsCurrency";
import {
  getStatementStatus,
  getStatementUsers,
  importStatementPayments,
  StatementUser,
} from "@/app/utils/db/statementImport";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { toast } from "@/hooks/use-toast";
import { getOpenPayIntents, OpenIntent } from "@/app/utils/db/payIntents";
import { matchIntents } from "@/lib/matchIntents";
import { ChangeEvent, useEffect, useMemo, useState } from "react";
import {
  buildRows,
  ColumnConfig,
  DEFAULT_COLUMNS,
  guessUser,
  parseCsv,
} from "./parseStatement";

const selectClass =
  "h-9 w-full rounded-md border border-input bg-background px-2 text-sm";

const StatementImporter = () => {
  const [users, setUsers] = useState<StatementUser[]>([]);
  const [cells, setCells] = useState<string[][]>([]);
  const [fileName, setFileName] = useState("");
  const [columns, setColumns] = useState<ColumnConfig>(DEFAULT_COLUMNS);
  // linhas já lançadas -> nome da conta que recebeu
  const [imported, setImported] = useState<Record<string, string>>({});
  const [selections, setSelections] = useState<Record<string, string>>({});
  const [isLoading, setLoading] = useState(false);
  // "Pagar para alguém" em aberto, e quais o gerente não quer aplicar
  const [intents, setIntents] = useState<OpenIntent[]>([]);
  const [skipIntent, setSkipIntent] = useState<Record<string, boolean>>({});

  useEffect(() => {
    getStatementUsers().then(setUsers);
    getOpenPayIntents("MP").then((list) => setIntents(list ?? []));
  }, []);

  const rows = useMemo(() => buildRows(cells, columns), [cells, columns]);
  const intentFor = useMemo(
    () =>
      matchIntents(
        rows
          .filter((row) => row.value > 0 && !(row.key in imported))
          .map((row) => ({ key: row.key, payerId: selections[row.key], value: row.value })),
        intents.map((i) => ({ ...i, payerId: i.payerUserId })),
      ),
    [rows, selections, intents, imported],
  );
  const columnCount = Math.max(0, ...cells.map((row) => row.length));
  const sample = cells[0] ?? [];

  // Busca o que já foi lançado e sugere o usuário de cada linha
  useEffect(() => {
    if (rows.length == 0) return;
    getStatementStatus(rows.map((row) => row.key)).then((status) => {
      if (!status) return;
      setImported(status.imported);
      const next: Record<string, string> = {};
      rows.forEach((row) => {
        next[row.key] =
          status.suggestions[row.name] || guessUser(row.name, users);
      });
      setSelections(next);
    });
  }, [rows, users]);

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setFileName(file.name);
    file.text().then((text) => {
      const parsed = parseCsv(text);
      setCells(parsed);
      setImported({});
      setSelections({});
      if (parsed.length == 0) {
        toast({
          variant: "destructive",
          title: "Nenhum pagamento encontrado",
          description: "Nenhuma linha do arquivo começa com uma data.",
        });
      }
    });
  };

  const canImport = (row: { key: string; value: number }) =>
    row.value > 0 && !(row.key in imported);

  const toImport = rows.filter(
    (row) => canImport(row) && selections[row.key],
  );
  const total = toImport.reduce((acc, row) => acc + row.value, 0);

  const handleImportClick = async () => {
    if (isLoading || toImport.length == 0) return;
    setLoading(true);
    const result = await importStatementPayments(
      toImport.map((row) => ({
        key: row.key,
        userId: selections[row.key],
        value: row.value,
        intentId:
          intentFor[row.key] && !skipIntent[row.key] ? intentFor[row.key].id : undefined,
      })),
    );
    setLoading(false);
    if (!result) {
      toast({ variant: "destructive", title: "Falha ao lançar o extrato." });
      return;
    }
    toast({
      title: "Extrato lançado",
      description: `${result.imported} lançados, ${result.skipped} já existiam, ${result.failed} com erro.`,
    });
    const status = await getStatementStatus(rows.map((row) => row.key));
    if (status) setImported(status.imported);
    getOpenPayIntents("MP").then((list) => setIntents(list ?? []));
  };

  const columnSelect = (
    value: number,
    onChange: (value: number) => void,
    allowNone = false,
  ) => (
    <select
      className={selectClass}
      value={value}
      onChange={(e) => onChange(Number(e.target.value))}
    >
      {allowNone ? <option value={-1}>Nenhuma</option> : <></>}
      {Array.from({ length: columnCount }, (_, i) => (
        <option key={i} value={i}>
          Coluna {i + 1}: {(sample[i] ?? "").slice(0, 25)}
        </option>
      ))}
    </select>
  );

  return (
    <div className="space-y-4">
      <Card className="p-4 space-y-2">
        <Label htmlFor="statement">Arquivo do extrato (CSV)</Label>
        <Input
          id="statement"
          type="file"
          accept=".csv,text/csv"
          onChange={handleFileChange}
        />
        <p className="text-xs text-muted-foreground">
          Linhas já lançadas antes aparecem marcadas e não são lançadas de
          novo. Só entradas de dinheiro (valores positivos) podem ser
          lançadas.
        </p>
      </Card>

      {cells.length > 0 ? (
        <Card className="p-4 space-y-2">
          <p className="text-sm font-semibold">
            {fileName}: {rows.length} linhas com data
          </p>
          <details>
            <summary className="text-sm cursor-pointer">
              Colunas do arquivo
            </summary>
            <div className="grid gap-2 sm:grid-cols-2 mt-2 text-sm">
              <div>
                Data
                {columnSelect(columns.date, (date) =>
                  setColumns({ ...columns, date }),
                )}
              </div>
              <div>
                Valor
                {columnSelect(columns.value, (value) =>
                  setColumns({ ...columns, value }),
                )}
              </div>
              <div>
                Nome (parte 1)
                {columnSelect(columns.name[0] ?? -1, (first) =>
                  setColumns({
                    ...columns,
                    name: [first, columns.name[1] ?? -1].filter((i) => i >= 0),
                  }),
                  true,
                )}
              </div>
              <div>
                Nome (parte 2)
                {columnSelect(columns.name[1] ?? -1, (second) =>
                  setColumns({
                    ...columns,
                    name: [columns.name[0] ?? -1, second].filter((i) => i >= 0),
                  }),
                  true,
                )}
              </div>
            </div>
          </details>
        </Card>
      ) : (
        <></>
      )}

      {rows.length > 0 ? (
        <>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Data</TableHead>
                <TableHead>Nome no extrato</TableHead>
                <TableHead className="text-right">Valor</TableHead>
                <TableHead className="min-w-48">Usuário</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((row) => {
                const done = row.key in imported;
                const disabled = !canImport(row);
                return (
                  <TableRow
                    key={row.key}
                    className={disabled ? "opacity-50" : ""}
                  >
                    <TableCell className="text-nowrap">{row.date}</TableCell>
                    <TableCell>{row.name}</TableCell>
                    <TableCell className="text-right text-nowrap">
                      {Number.isFinite(row.value)
                        ? BRL.format(row.value)
                        : "?"}
                    </TableCell>
                    <TableCell>
                      {done ? (
                        <span className="text-sm">
                          Lançado para{" "}
                          <span className="font-semibold">
                            {imported[row.key]}
                          </span>
                        </span>
                      ) : disabled ? (
                        <span className="text-sm">
                          {Number.isFinite(row.value)
                            ? "Saída, não lança"
                            : "Valor inválido"}
                        </span>
                      ) : (
                        <select
                          className={selectClass}
                          value={selections[row.key] ?? ""}
                          onChange={(e) =>
                            setSelections({
                              ...selections,
                              [row.key]: e.target.value,
                            })
                          }
                        >
                          <option value="">Nenhum</option>
                          {users.map((user) => (
                            <option key={user.id} value={user.id}>
                              {user.name}
                            </option>
                          ))}
                        </select>
                      )}
                      {!done && intentFor[row.key] ? (
                        <label className="mt-1 flex items-center gap-1 text-xs">
                          <input
                            type="checkbox"
                            checked={!skipIntent[row.key]}
                            onChange={(e) =>
                              setSkipIntent({ ...skipIntent, [row.key]: !e.target.checked })
                            }
                          />
                          {BRL.format(intentFor[row.key].value)} vai para{" "}
                          {intentFor[row.key].targetName} (pagou para alguém)
                        </label>
                      ) : (
                        <></>
                      )}
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
          <div className="flex justify-end pb-6">
            <AlertDialog>
              <AlertDialogTrigger asChild>
                <Button disabled={toImport.length == 0 || isLoading}>
                  {isLoading
                    ? "Lançando..."
                    : `Lançar ${toImport.length} pagamentos (${BRL.format(total)})`}
                </Button>
              </AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogTitle>Lançar pagamentos?</AlertDialogTitle>
                <AlertDialogDescription>
                  {toImport.length} pagamentos, total de {BRL.format(total)},
                  vão entrar como crédito no saldo de cada usuário escolhido.
                </AlertDialogDescription>
                <div className="flex justify-end gap-2">
                  <AlertDialogCancel>Cancelar</AlertDialogCancel>
                  <AlertDialogAction onClick={handleImportClick}>
                    Lançar
                  </AlertDialogAction>
                </div>
              </AlertDialogContent>
            </AlertDialog>
          </div>
        </>
      ) : (
        <></>
      )}
    </div>
  );
};

export default StatementImporter;
