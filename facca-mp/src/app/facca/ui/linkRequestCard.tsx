"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { toast } from "@/hooks/use-toast";
import {
  cancelMyLinkRequest,
  getMyLinkState,
  MyLinkState,
  requestMemberLink,
} from "@/app/utils/db/facca/linkRequests";

const selectClass = "h-9 w-full rounded-md border border-input bg-background px-2 text-sm";
const br = (day: string) => day.split("-").reverse().join("/");

// Conta ainda sem nome da FACCA: a pessoa escolhe o nome dela e o gerente aprova.
const LinkRequestCard = () => {
  const router = useRouter();
  const [state, setState] = useState<MyLinkState | null>();
  const [memberId, setMemberId] = useState("");
  const [isLoading, setLoading] = useState(false);

  const load = () => getMyLinkState().then(setState);
  useEffect(() => {
    load();
  }, []);

  const run = async (fn: () => Promise<{ ok: boolean; error?: string }>, title: string) => {
    setLoading(true);
    const result = await fn();
    setLoading(false);
    if (!result.ok) {
      toast({ variant: "destructive", title: "Erro", description: result.error });
      return;
    }
    toast({ title });
    setMemberId("");
    await load();
    router.refresh();
  };

  if (state === undefined) return <></>;
  if (!state || state.linkedTo) {
    return (
      <Card className="p-4 text-sm text-secondary-foreground">
        Sua conta ainda não está ligada a um nome da FACCA.
      </Card>
    );
  }

  return (
    <Card className="space-y-3 p-4 text-sm">
      <h2 className="font-semibold">Qual é o seu nome na FACCA?</h2>
      {state.pending ? (
        <>
          <p>
            Você pediu para ser <strong>{state.pending.memberName}</strong> em{" "}
            {br(state.pending.createdAt)}. Um gerente precisa aprovar; depois disso aparecem aqui as
            suas mensalidades e afastamentos.
          </p>
          <Button
            size="sm"
            variant="outline"
            disabled={isLoading}
            onClick={() => run(cancelMyLinkRequest, "Pedido cancelado")}
          >
            Cancelar pedido
          </Button>
        </>
      ) : (
        <>
          <p className="text-secondary-foreground">
            Escolha o seu nome para ver as suas mensalidades e registrar afastamentos. Um gerente
            confere e aprova.
          </p>
          {state.rejected ? (
            <p className="text-destructive">
              O pedido para ser {state.rejected.memberName} foi recusado em{" "}
              {br(state.rejected.reviewedAt)}. Se for engano, fale com um gerente.
            </p>
          ) : (
            <></>
          )}
          {state.options.length ? (
            <div className="flex flex-col gap-2 sm:flex-row">
              <select
                className={selectClass}
                value={memberId}
                onChange={(e) => setMemberId(e.target.value)}
                aria-label="Seu nome na FACCA"
              >
                <option value="">Escolha o seu nome</option>
                {state.options.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                  </option>
                ))}
              </select>
              <Button
                disabled={!memberId || isLoading}
                onClick={() => run(() => requestMemberLink(memberId), "Pedido enviado ao gerente")}
              >
                Pedir ligação
              </Button>
            </div>
          ) : (
            <p className="text-secondary-foreground">
              Todos os nomes já estão ligados a uma conta. Fale com um gerente.
            </p>
          )}
        </>
      )}
    </Card>
  );
};

export default LinkRequestCard;
