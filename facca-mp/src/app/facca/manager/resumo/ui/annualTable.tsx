"use client";
import { useState } from "react";
import { BRL } from "@/app/utils/convertAsCurrency";
import { MONTHS, roundMoney } from "@/lib/faccaFees";
import type { AnnualSummary } from "@/app/utils/db/facca/annual";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";

type Row = AnnualSummary["rows"][number];

const money = (value: number | null) => (value === null ? "" : BRL.format(value));
const br = (day: string) => day.split("-").reverse().join("/");
const balanceClass = (value: number) =>
  value < 0 ? "text-destructive" : value > 0 ? "text-success" : "";
// meses alternados com fundo, para não perder a coluna
const monthBg = (i: number) => (i % 2 == 0 ? "bg-secondary/40" : "");
const cell = "px-2 py-1 text-right";
const link = "underline decoration-dotted underline-offset-4";

const total = (rows: Row[], pick: (r: Row) => number) =>
  roundMoney(rows.reduce((sum, r) => sum + pick(r), 0));

// Pagamentos do mês: tocar no valor mostra a data de cada um.
const PaidCell = ({ month, name, year }: { month: Row["months"][number]; name: string; year: number }) => {
  if (!month.payments.length) return null;
  return (
    <Popover>
      <PopoverTrigger className={link}>{BRL.format(month.paid)}</PopoverTrigger>
      <PopoverContent className="w-auto text-sm">
        <p className="mb-1 font-semibold">
          {name}: {MONTHS[month.month - 1].toLowerCase()} de {year}
        </p>
        <ul className="space-y-0.5">
          {month.payments.map((p, i) => (
            <li key={i} className="flex justify-between gap-4">
              <span>{br(p.date)}</span>
              <span>{BRL.format(p.value)}</span>
            </li>
          ))}
        </ul>
      </PopoverContent>
    </Popover>
  );
};

type ExtrasView = { row: Row; kind: "in" | "out" };

// Lista dos extras recebidos ou devidos, com botões para trocar.
const ExtrasDialog = ({
  view,
  year,
  onChange,
}: {
  view: ExtrasView | null;
  year: number;
  onChange: (view: ExtrasView | null) => void;
}) => {
  const row = view?.row;
  const items = row ? (view.kind == "in" ? row.extrasInItems : row.extrasOutItems) : [];
  const sum = row ? (view.kind == "in" ? row.extrasIn : row.extrasOut) : 0;
  return (
    <Dialog open={view !== null} onOpenChange={(open) => !open && onChange(null)}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>
            Extras de {row?.name} em {year}
          </DialogTitle>
          <DialogDescription>
            Créditos e débitos fora das mensalidades, com o saldo trazido do ano anterior.
          </DialogDescription>
        </DialogHeader>
        {row ? (
          <>
            <div className="flex gap-2" role="group" aria-label="Tipo de extra">
              {(["in", "out"] as const).map((kind) => (
                <Button
                  key={kind}
                  type="button"
                  size="sm"
                  variant={view.kind == kind ? "default" : "outline"}
                  aria-pressed={view.kind == kind}
                  onClick={() => onChange({ row, kind })}
                >
                  {kind == "in" ? "Recebidos" : "Devidos"} (
                  {BRL.format(kind == "in" ? row.extrasIn : row.extrasOut)})
                </Button>
              ))}
            </div>
            {items.length ? (
              <ul className="space-y-1 text-sm">
                {items.map((item, i) => (
                  <li key={i} className="flex justify-between gap-4 border-b pb-1 last:border-0">
                    <span>
                      {item.date ? (
                        <span className="mr-2 text-muted-foreground">{br(item.date)}</span>
                      ) : null}
                      {item.description}
                    </span>
                    <span className="whitespace-nowrap">{BRL.format(item.value)}</span>
                  </li>
                ))}
                <li className="flex justify-between gap-4 pt-1 font-semibold">
                  <span>Total</span>
                  <span>{BRL.format(sum)}</span>
                </li>
              </ul>
            ) : (
              <p className="text-sm text-muted-foreground">
                Nenhum extra {view.kind == "in" ? "recebido" : "devido"} em {year}.
              </p>
            )}
          </>
        ) : null}
      </DialogContent>
    </Dialog>
  );
};

const ExtraCell = ({
  row,
  kind,
  onOpen,
}: {
  row: Row;
  kind: "in" | "out";
  onOpen: (view: ExtrasView) => void;
}) => {
  const value = kind == "in" ? row.extrasIn : row.extrasOut;
  const count = kind == "in" ? row.extrasInItems.length : row.extrasOutItems.length;
  return (
    <button type="button" className={count ? link : ""} onClick={() => onOpen({ row, kind })}>
      {BRL.format(value)}
    </button>
  );
};

// Tabela do ano: uma linha por membro, como a aba MENSALIDADES da planilha.
const AnnualTable = ({ rows, year }: { rows: Row[]; year: number }) => {
  const [extras, setExtras] = useState<ExtrasView | null>(null);
  return (
    <>
      <div className="overflow-x-auto rounded-md border bg-card">
        <table className="w-full whitespace-nowrap text-sm">
          <thead>
            <tr className="border-b">
              <th rowSpan={2} className="sticky left-0 z-10 bg-card px-2 py-1 text-left">
                Nome
              </th>
              {MONTHS.map((month, i) => (
                <th key={month} colSpan={3} className={`px-2 py-1 text-center ${monthBg(i)}`}>
                  {month.toUpperCase()}
                </th>
              ))}
              <th colSpan={3} className="border-l px-2 py-1 text-center">
                EXTRATO
              </th>
              <th colSpan={2} className="border-l px-2 py-1 text-center">
                EXTRAS
              </th>
            </tr>
            <tr className="border-b text-xs">
              {MONTHS.map((month, i) => [
                <th key={`f${i}`} className={`${cell} ${monthBg(i)}`} title="Mensalidade">
                  MENS.
                </th>,
                <th key={`p${i}`} className={`${cell} ${monthBg(i)}`} title="Pagamentos">
                  PAG
                </th>,
                <th key={`a${i}`} className={`${cell} ${monthBg(i)}`} title="Dias de afastamento">
                  A
                </th>,
              ])}
              <th className={`${cell} border-l`}>PAGO</th>
              <th className={cell}>DEVIDO</th>
              <th className={cell}>SALDO</th>
              <th className={`${cell} border-l`}>RECEBIDOS</th>
              <th className={cell}>DEVIDOS</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.id} className="border-b last:border-0">
                <td className="sticky left-0 z-10 bg-card px-2 py-1 font-medium">{row.name}</td>
                {row.months.map((m, i) => [
                  <td key={`f${i}`} className={`${cell} ${monthBg(i)}`}>
                    {money(m.fee)}
                  </td>,
                  <td key={`p${i}`} className={`${cell} ${monthBg(i)}`}>
                    <PaidCell month={m} name={row.name} year={year} />
                  </td>,
                  <td key={`a${i}`} className={`${cell} ${monthBg(i)} text-muted-foreground`}>
                    {m.absentDays ?? ""}
                  </td>,
                ])}
                <td className={`${cell} border-l`}>{BRL.format(row.paid)}</td>
                <td className={cell}>{BRL.format(row.due)}</td>
                <td className={`${cell} font-semibold ${balanceClass(row.balance)}`}>
                  {BRL.format(row.balance)}
                </td>
                <td className={`${cell} border-l`}>
                  <ExtraCell row={row} kind="in" onOpen={setExtras} />
                </td>
                <td className={cell}>
                  <ExtraCell row={row} kind="out" onOpen={setExtras} />
                </td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="border-t font-semibold">
              <td className="sticky left-0 z-10 bg-card px-2 py-1">TOTAL</td>
              {MONTHS.map((month, i) => [
                <td key={`f${i}`} className={`${cell} ${monthBg(i)}`}>
                  {BRL.format(total(rows, (r) => r.months[i].fee ?? 0))}
                </td>,
                <td key={`p${i}`} className={`${cell} ${monthBg(i)}`}>
                  {BRL.format(total(rows, (r) => r.months[i].paid))}
                </td>,
                <td key={`a${i}`} className={`${cell} ${monthBg(i)}`} />,
              ])}
              <td className={`${cell} border-l`}>{BRL.format(total(rows, (r) => r.paid))}</td>
              <td className={cell}>{BRL.format(total(rows, (r) => r.due))}</td>
              <td className={cell}>{BRL.format(total(rows, (r) => r.balance))}</td>
              <td className={`${cell} border-l`}>{BRL.format(total(rows, (r) => r.extrasIn))}</td>
              <td className={cell}>{BRL.format(total(rows, (r) => r.extrasOut))}</td>
            </tr>
          </tfoot>
        </table>
      </div>
      <p className="mt-2 text-xs text-muted-foreground">
        Toque no pagamento para ver as datas e nos extras para ver a lista. A = dias de
        afastamento. O saldo é o do fim do ano (até hoje no ano atual).
      </p>
      <ExtrasDialog view={extras} year={year} onChange={setExtras} />
    </>
  );
};

export default AnnualTable;
