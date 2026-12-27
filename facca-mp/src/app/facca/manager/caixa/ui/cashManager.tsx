"use client";
import { useEffect, useState } from "react";
import { ChevronDownIcon, ChevronUpIcon, PencilIcon, Trash2Icon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { toast } from "@/hooks/use-toast";
import { BRL } from "@/app/utils/convertAsCurrency";
import {
  CashBook,
  createFaccaCashEntry,
  deleteFaccaCashEntry,
  getFaccaCashBook,
  setFaccaCashReimbursed,
  updateFaccaCashEntry,
} from "@/app/utils/db/facca/cash";
import { getFaccaMembers, ManagedMember } from "@/app/utils/db/facca/members";
import type { CashLine } from "@/lib/faccaCash";

const selectClass =
  "h-10 w-full rounded-md border border-input bg-background px-2 text-sm";
const br = (day: string) => day.split("-").reverse().join("/");
const brDateTime = (iso: string) =>
  new Date(iso).toLocaleString("pt-BR", {
    timeZone: "America/Sao_Paulo",
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
const todayBR = () =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date());

type Filter = "all" | "pending" | "income";

const emptyForm = () => ({
  type: "OUTCOME" as "INCOME" | "OUTCOME",
  date: todayBR(),
  value: "",
  description: "",
  paidByMemberId: "",
});

const CashManager = () => {
  const [year, setYear] = useState<number>();
  const [book, setBook] = useState<CashBook>();
  const [members, setMembers] = useState<ManagedMember[]>([]);
  const [form, setForm] = useState(emptyForm);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [open, setOpen] = useState<Record<string, boolean>>({});
  const [filter, setFilter] = useState<Filter>("all");
  const [isLoading, setLoading] = useState(false);

  const load = (y = year) => getFaccaCashBook(y).then(setBook);
  useEffect(() => {
    load();
    getFaccaMembers().then((list) => setMembers(list ?? []));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const showError = (description: string) =>
    toast({ variant: "destructive", title: "Erro", description });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isLoading) return;
    setLoading(true);
    const input = {
      type: form.type,
      date: form.date,
      value: Number(form.value.replace(",", ".")),
      description: form.description,
      paidByMemberId: form.paidByMemberId || null,
    };
    const result = editingId
      ? await updateFaccaCashEntry(editingId, input)
      : await createFaccaCashEntry(input);
    setLoading(false);
    if (!result.ok) return showError(result.error);
    toast({
      title: editingId
        ? "Lançamento corrigido"
        : form.type == "OUTCOME"
          ? "Gasto lançado"
          : "Entrada lançada",
    });
    setEditingId(null);
    // Mantém o tipo, a data e quem pagou para lançar o próximo mais rápido
    setForm({ ...form, value: "", description: "" });
    load();
  };

  const startEdit = (line: CashLine) => {
    setEditingId(line.key);
    setForm({
      type: line.type,
      date: line.date,
      value: String(line.value).replace(".", ","),
      description: line.description,
      paidByMemberId: line.paidBy?.id ?? "",
    });
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const toggleReimbursed = async (line: CashLine, checked: boolean) => {
    const result = await setFaccaCashReimbursed(line.key, checked);
    if (!result.ok) return showError(result.error);
    load();
  };

  const remove = async (line: CashLine) => {
    if (!window.confirm(`Apagar "${line.description}" de ${BRL.format(line.value)}?`)) return;
    const result = await deleteFaccaCashEntry(line.key);
    if (!result.ok) return showError(result.error);
    if (editingId == line.key) {
      setEditingId(null);
      setForm(emptyForm());
    }
    load();
  };

  const lines = (book?.lines ?? []).filter((l) =>
    filter == "pending"
      ? l.type == "OUTCOME" && !l.reimbursed
      : filter == "income"
        ? l.type == "INCOME"
        : true,
  );
  const pendingTotal = (book?.lines ?? [])
    .filter((l) => l.type == "OUTCOME" && !l.reimbursed)
    .reduce((sum, l) => sum + l.value, 0);

  return (
    <div className="space-y-4 pb-8">
      <Card className="p-4">
        <h2 className="mb-2 font-semibold">
          {editingId ? "Corrigir lançamento" : "Lançar gasto ou entrada"}
        </h2>
        <form onSubmit={handleSubmit} className="space-y-2">
          <div className="grid grid-cols-[auto_1fr] gap-2">
            <div className="flex overflow-hidden rounded-md border">
              <button
                type="button"
                className={`px-3 text-sm ${form.type == "OUTCOME" ? "bg-primary text-primary-foreground" : ""}`}
                onClick={() => setForm({ ...form, type: "OUTCOME" })}
              >
                Gasto
              </button>
              <button
                type="button"
                className={`px-3 text-sm ${form.type == "INCOME" ? "bg-primary text-primary-foreground" : ""}`}
                onClick={() => setForm({ ...form, type: "INCOME" })}
              >
                Entrada
              </button>
            </div>
            <Input
              type="date"
              aria-label="Data"
              value={form.date}
              onChange={(e) => setForm({ ...form, date: e.target.value })}
              required
            />
          </div>
          <Input
            inputMode="decimal"
            placeholder="Valor"
            value={form.value}
            onChange={(e) => setForm({ ...form, value: e.target.value })}
            required
          />
          <Input
            placeholder={
              form.type == "OUTCOME" ? "Descrição, ex.: gás de cozinha" : "Descrição, ex.: venda da rifa"
            }
            value={form.description}
            maxLength={200}
            onChange={(e) => setForm({ ...form, description: e.target.value })}
            required
          />
          <select
            className={selectClass}
            aria-label="Quem pagou"
            value={form.paidByMemberId}
            onChange={(e) => setForm({ ...form, paidByMemberId: e.target.value })}
          >
            <option value="">
              {form.type == "OUTCOME" ? "Quem pagou (opcional)" : "Quem trouxe (opcional)"}
            </option>
            {members.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}
              </option>
            ))}
          </select>
          <div className="flex gap-2">
            <Button type="submit" disabled={isLoading} className="flex-1">
              {editingId ? "Salvar" : form.type == "OUTCOME" ? "Lançar gasto" : "Lançar entrada"}
            </Button>
            {editingId ? (
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  setEditingId(null);
                  setForm(emptyForm());
                }}
              >
                Cancelar
              </Button>
            ) : (
              <></>
            )}
          </div>
        </form>
      </Card>

      <Card className="p-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-semibold">Caixa de {book?.year ?? ""}</h2>
          {book ? (
            <select
              className="h-8 rounded-md border border-input bg-background px-2 text-sm"
              aria-label="Ano"
              value={book.year}
              onChange={(e) => {
                const y = Number(e.target.value);
                setYear(y);
                load(y);
              }}
            >
              {book.years.map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </select>
          ) : (
            <></>
          )}
        </div>
        {book ? (
          <div className="mb-3 grid grid-cols-2 gap-2 text-sm sm:grid-cols-4">
            <div>
              <p className="text-xs text-secondary-foreground">Mensalidades pagas</p>
              <p className="font-semibold">{BRL.format(book.totals.fees)}</p>
            </div>
            <div>
              <p className="text-xs text-secondary-foreground">Entradas extras</p>
              <p className="font-semibold text-success">{BRL.format(book.totals.income)}</p>
            </div>
            <div>
              <p className="text-xs text-secondary-foreground">Gastos</p>
              <p className="font-semibold text-destructive">{BRL.format(book.totals.expenses)}</p>
            </div>
            <div>
              <p className="text-xs text-secondary-foreground">Saldo</p>
              <p className="font-semibold">{BRL.format(book.totals.balance)}</p>
            </div>
          </div>
        ) : (
          <></>
        )}
        <div className="mb-2 flex flex-wrap gap-2 text-sm">
          {(
            [
              ["all", "Tudo"],
              ["pending", `A reembolsar (${BRL.format(pendingTotal)})`],
              ["income", "Entradas"],
            ] as [Filter, string][]
          ).map(([value, label]) => (
            <Button
              key={value}
              size="sm"
              variant={filter == value ? "default" : "outline"}
              onClick={() => setFilter(value)}
            >
              {label}
            </Button>
          ))}
        </div>
        {book === undefined ? (
          <p className="text-sm">Carregando…</p>
        ) : lines.length ? (
          <ul className="divide-y text-sm">
            {lines.map((line) => (
              <li key={line.key} className="py-2">
                <div className="flex items-start gap-2">
                  {line.type == "OUTCOME" ? (
                    <Checkbox
                      className="mt-0.5"
                      aria-label="Reembolsado"
                      checked={!!line.reimbursed}
                      onCheckedChange={(checked) => toggleReimbursed(line, checked === true)}
                    />
                  ) : (
                    <span className="w-4" />
                  )}
                  <div className="min-w-0 flex-1">
                    <p>
                      {br(line.date)} · {line.description}
                      {line.kind == "entry" && line.isMP ? " · MP" : ""}
                    </p>
                    <p className="text-xs text-secondary-foreground">
                      {line.paidBy ? `${line.type == "OUTCOME" ? "Pago por" : "Trazido por"} ${line.paidBy.name}` : ""}
                      {line.paidBy && line.reimbursed ? " · " : ""}
                      {line.reimbursed
                        ? `Reembolsado, marcado ${brDateTime(line.reimbursed.at)}${line.reimbursed.by ? ` por ${line.reimbursed.by}` : ""}`
                        : ""}
                    </p>
                  </div>
                  <span
                    className={`whitespace-nowrap ${line.type == "OUTCOME" ? "text-destructive" : "text-success"}`}
                  >
                    {line.type == "OUTCOME" ? "-" : ""}
                    {BRL.format(line.value)}
                  </span>
                  {line.kind == "purchase" ? (
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label={open[line.key] ? "Esconder itens" : "Ver itens"}
                      onClick={() => setOpen({ ...open, [line.key]: !open[line.key] })}
                    >
                      {open[line.key] ? (
                        <ChevronUpIcon className="size-4" />
                      ) : (
                        <ChevronDownIcon className="size-4" />
                      )}
                    </Button>
                  ) : (
                    <>
                      <Button
                        variant="ghost"
                        size="icon"
                        aria-label="Corrigir"
                        onClick={() => startEdit(line)}
                      >
                        <PencilIcon className="size-4" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        aria-label="Apagar"
                        onClick={() => remove(line)}
                      >
                        <Trash2Icon className="size-4" />
                      </Button>
                    </>
                  )}
                </div>
                {line.kind == "purchase" && open[line.key] ? (
                  <ul className="ml-6 mt-1 space-y-0.5 text-xs text-secondary-foreground">
                    {line.items.map((item) => (
                      <li key={item.id} className="flex justify-between gap-2">
                        <span>
                          {item.discount ? item.name : `${item.name} · ${item.isMP ? "MP" : "FACCA"}`}
                        </span>
                        <span className={item.discount ? "text-success" : ""}>
                          {item.discount ? `-${BRL.format(Math.abs(item.value))}` : BRL.format(item.value)}
                        </span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <></>
                )}
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-secondary-foreground">Nenhum lançamento.</p>
        )}
      </Card>
    </div>
  );
};

export default CashManager;
