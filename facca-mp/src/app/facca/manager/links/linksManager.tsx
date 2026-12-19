"use client";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { toast } from "@/hooks/use-toast";
import {
  approveLinkRequest,
  getLinkRequests,
  LinkRequestItem,
  rejectLinkRequest,
} from "@/app/utils/db/facca/linkRequests";

const statusText = { PENDING: "Esperando", APPROVED: "Aprovado", REJECTED: "Recusado" };
const br = (day: string) => day.split("-").reverse().join("/");

// Pedidos de quem quer ligar a conta a um nome da FACCA.
const LinksManager = () => {
  const [requests, setRequests] = useState<LinkRequestItem[]>();
  const load = () => getLinkRequests().then(setRequests);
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

  const pending = requests?.filter((r) => r.status == "PENDING") ?? [];
  const others = requests?.filter((r) => r.status != "PENDING") ?? [];

  return (
    <div className="space-y-4 pb-8">
      <Card className="p-4">
        <h2 className="mb-2 font-semibold">Esperando aprovação ({pending.length})</h2>
        {requests === undefined ? (
          <p className="text-sm">Carregando…</p>
        ) : pending.length ? (
          <ul className="divide-y text-sm">
            {pending.map((r) => (
              <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <span>
                  <strong>{r.userName}</strong>
                  {r.userEmail && r.userEmail != r.userName ? ` (${r.userEmail})` : ""} quer ser{" "}
                  <strong>{r.memberName}</strong> · {br(r.createdAt)}
                  {r.memberTakenBy ? (
                    <span className="block text-xs text-destructive">
                      Esse nome já está ligado a {r.memberTakenBy}.
                    </span>
                  ) : (
                    <></>
                  )}
                </span>
                <span className="flex gap-2">
                  <Button
                    size="sm"
                    disabled={!!r.memberTakenBy}
                    onClick={() => act(() => approveLinkRequest(r.id), "Conta ligada")}
                  >
                    Aprovar
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => act(() => rejectLinkRequest(r.id), "Recusado")}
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
                  {r.userName} → {r.memberName}
                </span>
                <span>{statusText[r.status]}</span>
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

export default LinksManager;
