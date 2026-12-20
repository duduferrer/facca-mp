"use client";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { toast } from "@/hooks/use-toast";
import {
  importScaleAbsences,
  previewScaleAbsences,
  ScaleImportPreview,
} from "@/app/utils/db/facca/absences";
import { MONTHS, todayInBrazil } from "@/lib/faccaFees";

const selectClass =
  "h-9 w-full rounded-md border border-input bg-background px-2 text-sm";

const currentMonth = () => {
  const { year, month } = todayInBrazil();
  return `${year}-${String(month).padStart(2, "0")}`;
};

const monthLabel = (value: string) => {
  const [y, m] = value.split("-").map(Number);
  return y && m ? `${MONTHS[m - 1].toLowerCase()} de ${y}` : "";
};

interface Row {
  scaleName: string;
  days: number;
  memberId: string;
  reason: string | null;
}

/** Colar a lista de afastamentos da escala e lançar no mês escolhido. */
const ScaleImport = ({ onDone }: { onDone: () => void }) => {
  const [text, setText] = useState("");
  const [month, setMonth] = useState(currentMonth);
  const [rows, setRows] = useState<Row[]>();
  const [invalid, setInvalid] = useState<string[]>([]);
  const [members, setMembers] = useState<ScaleImportPreview["members"]>([]);
  const [isLoading, setLoading] = useState(false);

  const handleRead = async () => {
    if (isLoading) return;
    setLoading(true);
    const preview = await previewScaleAbsences(text);
    setLoading(false);
    if (!preview) {
      toast({ variant: "destructive", title: "Erro", description: "Sem permissão." });
      return;
    }
    if (!preview.lines.length) {
      toast({
        variant: "destructive",
        title: "Nada para lançar",
        description: "Cole uma linha por pessoa: nome na escala e dias.",
      });
      return;
    }
    setMembers(preview.members);
    setInvalid(preview.invalid);
    setRows(
      preview.lines.map((l) => ({
        scaleName: l.scaleName,
        days: l.days,
        memberId: l.memberId ?? "",
        reason: l.reason,
      })),
    );
  };

  const update = (i: number, change: Partial<Row>) =>
    setRows((list) => list?.map((r, j) => (j == i ? { ...r, ...change } : r)));

  const chosen = rows?.filter((r) => r.memberId) ?? [];
  const count = new Map<string, number>();
  for (const r of chosen) count.set(r.memberId, (count.get(r.memberId) ?? 0) + 1);

  const handleSave = async () => {
    if (isLoading || !rows) return;
    setLoading(true);
    const result = await importScaleAbsences(
      month,
      chosen.map((r) => ({ scaleName: r.scaleName, days: r.days, memberId: r.memberId })),
    );
    setLoading(false);
    if (!result.ok) {
      toast({ variant: "destructive", title: "Erro", description: result.error });
      return;
    }
    toast({
      title: `${result.created} afastamentos lançados em ${monthLabel(month)}`,
      description: result.replaced
        ? `${result.replaced} afastamentos da escala desse mês foram trocados.`
        : undefined,
    });
    setRows(undefined);
    setText("");
    setInvalid([]);
    onDone();
  };

  return (
    <Card className="space-y-3 p-4">
      <h2 className="font-semibold">Colar da escala</h2>
      {!rows ? (
        <>
          <p className="text-sm text-secondary-foreground">
            Uma pessoa por linha: o nome na escala e os dias de afastamento.
          </p>
          <textarea
            className="min-h-40 w-full rounded-md border border-input bg-background p-2 font-mono text-sm"
            rows={8}
            placeholder={"1S GUERRA\t31\n2S PAZ\t12"}
            value={text}
            onChange={(e) => setText(e.target.value)}
          />
          <Button onClick={handleRead} disabled={isLoading || !text.trim()}>
            Ler lista
          </Button>
        </>
      ) : (
        <>
          <label className="block text-sm">
            Mês do afastamento (o mesmo para todos)
            <Input
              type="month"
              value={month}
              onChange={(e) => setMonth(e.target.value)}
              required
            />
          </label>
          <p className="text-xs text-secondary-foreground">
            Cada linha vira um afastamento aprovado do dia 1 até o dia dos dias
            informados. Se a pessoa já tem afastamento da escala nesse mês, ele é
            trocado. Linha sem membro não é lançada.
          </p>
          <ul className="divide-y">
            {rows.map((row, i) => (
              <li key={i} className="grid grid-cols-[1fr_4rem] gap-2 py-2 sm:grid-cols-[1fr_1fr_4rem] sm:items-center">
                <div className="text-sm">
                  <p className="font-semibold">{row.scaleName}</p>
                  {row.memberId && row.reason ? (
                    <p className="text-xs text-muted-foreground">
                      Sugerido: {row.reason}
                    </p>
                  ) : (
                    <></>
                  )}
                  {row.memberId && (count.get(row.memberId) ?? 0) > 1 ? (
                    <p className="text-xs text-destructive">Membro escolhido em outra linha</p>
                  ) : (
                    <></>
                  )}
                </div>
                <Input
                  type="number"
                  min={1}
                  max={31}
                  aria-label={`Dias de ${row.scaleName}`}
                  className="h-9 sm:order-last"
                  value={row.days}
                  onChange={(e) => update(i, { days: Number(e.target.value) })}
                />
                <select
                  className={`${selectClass} col-span-2 sm:col-span-1`}
                  aria-label={`Membro da FACCA de ${row.scaleName}`}
                  value={row.memberId}
                  onChange={(e) => update(i, { memberId: e.target.value, reason: null })}
                >
                  <option value="">Não lançar</option>
                  {members.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name}
                    </option>
                  ))}
                </select>
              </li>
            ))}
          </ul>
          {invalid.length ? (
            <p className="text-xs text-destructive">
              Linhas que não entendi: {invalid.join(" · ")}
            </p>
          ) : (
            <></>
          )}
          <div className="flex flex-wrap gap-2">
            <Button onClick={handleSave} disabled={isLoading || !chosen.length}>
              Lançar {chosen.length} em {monthLabel(month)}
            </Button>
            <Button variant="outline" onClick={() => setRows(undefined)} disabled={isLoading}>
              Voltar
            </Button>
          </div>
        </>
      )}
    </Card>
  );
};

export default ScaleImport;
