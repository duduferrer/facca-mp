"use client";
import { useEffect, useState } from "react";
import { DownloadIcon, Trash2Icon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import ConfirmButton from "@/components/confirmButton";
import RoutersCard from "./routersCard";
import LinkSuggestionsCard from "@/components/linkSuggestionsCard";
import { toast } from "@/hooks/use-toast";
import {
  addMacDevice,
  approveMacDevice,
  deleteMacDevice,
  deleteMacGroup,
  applyMacLinks,
  getMacGroups,
  getMacLinkSuggestions,
  getMacTxt,
  importMacDevices,
  MacDeviceItem,
  MacGroup,
  rejectMacDevice,
  setMacGroupMember,
} from "@/app/utils/db/macDevices";

const statusText = { PENDING: "Esperando", APPROVED: "Liberado", REJECTED: "Recusado" };
const statusColor = {
  PENDING: "text-amber-600",
  APPROVED: "text-green-600",
  REJECTED: "text-red-600",
};

type Data = { groups: MacGroup[]; members: { id: string; name: string }[] };

const MacManager = () => {
  const [data, setData] = useState<Data | null>();
  const [filter, setFilter] = useState("");
  const [newMember, setNewMember] = useState("");
  const [newName, setNewName] = useState("");
  const [newMac, setNewMac] = useState("");
  const [newLabel, setNewLabel] = useState("");
  const [importText, setImportText] = useState("");
  const [busy, setBusy] = useState(false);
  const [version, setVersion] = useState(0);

  const load = () => {
    setVersion((v) => v + 1);
    return getMacGroups().then((d) => setData(d ?? null));
  };
  useEffect(() => {
    load();
  }, []);

  const run = async (
    fn: () => Promise<{ ok: boolean; error?: string }>,
    title: string,
    after?: () => void,
  ) => {
    if (busy) return;
    setBusy(true);
    const result = await fn();
    setBusy(false);
    if (!result.ok) {
      toast({ variant: "destructive", title: "Erro", description: result.error });
      return;
    }
    toast({ title });
    after?.();
    load();
  };

  const download = async () => {
    const txt = await getMacTxt();
    if (txt === null) return;
    const url = URL.createObjectURL(new Blob([txt], { type: "text/plain" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = "mac.txt";
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImport = async () => {
    if (busy) return;
    setBusy(true);
    const result = await importMacDevices(importText);
    setBusy(false);
    if (!result.ok) {
      toast({ variant: "destructive", title: "Erro", description: result.error });
      return;
    }
    toast({
      title: `${result.created} MAC(s) importado(s)`,
      description: [
        result.duplicates ? `${result.duplicates} já estavam cadastrados.` : "",
        result.invalid.length
          ? `Inválidos: ${result.invalid.map((i) => `${i.name || "?"} (${i.value})`).join(", ")}`
          : "",
      ]
        .filter(Boolean)
        .join(" "),
    });
    setImportText("");
    load();
  };

  if (data === undefined) return <p className="text-sm">Carregando…</p>;
  if (data === null) return <Card className="p-4 text-sm">Sem permissão.</Card>;

  const all = data.groups.flatMap((g) => g.devices.map((d) => ({ ...d, group: g })));
  const pending = all.filter((d) => d.status == "PENDING");
  const approved = all.filter((d) => d.status == "APPROVED").length;
  const term = filter.trim().toLowerCase();
  const groups = term
    ? data.groups.filter(
        (g) =>
          g.name.toLowerCase().includes(term) ||
          g.devices.some((d) => d.mac.includes(term) || d.label.toLowerCase().includes(term)),
      )
    : data.groups;

  const deviceLine = (d: MacDeviceItem) => (
    <span>
      <span className="font-mono">{d.mac.toUpperCase()}</span>
      {d.label ? ` · ${d.label}` : ""}
      {d.random ? (
        <span className="block text-xs text-muted-foreground">
          Endereço privado do celular: muda se a pessoa esquecer a rede.
        </span>
      ) : (
        <></>
      )}
    </span>
  );

  return (
    <div className="space-y-4 pb-8">
      <Card className="flex flex-wrap items-center justify-between gap-3 p-4">
        <p className="text-sm">
          {data.groups.length} pessoa(s) · {approved} MAC(s) liberado(s) no mac.txt
        </p>
        <Button onClick={download}>
          <DownloadIcon className="mr-2 size-4" /> Baixar mac.txt
        </Button>
      </Card>

      <RoutersCard refreshKey={version} />

      <LinkSuggestionsCard
        title="Ligar MACs aos membros da FACCA"
        description="Liga cada pessoa sem membro ao membro certo, quando só há uma opção."
        load={async () => {
          const r = await getMacLinkSuggestions();
          return r
            ? {
                rows: r.sure.map((s) => ({
                  id: `${s.key}|${s.memberId}`,
                  left: `${s.ownerName} (${s.devices} MAC)`,
                  right: s.memberName,
                  reason: s.reason,
                })),
                unsure: r.unsure,
                unmatched: r.unmatched,
              }
            : undefined;
        }}
        apply={(ids) =>
          applyMacLinks(
            ids.map((id) => {
              const [key, memberId] = id.split("|");
              return { key, memberId };
            }),
          )
        }
        onDone={load}
      />

      <Card className="p-4">
        <h2 className="mb-2 font-semibold">Esperando aprovação ({pending.length})</h2>
        {pending.length ? (
          <ul className="divide-y text-sm">
            {pending.map((d) => (
              <li key={d.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <span>
                  <strong>{d.group.name}</strong> · {deviceLine(d)}
                </span>
                <span className="flex gap-2">
                  <Button size="sm" onClick={() => run(() => approveMacDevice(d.id), "Liberado")}>
                    Aprovar
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => run(() => rejectMacDevice(d.id), "Recusado")}
                  >
                    Recusar
                  </Button>
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted-foreground">Nada esperando.</p>
        )}
      </Card>

      <Card className="space-y-2 p-4">
        <h2 className="font-semibold">Cadastrar dispositivo</h2>
        <select
          className="w-full rounded-md border bg-background p-2 text-sm"
          value={newMember}
          onChange={(e) => setNewMember(e.target.value)}
        >
          <option value="">Membro da FACCA…</option>
          {data.members.map((m) => (
            <option key={m.id} value={m.id}>
              {m.name}
            </option>
          ))}
        </select>
        {!newMember ? (
          <Input
            placeholder="Ou o nome (quem não é membro)"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
          />
        ) : (
          <></>
        )}
        <div className="flex gap-2">
          <Input placeholder="AA:BB:CC:DD:EE:FF" value={newMac} onChange={(e) => setNewMac(e.target.value)} />
          <Input
            placeholder="Aparelho (opcional)"
            value={newLabel}
            onChange={(e) => setNewLabel(e.target.value)}
          />
        </div>
        <Button
          disabled={busy}
          onClick={() =>
            run(
              () =>
                addMacDevice({
                  memberId: newMember || null,
                  ownerName: newName,
                  mac: newMac,
                  label: newLabel,
                }),
              "Dispositivo liberado",
              () => {
                setNewMac("");
                setNewLabel("");
              },
            )
          }
        >
          Cadastrar
        </Button>
      </Card>

      <Card className="space-y-2 p-4">
        <h2 className="font-semibold">Importar da planilha</h2>
        <p className="text-sm text-muted-foreground">
          Copie as linhas das respostas do formulário (nome e MACs) e cole aqui. Os MACs válidos
          entram liberados; os repetidos são ignorados.
        </p>
        <textarea
          className="h-28 w-full rounded-md border bg-background p-2 font-mono text-xs"
          value={importText}
          onChange={(e) => setImportText(e.target.value)}
        />
        <Button disabled={busy || !importText.trim()} onClick={handleImport}>
          Importar
        </Button>
      </Card>

      <Card className="p-4">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-semibold">Pessoas e dispositivos</h2>
          <Input
            className="max-w-48"
            placeholder="Buscar nome ou MAC"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
          />
        </div>
        <div className="space-y-3">
          {groups.map((g) => (
            <div key={g.key} className="rounded-md border p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-semibold">
                  {g.name}
                  {g.memberId ? "" : <span className="ml-2 text-xs font-normal text-muted-foreground">não ligado a membro</span>}
                </p>
                <span className="flex items-center gap-2">
                  <select
                    className="rounded-md border bg-background p-1 text-xs"
                    value={g.memberId ?? ""}
                    onChange={(e) =>
                      run(() => setMacGroupMember(g.key, e.target.value || null), "Membro atualizado")
                    }
                  >
                    <option value="">Sem membro</option>
                    {data.members.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.name}
                      </option>
                    ))}
                  </select>
                  <ConfirmButton
                    title={`Excluir ${g.name}?`}
                    description={`Os ${g.devices.length} dispositivo(s) dessa pessoa saem da lista e do mac.txt.`}
                    onConfirm={() => run(() => deleteMacGroup(g.key), "Pessoa excluída")}
                  >
                    Excluir pessoa
                  </ConfirmButton>
                </span>
              </div>
              <ul className="mt-2 divide-y text-sm">
                {g.devices.map((d) => (
                  <li key={d.id} className="flex items-center justify-between gap-2 py-1">
                    {deviceLine(d)}
                    <span className="flex items-center gap-2">
                      <span className={`text-xs ${statusColor[d.status]}`}>{statusText[d.status]}</span>
                      <ConfirmButton
                        title="Excluir este MAC?"
                        description={`${d.mac.toUpperCase()} sai da lista e do mac.txt.`}
                        onConfirm={() => run(() => deleteMacDevice(d.id), "MAC excluído")}
                      >
                        <Trash2Icon className="size-4" />
                      </ConfirmButton>
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
          {!groups.length ? <p className="text-sm text-muted-foreground">Nenhum dispositivo.</p> : <></>}
        </div>
      </Card>
    </div>
  );
};

export default MacManager;
