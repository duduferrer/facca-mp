"use client";
import { useEffect, useState } from "react";
import { Trash2Icon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { toast } from "@/hooks/use-toast";
import { BRL } from "@/app/utils/convertAsCurrency";
import { deletePayIntent, getOpenPayIntents, OpenIntent } from "@/app/utils/db/payIntents";

const day = (iso: string) =>
  new Date(iso).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" });

/** Itens pendentes de "pagar para alguém", do MP e da FACCA. */
const PayListManager = () => {
  const [lists, setLists] = useState<{ MP?: OpenIntent[]; FACCA?: OpenIntent[] }>({});
  const [isLoading, setLoading] = useState(false);

  const load = async () => {
    const [mp, facca] = await Promise.all([getOpenPayIntents("MP"), getOpenPayIntents("FACCA")]);
    setLists({ MP: mp ?? [], FACCA: facca ?? [] });
  };
  useEffect(() => {
    load();
  }, []);

  const handleDelete = async (item: OpenIntent) => {
    if (isLoading) return;
    setLoading(true);
    const result = await deletePayIntent(item.id);
    await load();
    setLoading(false);
    if (!result.ok) toast({ variant: "destructive", title: "Erro", description: result.error });
  };

  return (
    <div className="space-y-4 pb-8">
      <p className="text-sm text-secondary-foreground">
        Cada item sai da lista quando você lança o pagamento de quem está pagando (na importação do
        extrato ou à mão, marcando o item), quando você apaga aqui ou quando a própria pessoa tira.
      </p>
      {(["MP", "FACCA"] as const).map((kind) => (
        <Card key={kind} className="p-4">
          <h2 className="mb-2 font-semibold">{kind}</h2>
          {lists[kind] === undefined ? (
            <p className="text-sm">Carregando…</p>
          ) : lists[kind]!.length ? (
            <ul className="divide-y text-sm">
              {lists[kind]!.map((item) => (
                <li key={item.id} className="flex items-center justify-between gap-2 py-2">
                  <span>
                    {day(item.createdAt)} · <strong>{item.payerName}</strong> paga{" "}
                    {BRL.format(item.value)} para <strong>{item.targetName}</strong>
                    {item.ownValue > 0 ? (
                      <span className="text-muted-foreground">
                        {" "}
                        (+ {BRL.format(item.ownValue)} da própria dívida)
                      </span>
                    ) : (
                      <></>
                    )}
                  </span>
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label="Apagar item"
                    disabled={isLoading}
                    onClick={() => handleDelete(item)}
                  >
                    <Trash2Icon className="size-4" />
                  </Button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-secondary-foreground">Nenhum item pendente.</p>
          )}
        </Card>
      ))}
    </div>
  );
};

export default PayListManager;
