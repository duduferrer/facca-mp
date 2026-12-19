"use client";
import { useEffect, useState } from "react";
import { Trash2Icon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { toast } from "@/hooks/use-toast";
import { BRL } from "@/app/utils/convertAsCurrency";
import {
  createFaccaExtra,
  createFaccaExtrasFromText,
  deleteFaccaExtra,
  getFaccaExtras,
  ManagedExtra,
} from "@/app/utils/db/facca/extras";
import { getFaccaMembers, ManagedMember } from "@/app/utils/db/facca/members";

const selectClass =
  "h-10 w-full rounded-md border border-input bg-background px-2 text-sm";
const br = (day: string) => day.split("-").reverse().join("/");

const ExtrasManager = () => {
  const [extras, setExtras] = useState<ManagedExtra[]>();
  const [members, setMembers] = useState<ManagedMember[]>([]);
  const [memberId, setMemberId] = useState("");
  const [isCredit, setCredit] = useState(true);
  const [value, setValue] = useState("");
  const [description, setDescription] = useState("");
  const [bulk, setBulk] = useState("");
  const [isLoading, setLoading] = useState(false);

  const load = () => getFaccaExtras().then(setExtras);
  useEffect(() => {
    load();
    getFaccaMembers().then((list) => setMembers(list ?? []));
  }, []);

  const showError = (description: string) =>
    toast({ variant: "destructive", title: "Erro", description });

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isLoading) return;
    const amount = Number(value.replace(",", "."));
    setLoading(true);
    const result = await createFaccaExtra(
      memberId,
      isCredit ? amount : -amount,
      description,
    );
    setLoading(false);
    if (!result.ok) return showError(result.error);
    toast({ title: isCredit ? "Crédito lançado" : "Débito lançado" });
    // Mantém a pessoa e o tipo para lançar o próximo mais rápido
    setValue("");
    setDescription("");
    load();
  };

  const handleBulk = async () => {
    if (isLoading) return;
    setLoading(true);
    const result = await createFaccaExtrasFromText(bulk);
    setLoading(false);
    if (!result.ok) return showError(result.error);
    toast({ title: `${result.created} extra(s) lançado(s)` });
    setBulk("");
    load();
  };

  return (
    <div className="space-y-4 pb-8">
      <Card className="p-4">
        <form onSubmit={handleCreate} className="space-y-2">
          <select
            className={selectClass}
            value={memberId}
            onChange={(e) => setMemberId(e.target.value)}
            required
          >
            <option value="">Escolha o membro</option>
            {members.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}
              </option>
            ))}
          </select>
          <div className="grid grid-cols-[auto_1fr] gap-2">
            <div className="flex overflow-hidden rounded-md border">
              <button
                type="button"
                className={`px-3 text-sm ${isCredit ? "bg-primary text-primary-foreground" : ""}`}
                onClick={() => setCredit(true)}
              >
                Crédito
              </button>
              <button
                type="button"
                className={`px-3 text-sm ${!isCredit ? "bg-primary text-primary-foreground" : ""}`}
                onClick={() => setCredit(false)}
              >
                Débito
              </button>
            </div>
            <Input
              inputMode="decimal"
              placeholder="Valor"
              value={value}
              onChange={(e) => setValue(e.target.value)}
              required
            />
          </div>
          <Input
            placeholder="Descrição (opcional), ex.: saldo 2025"
            value={description}
            maxLength={200}
            onChange={(e) => setDescription(e.target.value)}
          />
          <Button type="submit" disabled={isLoading} className="w-full">
            Lançar {isCredit ? "crédito" : "débito"}
          </Button>
        </form>
      </Card>

      <Card className="space-y-2 p-4">
        <details>
          <summary className="cursor-pointer text-sm font-semibold">
            Vários de uma vez
          </summary>
          <p className="mt-2 text-xs text-secondary-foreground">
            Uma linha por extra: nome; valor; descrição. Valor negativo é débito.
          </p>
          <textarea
            className="mt-2 min-h-24 w-full rounded-md border border-input bg-background p-2 text-sm"
            placeholder={"ANA; 20; bolo\nBRUNO; -15; copo quebrado"}
            value={bulk}
            onChange={(e) => setBulk(e.target.value)}
          />
          <Button variant="outline" onClick={handleBulk} disabled={!bulk.trim() || isLoading}>
            Lançar todos
          </Button>
        </details>
      </Card>

      <Card className="p-4">
        <h2 className="mb-2 font-semibold">Últimos extras</h2>
        {extras === undefined ? (
          <p className="text-sm">Carregando…</p>
        ) : extras.length ? (
          <ul className="divide-y text-sm">
            {extras.map((x) => (
              <li key={x.id} className="flex items-center justify-between gap-2 py-1">
                <span>
                  {br(x.date)} · <strong>{x.memberName}</strong>
                  {x.description ? ` · ${x.description}` : ""}
                </span>
                <span className="flex items-center gap-2">
                  <span className={x.value < 0 ? "text-red-600" : ""}>{BRL.format(x.value)}</span>
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label="Apagar extra"
                    onClick={async () => {
                      const result = await deleteFaccaExtra(x.id);
                      if (!result.ok) return showError(result.error);
                      load();
                    }}
                  >
                    <Trash2Icon className="size-4" />
                  </Button>
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-secondary-foreground">Nenhum extra lançado.</p>
        )}
      </Card>
    </div>
  );
};

export default ExtrasManager;
