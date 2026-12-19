"use client";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { toast } from "@/hooks/use-toast";
import { BRL } from "@/app/utils/convertAsCurrency";
import { approveRefund, getRefunds, RefundItem, rejectRefund } from "@/app/utils/db/refunds";

const statusText = { PENDING: "Esperando", APPROVED: "Aprovado", REJECTED: "Recusado" };

const RefundsManager = () => {
  const [refunds, setRefunds] = useState<RefundItem[]>();
  const load = () => getRefunds().then(setRefunds);
  useEffect(() => {
    load();
  }, []);

  const act = async (fn: () => Promise<{ ok: boolean; error?: string }>, title: string) => {
    const result = await fn();
    if (!result.ok) {
      toast({ variant: "destructive", title: "Erro", description: result.error });
      return;
    }
    toast({ title });
    load();
  };

  const pending = refunds?.filter((r) => r.status == "PENDING") ?? [];
  const others = refunds?.filter((r) => r.status != "PENDING") ?? [];

  return (
    <div className="space-y-4 pb-8">
      <Card className="p-4">
        <h2 className="mb-2 font-semibold">Esperando aprovação ({pending.length})</h2>
        {refunds === undefined ? (
          <p className="text-sm">Carregando…</p>
        ) : pending.length ? (
          <ul className="divide-y text-sm">
            {pending.map((r) => (
              <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <span>
                  <strong>{r.userName}</strong> · {r.description}
                  <br />
                  {BRL.format(r.value)} no saldo {r.target} ·{" "}
                  {r.createdAt.split("-").reverse().join("/")}
                </span>
                <span className="flex gap-2">
                  <Button size="sm" onClick={() => act(() => approveRefund(r.id), "Aprovado e creditado")}>
                    Aprovar
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => act(() => rejectRefund(r.id), "Recusado")}
                  >
                    Recusar
                  </Button>
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-secondary-foreground">Nada esperando.</p>
        )}
      </Card>
      <Card className="p-4">
        <h2 className="mb-2 font-semibold">Já analisados</h2>
        {others.length ? (
          <ul className="divide-y text-sm">
            {others.map((r) => (
              <li key={r.id} className="flex justify-between gap-2 py-1">
                <span>
                  {r.userName} · {r.description} · {r.target}
                </span>
                <span>
                  {BRL.format(r.value)} · {statusText[r.status]}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-secondary-foreground">Nenhum.</p>
        )}
      </Card>
    </div>
  );
};

export default RefundsManager;
