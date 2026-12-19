"use client";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { toast } from "@/hooks/use-toast";
import { BRL } from "@/app/utils/convertAsCurrency";
import { getMyRefunds, RefundItem, requestRefund } from "@/app/utils/db/refunds";

const statusText = { PENDING: "Esperando aprovação", APPROVED: "Aprovado", REJECTED: "Recusado" };

const RefundForm = () => {
  const [refunds, setRefunds] = useState<RefundItem[] | null>();
  const [value, setValue] = useState("");
  const [description, setDescription] = useState("");
  const [target, setTarget] = useState<"MP" | "FACCA">("MP");
  const [isLoading, setLoading] = useState(false);

  const load = () => getMyRefunds().then(setRefunds);
  useEffect(() => {
    load();
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isLoading) return;
    setLoading(true);
    const result = await requestRefund(Number(value.replace(",", ".")), description, target);
    setLoading(false);
    if (!result.ok) {
      toast({ variant: "destructive", title: "Erro", description: result.error });
      return;
    }
    toast({ title: "Pedido enviado", description: "Um gerente vai aprovar." });
    setValue("");
    setDescription("");
    load();
  };

  if (refunds === null) {
    return <Card className="p-4 text-sm">Entre com a sua conta para pedir reembolso.</Card>;
  }

  return (
    <>
      <Card className="p-4">
        <form onSubmit={handleSubmit} className="space-y-3">
          <p className="text-sm text-secondary-foreground">
            Pagou algo do seu bolso para a FACCA ou para o marketplace? Peça o
            valor de volta no seu saldo. Um gerente aprova.
          </p>
          <Input
            inputMode="decimal"
            placeholder="Valor"
            value={value}
            onChange={(e) => setValue(e.target.value)}
            required
          />
          <Input
            placeholder="O que foi comprado"
            value={description}
            maxLength={300}
            onChange={(e) => setDescription(e.target.value)}
            required
          />
          <div className="flex gap-4 text-sm">
            <span>Creditar no saldo:</span>
            <label className="flex items-center gap-1">
              <input type="radio" checked={target == "MP"} onChange={() => setTarget("MP")} />
              MP
            </label>
            <label className="flex items-center gap-1">
              <input
                type="radio"
                checked={target == "FACCA"}
                onChange={() => setTarget("FACCA")}
              />
              FACCA
            </label>
          </div>
          <Button type="submit" disabled={isLoading} className="w-full">
            Pedir reembolso
          </Button>
        </form>
      </Card>
      <Card className="p-4">
        <h2 className="mb-2 font-semibold">Seus pedidos</h2>
        {refunds?.length ? (
          <ul className="divide-y text-sm">
            {refunds.map((r) => (
              <li key={r.id} className="flex justify-between gap-2 py-2">
                <span>
                  {r.createdAt.split("-").reverse().join("/")} · {r.description} · {r.target}
                </span>
                <span className="text-right">
                  {BRL.format(r.value)}
                  <br />
                  <span className="text-xs text-muted-foreground">{statusText[r.status]}</span>
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-secondary-foreground">Nenhum pedido.</p>
        )}
      </Card>
    </>
  );
};

export default RefundForm;
