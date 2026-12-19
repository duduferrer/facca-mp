"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Trash2Icon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { toast } from "@/hooks/use-toast";
import {
  deleteMyAbsence,
  registerMyAbsence,
} from "@/app/utils/db/facca/absences";
import { formatDayBR, parseDay } from "@/lib/faccaFees";

interface Absence {
  id: string;
  beginDate: string;
  endDate: string;
  observation: string | null;
}

const br = (day: string) => formatDayBR(parseDay(day)!);

// Afastamentos da própria pessoa. Não mostra se já foram aprovados.
const MyAbsences = ({ absences }: { absences: Absence[] }) => {
  const router = useRouter();
  const [begin, setBegin] = useState("");
  const [end, setEnd] = useState("");
  const [observation, setObservation] = useState("");
  const [isLoading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isLoading) return;
    setLoading(true);
    const result = await registerMyAbsence(begin, end, observation);
    setLoading(false);
    if (!result.ok) {
      toast({ variant: "destructive", title: "Erro", description: result.error });
      return;
    }
    toast({ title: "Afastamento registrado" });
    setBegin("");
    setEnd("");
    setObservation("");
    router.refresh();
  };

  const handleDelete = async (id: string) => {
    const result = await deleteMyAbsence(id);
    if (!result.ok) {
      toast({ variant: "destructive", title: "Erro", description: result.error });
      return;
    }
    router.refresh();
  };

  return (
    <Card className="space-y-3 p-4">
      <h2 className="font-semibold">Seus afastamentos</h2>
      <form onSubmit={handleSubmit} className="space-y-2">
        <div className="grid grid-cols-2 gap-2">
          <label className="text-sm">
            Início
            <Input
              type="date"
              value={begin}
              onChange={(e) => setBegin(e.target.value)}
              required
            />
          </label>
          <label className="text-sm">
            Fim
            <Input
              type="date"
              value={end}
              onChange={(e) => setEnd(e.target.value)}
              required
            />
          </label>
        </div>
        <Input
          placeholder="Motivo, ex.: férias"
          value={observation}
          onChange={(e) => setObservation(e.target.value)}
          maxLength={200}
          required
        />
        <Button type="submit" disabled={isLoading} className="w-full">
          Registrar afastamento
        </Button>
      </form>
      {absences.length ? (
        <ul className="divide-y text-sm">
          {absences.map((absence) => (
            <li key={absence.id} className="flex items-center justify-between py-2">
              <span>
                {br(absence.beginDate)} a {br(absence.endDate)}
                {absence.observation ? ` · ${absence.observation}` : ""}
              </span>
              <Button
                variant="ghost"
                size="icon"
                aria-label="Apagar afastamento"
                onClick={() => handleDelete(absence.id)}
              >
                <Trash2Icon className="size-4" />
              </Button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-secondary-foreground">
          Nenhum afastamento registrado.
        </p>
      )}
    </Card>
  );
};

export default MyAbsences;
