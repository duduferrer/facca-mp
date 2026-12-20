"use client";
import { useEffect, useState } from "react";
import { Trash2Icon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { toast } from "@/hooks/use-toast";
import { BRL } from "@/app/utils/convertAsCurrency";
import {
  createFaccaPayment,
  deleteFaccaPayment,
  getFaccaPayments,
  importFaccaPayments,
  ManagedPayment,
  previewFaccaStatement,
  StatementPreview,
} from "@/app/utils/db/facca/payments";
import { getFaccaMembers, ManagedMember } from "@/app/utils/db/facca/members";
import { parseNubankCsv } from "@/lib/nubankStatement";
import { getOpenPayIntents, OpenIntent } from "@/app/utils/db/payIntents";
import { optionsFor, pickIntents } from "@/lib/matchIntents";
import PayIntentChoices from "@/components/payIntentChoices";

const selectClass = "h-9 w-full rounded-md border border-input bg-background px-2 text-sm";
const br = (day: string) => day.split("-").reverse().join("/");

const PaymentsImporter = () => {
  const [members, setMembers] = useState<ManagedMember[]>([]);
  const [rows, setRows] = useState<StatementPreview[]>();
  const [chosen, setChosen] = useState<Record<string, string>>({});
  const [checked, setChecked] = useState<Record<string, boolean>>({});
  const [payments, setPayments] = useState<ManagedPayment[]>();
  const [isLoading, setLoading] = useState(false);
  const [intents, setIntents] = useState<OpenIntent[]>([]);
  // escolha do gerente por linha (id do item -> marcado), por cima da sugestão
  const [intentPick, setIntentPick] = useState<Record<string, Record<string, boolean>>>({});
  const [manual, setManual] = useState({ memberId: "", date: "", value: "", description: "" });

  const loadPayments = () => getFaccaPayments(50).then(setPayments);
  useEffect(() => {
    getFaccaMembers().then((list) => setMembers(list ?? []));
    loadPayments();
    getOpenPayIntents("FACCA").then((list) => setIntents(list ?? []));
  }, []);

  const showError = (description: string) =>
    toast({ variant: "destructive", title: "Erro", description });

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    const parsed = parseNubankCsv(await file.text());
    if (!parsed.ok) return showError(parsed.error);
    setLoading(true);
    const preview = await previewFaccaStatement(parsed.entries);
    setLoading(false);
    if (!preview) return showError("Sem permissão.");
    if (!preview.length) return showError("O extrato não tem entradas.");
    setRows(preview);
    setChosen(Object.fromEntries(preview.map((r) => [r.externalId, r.suggestedMemberId ?? ""])));
    setChecked(
      Object.fromEntries(preview.map((r) => [r.externalId, !r.imported && !!r.suggestedMemberId])),
    );
  };

  const intentList = intents.map((i) => ({
    ...i,
    payerId: i.payerMemberId ?? "",
    amount: i.total,
  }));
  const suggested = pickIntents(
    (rows ?? [])
      .filter((r) => !r.imported)
      .map((r) => ({ key: r.externalId, payerId: chosen[r.externalId], value: r.value })),
    intentList,
  );
  const intentOptions = (key: string, payerId: string | undefined) =>
    optionsFor(key, payerId, intentList, suggested);
  const isPicked = (key: string, id: string) =>
    intentPick[key]?.[id] ?? !!suggested[key]?.some((i) => i.id == id);
  const togglePick = (key: string, id: string, on: boolean) =>
    setIntentPick({ ...intentPick, [key]: { ...intentPick[key], [id]: on } });
  // lançamento à mão: itens pendentes do membro escolhido
  const manualOptions = intentOptions("manual", manual.memberId || undefined);
  const manualSuggested = pickIntents(
    [
      {
        key: "manual",
        payerId: manual.memberId,
        value: Number(manual.value.replace(",", ".")) || 0,
      },
    ],
    manualOptions,
  );
  const isManualPicked = (id: string) =>
    intentPick.manual?.[id] ?? !!manualSuggested.manual?.some((i) => i.id == id);

  const selected =
    rows?.filter((r) => !r.imported && checked[r.externalId] && chosen[r.externalId]) ?? [];

  const handleImport = async () => {
    if (!selected.length || isLoading) return;
    setLoading(true);
    const result = await importFaccaPayments(
      selected.map((r) => ({
        ...r,
        memberId: chosen[r.externalId],
        intentIds: intentOptions(r.externalId, chosen[r.externalId])
          .filter((i) => isPicked(r.externalId, i.id))
          .map((i) => i.id),
      })),
    );
    setLoading(false);
    if (!result.ok) return showError(result.error);
    toast({
      title: `${result.created} pagamento(s) lançado(s)`,
      description: result.skipped ? `${result.skipped} já estavam lançados.` : undefined,
    });
    setRows(undefined);
    setIntentPick({});
    loadPayments();
    getOpenPayIntents("FACCA").then((list) => setIntents(list ?? []));
  };

  const handleManual = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isLoading) return;
    setLoading(true);
    const result = await createFaccaPayment(
      manual.memberId,
      manual.date,
      Number(manual.value.replace(",", ".")),
      manual.description,
      manualOptions.filter((i) => isManualPicked(i.id)).map((i) => i.id),
    );
    setLoading(false);
    if (!result.ok) return showError(result.error);
    toast({ title: "Pagamento lançado" });
    setManual({ memberId: "", date: "", value: "", description: "" });
    setIntentPick({ ...intentPick, manual: {} });
    loadPayments();
    getOpenPayIntents("FACCA").then((list) => setIntents(list ?? []));
  };

  const handleDelete = async (id: string) => {
    const result = await deleteFaccaPayment(id);
    if (!result.ok) return showError(result.error);
    loadPayments();
  };

  const memberSelect = (value: string, onChange: (v: string) => void, disabled = false) => (
    <select
      className={selectClass}
      value={value}
      disabled={disabled}
      onChange={(e) => onChange(e.target.value)}
    >
      <option value="">Escolha o membro</option>
      {members.map((m) => (
        <option key={m.id} value={m.id}>
          {m.name}
        </option>
      ))}
    </select>
  );

  return (
    <div className="space-y-4 pb-8">
      <Card className="space-y-2 p-4 text-sm">
        <p>
          Envie o extrato da conta do Nubank em CSV (Data, Valor, Identificador, Descrição). Só as
          entradas aparecem. O site lembra quem é quem: depois que você escolher o membro de um nome
          uma vez, das próximas vezes ele já vem escolhido. O que já foi lançado não é lançado de
          novo.
        </p>
        <Input type="file" accept=".csv,text/csv" onChange={handleFile} disabled={isLoading} />
      </Card>

      {rows ? (
        <Card className="space-y-3 p-4">
          <h2 className="font-semibold">Entradas do extrato ({rows.length})</h2>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b text-left">
                  <th className="py-1"></th>
                  <th className="py-1">Data</th>
                  <th className="py-1">Quem pagou</th>
                  <th className="py-1 text-right">Valor</th>
                  <th className="py-1 pl-3">Membro</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr
                    key={row.externalId}
                    className={`border-b last:border-0 ${row.imported ? "text-muted-foreground" : ""}`}
                  >
                    <td className="py-1">
                      <input
                        type="checkbox"
                        aria-label="Lançar"
                        disabled={!!row.imported}
                        checked={!row.imported && !!checked[row.externalId]}
                        onChange={(e) =>
                          setChecked({ ...checked, [row.externalId]: e.target.checked })
                        }
                      />
                    </td>
                    <td className="py-1">{br(row.date)}</td>
                    <td className="py-1">{row.payerName ?? row.description}</td>
                    <td className="py-1 text-right">{BRL.format(row.value)}</td>
                    <td className="min-w-40 py-1 pl-3">
                      {row.imported
                        ? `Lançado para ${row.imported}`
                        : memberSelect(chosen[row.externalId] ?? "", (v) => {
                            setChosen({ ...chosen, [row.externalId]: v });
                            setChecked({ ...checked, [row.externalId]: !!v });
                          })}
                      {!row.imported ? (
                        <PayIntentChoices
                          options={intentOptions(row.externalId, chosen[row.externalId])}
                          isChecked={(id) => isPicked(row.externalId, id)}
                          onToggle={(id, on) => togglePick(row.externalId, id, on)}
                        />
                      ) : (
                        <></>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Button
            onClick={handleImport}
            disabled={!selected.length || isLoading}
            className="w-full"
          >
            Lançar {selected.length} pagamento(s)
          </Button>
        </Card>
      ) : (
        <></>
      )}

      <Card className="p-4">
        <form onSubmit={handleManual} className="space-y-2">
          <h2 className="font-semibold">Lançar pagamento à mão</h2>
          {memberSelect(manual.memberId, (v) => setManual({ ...manual, memberId: v }))}
          <div className="grid grid-cols-2 gap-2">
            <Input
              type="date"
              value={manual.date}
              onChange={(e) => setManual({ ...manual, date: e.target.value })}
              required
            />
            <Input
              inputMode="decimal"
              placeholder="Valor"
              value={manual.value}
              onChange={(e) => setManual({ ...manual, value: e.target.value })}
              required
            />
          </div>
          <Input
            placeholder="Observação (opcional), ex.: dinheiro"
            value={manual.description}
            maxLength={300}
            onChange={(e) => setManual({ ...manual, description: e.target.value })}
          />
          <PayIntentChoices
            options={manualOptions}
            isChecked={isManualPicked}
            onToggle={(id, on) => togglePick("manual", id, on)}
          />
          <Button type="submit" disabled={isLoading}>
            Lançar
          </Button>
        </form>
      </Card>

      <Card className="p-4">
        <h2 className="mb-2 font-semibold">Últimos pagamentos</h2>
        {payments === undefined ? (
          <p className="text-sm">Carregando…</p>
        ) : payments.length ? (
          <ul className="divide-y text-sm">
            {payments.map((p) => (
              <li key={p.id} className="flex items-center justify-between gap-2 py-2">
                <span>
                  {br(p.date)} · <strong>{p.memberName}</strong> · {BRL.format(p.value)}
                  {p.payerName || p.description ? (
                    <span className="text-muted-foreground"> · {p.payerName ?? p.description}</span>
                  ) : (
                    <></>
                  )}
                </span>
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label="Apagar pagamento"
                  onClick={() => handleDelete(p.id)}
                >
                  <Trash2Icon className="size-4" />
                </Button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-secondary-foreground">Nenhum pagamento lançado.</p>
        )}
      </Card>
    </div>
  );
};

export default PaymentsImporter;
