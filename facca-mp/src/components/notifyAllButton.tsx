"use client";
import { useState } from "react";
import { BellRingIcon, SmartphoneIcon } from "lucide-react";
import { Button } from "./ui/button";
import { Card } from "./ui/card";
import { Input } from "./ui/input";
import ConfirmButton from "./confirmButton";
import { toast } from "@/hooks/use-toast";
import { BRL } from "@/app/utils/convertAsCurrency";
import { getNotifyCandidates, notifyBalances } from "@/app/utils/db/notifications";

type Candidate = { id: string; name: string; balance: number; push: boolean };

// "Avisar todos": manda a cada um o próprio saldo e o Pix (FACCA ou MP).
// "Testar": manda o mesmo aviso só para as pessoas escolhidas, marcado com
// "TESTE - ... - TESTE", com o saldo real ou com um saldo informado.
const NotifyAllButton = ({ kind }: { kind: "MP" | "FACCA" }) => {
  const [onlyDebtors, setOnlyDebtors] = useState(true);
  const [isLoading, setLoading] = useState(false);
  const [candidates, setCandidates] = useState<Candidate[] | null>(null);
  const [chosen, setChosen] = useState<Set<string>>(new Set());
  const [filter, setFilter] = useState("");
  const [testBalance, setTestBalance] = useState("");
  const area = kind == "FACCA" ? "FACCA" : "Marketplace";

  const send = async (userIds?: string[]) => {
    if (isLoading) return;
    setLoading(true);
    const result = await notifyBalances(
      kind,
      onlyDebtors,
      userIds,
      userIds && testBalance.trim() ? testBalance.trim() : null,
    );
    setLoading(false);
    if (!result.ok) {
      toast({ variant: "destructive", title: "Erro", description: result.error });
      return;
    }
    toast({
      title: `Aviso enviado a ${result.people} pessoa(s)`,
      description: [
        `${result.emails} email(s) e ${result.pushes} notificação(ões).`,
        ...result.warnings,
      ].join(" "),
    });
  };

  const toggleTest = async () => {
    if (candidates) {
      setCandidates(null);
      return;
    }
    setCandidates((await getNotifyCandidates(kind)) ?? []);
  };

  const toggle = (id: string) =>
    setChosen((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const term = filter.trim().toLowerCase();
  const shown = candidates?.filter((c) => c.name.toLowerCase().includes(term)) ?? [];

  return (
    <Card className="space-y-3 p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="flex items-center gap-2 font-semibold">
            <BellRingIcon className="size-5" /> Avisar todos ({area})
          </p>
          <label className="mt-1 flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={onlyDebtors}
              onChange={(e) => setOnlyDebtors(e.target.checked)}
            />
            Só quem está devendo
          </label>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={toggleTest}>
            {candidates ? "Fechar teste" : "Testar"}
          </Button>
          <ConfirmButton
            title={`Avisar ${onlyDebtors ? "quem deve" : "todos"}?`}
            description={`Cada pessoa recebe o próprio saldo ${
              kind == "FACCA" ? "da FACCA" : "do Marketplace"
            } e o Pix para pagar, por email e notificação, menos quem desligou os avisos.`}
            confirmLabel="Avisar"
            variant="default"
            size="default"
            onConfirm={() => send()}
          >
            {isLoading ? "Enviando…" : "Avisar"}
          </ConfirmButton>
        </div>
      </div>
      {candidates ? (
        <div className="space-y-2 rounded-md border p-3">
          <p className="text-sm text-muted-foreground">
            Escolha quem recebe o aviso de teste (o mesmo que &quot;Avisar todos&quot; manda,
            começando com &quot;TESTE -&quot; e terminando com &quot;- TESTE&quot;).
          </p>
          <label className="block text-sm">
            Saldo usado no teste (opcional)
            <Input
              inputMode="decimal"
              placeholder="Ex.: -25,50. Vazio usa o saldo real de cada pessoa"
              value={testBalance}
              onChange={(e) => setTestBalance(e.target.value)}
              className="mt-1"
            />
          </label>
          <Input
            placeholder="Buscar nome"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
          />
          <ul className="max-h-60 divide-y overflow-auto text-sm">
            {shown.map((c) => (
              <li key={c.id}>
                <label className="flex items-center justify-between gap-2 py-1">
                  <span className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={chosen.has(c.id)}
                      onChange={() => toggle(c.id)}
                    />
                    {c.name}
                    {c.push ? (
                      <SmartphoneIcon
                        className="size-3 text-muted-foreground"
                        aria-label="Tem push ativo"
                      />
                    ) : (
                      <></>
                    )}
                  </span>
                  <span className={c.balance < 0 ? "text-red-600" : ""}>
                    {BRL.format(c.balance)}
                  </span>
                </label>
              </li>
            ))}
            {!shown.length ? (
              <li className="py-1 text-muted-foreground">Ninguém encontrado.</li>
            ) : (
              <></>
            )}
          </ul>
          <ConfirmButton
            title={`Enviar teste para ${chosen.size} pessoa(s)?`}
            description={`Elas recebem ${
              testBalance.trim() ? `o saldo de R$ ${testBalance.trim()}` : "o próprio saldo"
            } e o Pix, por email e notificação, marcado como TESTE, conforme o que cada uma deixou ligado.`}
            confirmLabel="Enviar"
            variant="default"
            size="default"
            onConfirm={() => send([...chosen])}
          >
            Enviar teste ({chosen.size})
          </ConfirmButton>
        </div>
      ) : (
        <></>
      )}
    </Card>
  );
};

export default NotifyAllButton;
