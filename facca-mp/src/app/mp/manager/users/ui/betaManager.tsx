"use client";
import { useEffect, useState } from "react";
import { FlaskConicalIcon } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Switch } from "@/components/ui/switch";
import ConfirmButton from "@/components/confirmButton";
import { toast } from "@/hooks/use-toast";
import { getBetaSettings, setBetaOpen, setUserBetaTester } from "@/app/utils/db/beta";

// Versão beta: quem testa antes, e o interruptor que libera para todos.
const BetaManager = ({ users }: { users: { id: string; name: string | null }[] }) => {
  const [settings, setSettings] = useState<{
    open: boolean;
    testers: { id: string; name: string | null }[];
  }>();
  const [selected, setSelected] = useState("");

  const load = () => getBetaSettings().then(setSettings);
  useEffect(() => {
    load();
  }, []);

  const run = async (fn: () => Promise<{ ok: boolean; error?: string }>, title: string) => {
    const result = await fn();
    if (!result.ok) {
      toast({ variant: "destructive", title: "Erro", description: result.error });
      return;
    }
    toast({ title });
    load();
  };

  if (!settings) return <></>;
  const testerIds = new Set(settings.testers.map((t) => t.id));
  const others = users
    .filter((u) => !testerIds.has(u.id))
    .sort((a, b) => (a.name ?? "").localeCompare(b.name ?? "", "pt-BR"));

  return (
    <Card className="mx-2 my-4 space-y-3 p-4 lg:mx-auto lg:max-w-3xl">
      <h2 className="flex items-center gap-2 font-semibold">
        <FlaskConicalIcon className="size-5" /> Versão beta
      </h2>
      <div className="flex items-center justify-between gap-2 text-sm">
        <span>
          Liberada para todos
          <span className="block text-xs text-muted-foreground">
            {settings.open
              ? "Todo mundo vê as funções novas."
              : "Só gerentes e beta testers veem as funções novas."}
          </span>
        </span>
        <ConfirmButton
          title={settings.open ? "Voltar a versão beta só para os testers?" : "Liberar a versão beta para todos?"}
          description={
            settings.open
              ? "As funções novas somem para quem não é gerente nem beta tester."
              : "Todo mundo passa a ver a área FACCA, reembolso, transferência, dispositivos e avisos."
          }
          confirmLabel={settings.open ? "Voltar ao beta" : "Liberar"}
          variant={settings.open ? "outline" : "default"}
          onConfirm={() =>
            run(() => setBetaOpen(!settings.open), settings.open ? "Voltou ao beta" : "Liberada para todos")
          }
        >
          <Switch checked={settings.open} className="pointer-events-none" />
        </ConfirmButton>
      </div>
      <div>
        <p className="mb-1 text-sm font-semibold">Beta testers ({settings.testers.length})</p>
        <ul className="divide-y text-sm">
          {settings.testers.map((t) => (
            <li key={t.id} className="flex items-center justify-between py-1">
              {t.name}
              <button
                className="text-xs text-red-600"
                onClick={() => run(() => setUserBetaTester(t.id, false), "Tirado do beta")}
              >
                Tirar
              </button>
            </li>
          ))}
        </ul>
        <div className="mt-2 flex gap-2">
          <select
            className="w-full rounded-md border bg-background p-2 text-sm"
            value={selected}
            onChange={(e) => setSelected(e.target.value)}
          >
            <option value="">Adicionar beta tester…</option>
            {others.map((u) => (
              <option key={u.id} value={u.id}>
                {u.name}
              </option>
            ))}
          </select>
          <button
            className="rounded-md border px-3 text-sm"
            disabled={!selected}
            onClick={() =>
              run(() => setUserBetaTester(selected, true), "Agora é beta tester").then(() =>
                setSelected(""),
              )
            }
          >
            Adicionar
          </button>
        </div>
      </div>
    </Card>
  );
};

export default BetaManager;
