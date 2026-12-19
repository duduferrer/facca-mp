"use client";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { toast } from "@/hooks/use-toast";
import { BRL } from "@/app/utils/convertAsCurrency";
import {
  applyOpeningBalances,
  matchOpeningBalances,
  OpeningMatch,
} from "@/app/utils/db/facca/opening";
import { parsePastedBalances, SheetBalance } from "@/lib/faccaSheet";
import { readFaccaXlsx } from "@/lib/readFaccaXlsx";

const OpeningImporter = () => {
  const [year, setYear] = useState(new Date().getFullYear() + 1);
  const [pasted, setPasted] = useState("");
  const [matches, setMatches] = useState<OpeningMatch[]>();
  const [missing, setMissing] = useState<string[]>([]);
  const [create, setCreate] = useState<Record<string, boolean>>({});
  const [isLoading, setLoading] = useState(false);

  const showError = (description: string) =>
    toast({ variant: "destructive", title: "Erro", description });

  const preview = async (
    parsed: { ok: true; balances: SheetBalance[] } | { ok: false; error: string },
  ) => {
    if (!parsed.ok) return showError(parsed.error);
    const result = await matchOpeningBalances(parsed.balances);
    if (!result) return showError("Sem permissão.");
    setMatches(result.matches);
    setMissing(result.missing);
    setCreate(
      Object.fromEntries(
        result.matches.filter((m) => !m.memberId).map((m) => [m.name, true]),
      ),
    );
  };

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setLoading(true);
    try {
      await preview(await readFaccaXlsx(await file.arrayBuffer()));
    } catch {
      showError("Não consegui ler esse arquivo. Baixe a planilha como .xlsx.");
    }
    setLoading(false);
    e.target.value = "";
  };

  const handleApply = async () => {
    if (!matches || isLoading) return;
    setLoading(true);
    const result = await applyOpeningBalances(
      year,
      matches.map((m) => ({
        name: m.name,
        balance: m.balance,
        create: !m.memberId && !!create[m.name],
      })),
    );
    setLoading(false);
    if (!result.ok) return showError(result.error);
    toast({
      title: `Saldos de ${year} gravados`,
      description: `${result.updated} saldo(s), ${result.created} membro(s) novo(s).`,
    });
    setMatches(undefined);
    setPasted("");
  };

  return (
    <div className="space-y-4 pb-8">
      <Card className="space-y-3 p-4 text-sm">
        <p>
          No fim do ano, baixe a planilha da FACCA como .xlsx (Arquivo &gt;
          Fazer download &gt; Microsoft Excel) e envie aqui. O saldo final de
          cada pessoa, da coluna SALDO da aba MENSALIDADES, vira o saldo
          inicial do ano escolhido, e as mensalidades passam a contar a partir
          desse ano. Enviar de novo substitui os saldos.
        </p>
        <label className="block">
          Saldo inicial de
          <Input
            type="number"
            value={year}
            onChange={(e) => setYear(Number(e.target.value))}
          />
        </label>
        <label className="block">
          Planilha (.xlsx)
          <Input type="file" accept=".xlsx" onChange={handleFile} disabled={isLoading} />
        </label>
        <details>
          <summary className="cursor-pointer">Ou cole nome e saldo</summary>
          <textarea
            className="mt-2 min-h-24 w-full rounded-md border border-input bg-background p-2"
            placeholder={"Copie as colunas de nome e saldo da planilha"}
            value={pasted}
            onChange={(e) => setPasted(e.target.value)}
          />
          <Button
            variant="outline"
            disabled={isLoading}
            onClick={() => preview(parsePastedBalances(pasted))}
          >
            Conferir
          </Button>
        </details>
      </Card>

      {matches ? (
        <Card className="space-y-3 p-4">
          <h2 className="font-semibold">
            Conferir antes de gravar ({matches.length} pessoas)
          </h2>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b text-left">
                  <th className="py-1">Nome na planilha</th>
                  <th className="py-1 text-right">Saldo</th>
                  <th className="py-1 pl-3">No site</th>
                </tr>
              </thead>
              <tbody>
                {matches.map((m) => (
                  <tr key={m.name} className="border-b last:border-0">
                    <td className="py-1">{m.name}</td>
                    <td
                      className={`py-1 text-right ${m.balance < 0 ? "text-red-600" : ""}`}
                    >
                      {BRL.format(m.balance)}
                    </td>
                    <td className="py-1 pl-3">
                      {m.memberId ? (
                        <>
                          {m.memberName}
                          {m.current ? (
                            <span className="text-xs text-muted-foreground">
                              {" "}
                              (troca o saldo de {m.current.year}:{" "}
                              {BRL.format(m.current.value)})
                            </span>
                          ) : (
                            <></>
                          )}
                        </>
                      ) : (
                        <label className="flex items-center gap-2">
                          <input
                            type="checkbox"
                            checked={!!create[m.name]}
                            onChange={(e) =>
                              setCreate({ ...create, [m.name]: e.target.checked })
                            }
                          />
                          Cadastrar como membro
                        </label>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {missing.length ? (
            <p className="text-sm text-secondary-foreground">
              Membros do site que não estão na planilha (ficam sem saldo
              inicial): {missing.join(", ")}
            </p>
          ) : (
            <></>
          )}
          <Button onClick={handleApply} disabled={isLoading} className="w-full">
            Gravar saldos de {year}
          </Button>
        </Card>
      ) : (
        <></>
      )}
    </div>
  );
};

export default OpeningImporter;
