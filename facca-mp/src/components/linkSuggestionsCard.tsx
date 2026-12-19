"use client";
import { useState } from "react";
import { LinkIcon } from "lucide-react";
import { Button } from "./ui/button";
import { Card } from "./ui/card";
import ConfirmButton from "./confirmButton";
import { toast } from "@/hooks/use-toast";

export interface LinkRow {
  id: string;
  left: string; // o que vai ser ligado
  right: string; // a quem
  reason: string;
}

type Loaded = { rows: LinkRow[]; unsure: string[]; unmatched: string[] };

// Procura ligações seguras, mostra a lista para conferir (todas marcadas) e
// liga as marcadas. O que não tem casamento seguro fica listado para o
// gerente ligar à mão.
const LinkSuggestionsCard = ({
  title,
  description,
  load,
  apply,
  onDone,
}: {
  title: string;
  description: string;
  load: () => Promise<Loaded | undefined>;
  apply: (
    ids: string[],
  ) => Promise<{ ok: true; linked: number; skipped: number } | { ok: false; error: string }>;
  onDone?: () => void;
}) => {
  const [data, setData] = useState<Loaded | null>(null);
  const [chosen, setChosen] = useState<Set<string>>(new Set());
  const [isLoading, setLoading] = useState(false);

  const search = async () => {
    if (isLoading) return;
    setLoading(true);
    const result = await load();
    setLoading(false);
    if (!result) {
      toast({ variant: "destructive", title: "Sem permissão." });
      return;
    }
    setData(result);
    setChosen(new Set(result.rows.map((r) => r.id)));
  };

  const toggle = (id: string) =>
    setChosen((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const link = async () => {
    if (isLoading) return;
    setLoading(true);
    const result = await apply([...chosen]);
    setLoading(false);
    if (!result.ok) {
      toast({ variant: "destructive", title: "Erro", description: result.error });
      return;
    }
    toast({
      title: `${result.linked} ligado(s)`,
      description: result.skipped ? `${result.skipped} já tinham sido ligados antes.` : undefined,
    });
    setData(null);
    onDone?.();
  };

  return (
    <Card className="space-y-3 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="flex items-center gap-2 font-semibold">
            <LinkIcon className="size-5" /> {title}
          </p>
          <p className="text-sm text-muted-foreground">{description}</p>
        </div>
        <Button variant="outline" onClick={search} disabled={isLoading}>
          {data ? "Procurar de novo" : "Procurar ligações"}
        </Button>
      </div>
      {data ? (
        <div className="space-y-3 text-sm">
          {data.rows.length ? (
            <>
              <ul className="max-h-72 divide-y overflow-auto rounded-md border">
                {data.rows.map((r) => (
                  <li key={r.id}>
                    <label className="flex items-center gap-2 px-2 py-1">
                      <input
                        type="checkbox"
                        checked={chosen.has(r.id)}
                        onChange={() => toggle(r.id)}
                      />
                      <span className="flex-1">
                        <strong>{r.left}</strong> → {r.right}
                      </span>
                      <span className="text-xs text-muted-foreground">{r.reason}</span>
                    </label>
                  </li>
                ))}
              </ul>
              <ConfirmButton
                title={`Ligar ${chosen.size}?`}
                description="Os marcados ficam ligados. Dá para mudar cada um depois, um por um."
                confirmLabel="Ligar"
                variant="default"
                size="default"
                onConfirm={link}
              >
                Ligar marcados ({chosen.size})
              </ConfirmButton>
            </>
          ) : (
            <p>Nenhuma ligação segura encontrada.</p>
          )}
          {data.unsure.length ? (
            <p>
              <strong>Mais de uma opção, ligue à mão:</strong> {data.unsure.join(", ")}
            </p>
          ) : (
            <></>
          )}
          {data.unmatched.length ? (
            <p className="text-muted-foreground">
              <strong>Sem nenhuma opção:</strong> {data.unmatched.join(", ")}
            </p>
          ) : (
            <></>
          )}
        </div>
      ) : (
        <></>
      )}
    </Card>
  );
};

export default LinkSuggestionsCard;
