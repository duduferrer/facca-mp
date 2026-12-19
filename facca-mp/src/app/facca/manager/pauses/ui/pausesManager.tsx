"use client";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { toast } from "@/hooks/use-toast";
import {
  deleteFaccaPause,
  endFaccaPause,
  getFaccaPauses,
  ManagedPause,
  startFaccaPause,
} from "@/app/utils/db/facca/pauses";
import { getFaccaMembers, ManagedMember } from "@/app/utils/db/facca/members";

const selectClass =
  "h-10 w-full rounded-md border border-input bg-background px-2 text-sm";
const br = (day: string) => day.split("-").reverse().join("/");

const PausesManager = () => {
  const [pauses, setPauses] = useState<ManagedPause[]>();
  const [members, setMembers] = useState<ManagedMember[]>([]);
  const [memberId, setMemberId] = useState("");
  const [begin, setBegin] = useState("");
  const [observation, setObservation] = useState("");
  const [isLoading, setLoading] = useState(false);

  const load = () => getFaccaPauses().then(setPauses);
  useEffect(() => {
    load();
    getFaccaMembers().then((list) => setMembers(list ?? []));
  }, []);

  const done = (result: { ok: boolean; error?: string }, title: string) => {
    if (!result.ok) {
      toast({ variant: "destructive", title: "Erro", description: result.error });
      return false;
    }
    toast({ title });
    load();
    return true;
  };

  const handleStart = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isLoading) return;
    setLoading(true);
    const result = await startFaccaPause(memberId, begin, observation);
    setLoading(false);
    if (done(result, "Membro afastado")) {
      setMemberId("");
      setObservation("");
    }
  };

  return (
    <div className="space-y-4 pb-8">
      <Card className="p-4">
        <form onSubmit={handleStart} className="space-y-2">
          <p className="text-sm text-secondary-foreground">
            O membro fica fora da FACCA a partir da data escolhida, sem
            mensalidade, até ele apertar &quot;Voltei&quot; na página da FACCA (ou
            você encerrar aqui).
          </p>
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
          <label className="block text-sm">
            Afastado a partir de
            <Input type="date" value={begin} onChange={(e) => setBegin(e.target.value)} required />
          </label>
          <Input
            placeholder="Motivo (opcional)"
            value={observation}
            maxLength={200}
            onChange={(e) => setObservation(e.target.value)}
          />
          <Button type="submit" disabled={isLoading}>
            Afastar
          </Button>
        </form>
      </Card>
      <Card className="p-4">
        <h2 className="mb-2 font-semibold">Afastamentos longos</h2>
        {pauses === undefined ? (
          <p className="text-sm">Carregando…</p>
        ) : pauses.length ? (
          <ul className="divide-y text-sm">
            {pauses.map((p) => (
              <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <span>
                  <strong>{p.memberName}</strong> · desde {br(p.beginDate)}
                  {p.endDate ? ` até ${br(p.endDate)}` : " · ainda afastado"}
                  {p.observation ? ` · ${p.observation}` : ""}
                </span>
                <span className="flex gap-2">
                  {!p.endDate ? (
                    <Button
                      size="sm"
                      onClick={async () => done(await endFaccaPause(p.id), "Retorno registrado")}
                    >
                      Encerrar hoje
                    </Button>
                  ) : (
                    <></>
                  )}
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={async () => done(await deleteFaccaPause(p.id), "Apagado")}
                  >
                    Apagar
                  </Button>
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

export default PausesManager;
