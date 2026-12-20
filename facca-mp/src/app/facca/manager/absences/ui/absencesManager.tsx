"use client";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { toast } from "@/hooks/use-toast";
import {
  approveAbsence,
  createAbsence,
  deleteAbsence,
  getAbsences,
  ManagedAbsence,
} from "@/app/utils/db/facca/absences";
import { getFaccaMembers, ManagedMember } from "@/app/utils/db/facca/members";
import { formatDayBR, parseDay } from "@/lib/faccaFees";
import ScaleImport from "./scaleImport";

const selectClass =
  "h-10 w-full rounded-md border border-input bg-background px-2 text-sm";
const br = (day: string) => formatDayBR(parseDay(day)!);

const AbsencesManager = () => {
  const [absences, setAbsences] = useState<ManagedAbsence[]>();
  const [members, setMembers] = useState<ManagedMember[]>([]);
  const [memberId, setMemberId] = useState("");
  const [begin, setBegin] = useState("");
  const [end, setEnd] = useState("");
  const [observation, setObservation] = useState("");
  const [isLoading, setLoading] = useState(false);

  const load = () => getAbsences().then(setAbsences);
  useEffect(() => {
    load();
    getFaccaMembers().then((list) => setMembers(list ?? []));
  }, []);

  const notify = (result: { ok: boolean; error?: string }, title: string) => {
    if (!result.ok) {
      toast({ variant: "destructive", title: "Erro", description: result.error });
      return false;
    }
    toast({ title });
    load();
    return true;
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isLoading) return;
    setLoading(true);
    const result = await createAbsence(memberId, begin, end, observation);
    setLoading(false);
    if (notify(result, "Afastamento lançado")) {
      setBegin("");
      setEnd("");
      setObservation("");
    }
  };

  const pending = absences?.filter((a) => !a.approved) ?? [];
  const approved = absences?.filter((a) => a.approved) ?? [];

  const row = (absence: ManagedAbsence) => (
    <li key={absence.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
      <div className="text-sm">
        <p className="font-semibold">{absence.memberName}</p>
        <p>
          {br(absence.beginDate)} a {br(absence.endDate)}
          {absence.observation ? ` · ${absence.observation}` : ""}
        </p>
        {absence.createdBy ? (
          <p className="text-xs text-muted-foreground">
            Registrado por {absence.createdBy}
          </p>
        ) : (
          <></>
        )}
      </div>
      <div className="flex gap-2">
        {!absence.approved ? (
          <Button
            size="sm"
            onClick={async () => notify(await approveAbsence(absence.id), "Aprovado")}
          >
            Aprovar
          </Button>
        ) : (
          <></>
        )}
        <Button
          size="sm"
          variant="outline"
          onClick={async () => notify(await deleteAbsence(absence.id), "Apagado")}
        >
          {absence.approved ? "Apagar" : "Recusar"}
        </Button>
      </div>
    </li>
  );

  return (
    <div className="space-y-4 pb-8">
      <Card className="p-4">
        <h2 className="mb-2 font-semibold">
          Esperando aprovação ({pending.length})
        </h2>
        {absences === undefined ? (
          <p className="text-sm">Carregando…</p>
        ) : pending.length ? (
          <ul className="divide-y">{pending.map(row)}</ul>
        ) : (
          <p className="text-sm text-secondary-foreground">Nada esperando.</p>
        )}
      </Card>
      <ScaleImport onDone={load} />
      <Card className="p-4">
        <form onSubmit={handleCreate} className="space-y-2">
          <h2 className="font-semibold">Lançar afastamento (já aprovado)</h2>
          <select
            className={selectClass}
            value={memberId}
            onChange={(e) => setMemberId(e.target.value)}
            required
          >
            <option value="">Escolha o membro</option>
            {members.map((member) => (
              <option key={member.id} value={member.id}>
                {member.name}
              </option>
            ))}
          </select>
          <div className="grid grid-cols-2 gap-2">
            <label className="text-sm">
              Início
              <Input type="date" value={begin} onChange={(e) => setBegin(e.target.value)} required />
            </label>
            <label className="text-sm">
              Fim
              <Input type="date" value={end} onChange={(e) => setEnd(e.target.value)} required />
            </label>
          </div>
          <Input
            placeholder="Motivo (opcional)"
            value={observation}
            onChange={(e) => setObservation(e.target.value)}
            maxLength={200}
          />
          <Button type="submit" disabled={isLoading}>
            Lançar
          </Button>
        </form>
      </Card>
      <Card className="p-4">
        <h2 className="mb-2 font-semibold">Aprovados</h2>
        {approved.length ? (
          <ul className="divide-y">{approved.map(row)}</ul>
        ) : (
          <p className="text-sm text-secondary-foreground">Nenhum.</p>
        )}
      </Card>
    </div>
  );
};

export default AbsencesManager;
