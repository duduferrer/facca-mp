"use client";
import { useState } from "react";
import { MessageSquareTextIcon } from "lucide-react";
import { Button } from "./ui/button";
import { Card } from "./ui/card";
import { Input } from "./ui/input";
import ConfirmButton from "./confirmButton";
import { toast } from "@/hooks/use-toast";
import { getPushCandidates, sendCustomPush } from "@/app/utils/db/notifications";
import { CUSTOM_PUSH_LIMITS } from "@/lib/customPush";

type Candidate = { id: string; name: string; canReceive: boolean };

// Mensagem push escrita pelo gerente para as pessoas escolhidas.
// Só recebe quem tem push ativo e deixou "Mensagens da gerência" ligado.
const CustomPushCard = () => {
  const [open, setOpen] = useState(false);
  const [candidates, setCandidates] = useState<Candidate[]>([]);
  const [chosen, setChosen] = useState<Set<string>>(new Set());
  const [filter, setFilter] = useState("");
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [isLoading, setLoading] = useState(false);

  const toggleOpen = async () => {
    if (open) {
      setOpen(false);
      return;
    }
    setCandidates((await getPushCandidates()) ?? []);
    setOpen(true);
  };

  const toggle = (id: string) =>
    setChosen((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const term = filter.trim().toLowerCase();
  const shown = candidates.filter((c) => c.name.toLowerCase().includes(term));
  const receivers = candidates.filter((c) => c.canReceive);
  const ready = title.trim() && body.trim() && chosen.size > 0;

  const send = async () => {
    if (isLoading) return;
    setLoading(true);
    const result = await sendCustomPush({ title, body, userIds: [...chosen] });
    setLoading(false);
    if (!result.ok) {
      toast({ variant: "destructive", title: "Erro", description: result.error });
      return;
    }
    toast({
      title: `Mensagem enviada a ${result.people} pessoa(s)`,
      description: [
        `${result.pushes} notificação(ões).`,
        result.skipped ? `${result.skipped} não recebem (push desligado).` : "",
      ]
        .filter(Boolean)
        .join(" "),
    });
    setTitle("");
    setBody("");
    setChosen(new Set());
  };

  return (
    <Card className="space-y-3 p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="flex items-center gap-2 font-semibold">
          <MessageSquareTextIcon className="size-5" /> Mensagem por push
        </p>
        <Button variant="outline" onClick={toggleOpen}>
          {open ? "Fechar" : "Escrever"}
        </Button>
      </div>
      {open ? (
        <div className="space-y-3">
          <label className="block text-sm">
            Título
            <Input
              value={title}
              maxLength={CUSTOM_PUSH_LIMITS.title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Ex.: Café novo na cozinha"
              className="mt-1"
            />
          </label>
          <label className="block text-sm">
            Mensagem
            <textarea
              value={body}
              maxLength={CUSTOM_PUSH_LIMITS.body}
              onChange={(e) => setBody(e.target.value)}
              rows={3}
              className="mt-1 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
            />
            <span className="block text-right text-xs text-muted-foreground">
              {body.length}/{CUSTOM_PUSH_LIMITS.body}
            </span>
          </label>

          <div className="rounded-md border bg-secondary p-3 text-sm">
            <p className="text-xs text-muted-foreground">Prévia da notificação</p>
            <p className="font-semibold">{title.trim() || "Título"}</p>
            <p className="whitespace-pre-line">{body.trim() || "Mensagem"}</p>
          </div>

          <div className="space-y-2 rounded-md border p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm text-muted-foreground">
                Quem recebe ({chosen.size} de {receivers.length} com push ativo)
              </p>
              <Button
                size="sm"
                variant="outline"
                onClick={() =>
                  setChosen(
                    chosen.size == receivers.length
                      ? new Set()
                      : new Set(receivers.map((c) => c.id)),
                  )
                }
              >
                {chosen.size == receivers.length && receivers.length
                  ? "Desmarcar todos"
                  : "Marcar todos"}
              </Button>
            </div>
            <Input
              placeholder="Buscar nome"
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
            />
            <ul className="max-h-60 divide-y overflow-auto text-sm">
              {shown.map((c) => (
                <li key={c.id}>
                  <label
                    className={`flex items-center justify-between gap-2 py-1 ${
                      c.canReceive ? "" : "text-muted-foreground"
                    }`}
                  >
                    <span className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        disabled={!c.canReceive}
                        checked={chosen.has(c.id)}
                        onChange={() => toggle(c.id)}
                      />
                      {c.name}
                    </span>
                    {c.canReceive ? <></> : <span className="text-xs">push desligado</span>}
                  </label>
                </li>
              ))}
              {!shown.length ? (
                <li className="py-1 text-muted-foreground">Ninguém encontrado.</li>
              ) : (
                <></>
              )}
            </ul>
          </div>

          {ready ? (
            <ConfirmButton
              title={`Enviar para ${chosen.size} pessoa(s)?`}
              description={`"${title.trim()}": ${body.trim()}`}
              confirmLabel="Enviar"
              variant="default"
              size="default"
              onConfirm={send}
            >
              {isLoading ? "Enviando…" : `Enviar (${chosen.size})`}
            </ConfirmButton>
          ) : (
            <Button disabled>Enviar</Button>
          )}
        </div>
      ) : (
        <></>
      )}
    </Card>
  );
};

export default CustomPushCard;
