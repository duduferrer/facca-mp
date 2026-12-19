"use client";
import { useState } from "react";
import { UsersIcon } from "lucide-react";
import { Button } from "./ui/button";
import { Card } from "./ui/card";
import { Input } from "./ui/input";
import PaymentQrCode from "./ui/paymentQrCode";
import { toast } from "@/hooks/use-toast";
import { BRL } from "@/app/utils/convertAsCurrency";
import {
  createPayIntent,
  getPayTargets,
  PayTargets,
  rememberPayTarget,
} from "@/app/utils/db/payIntents";
import { generatePixFacca, generatePixMP } from "@/app/utils/pixGenerator";

const selectClass =
  "h-9 w-full rounded-md border border-input bg-background px-2 text-sm";

/**
 * "Pagar para alguém": escolhe a pessoa (lembra a última), mostra quanto
 * ela deve e gera o Pix, somando a própria dívida se quiser.
 */
const PayForSomeone = ({ kind, userId }: { kind: "MP" | "FACCA"; userId: string }) => {
  const [open, setOpen] = useState(false);
  const [data, setData] = useState<PayTargets | null>();
  const [targetId, setTargetId] = useState("");
  const [value, setValue] = useState("");
  const [includeOwn, setIncludeOwn] = useState(false);
  const [pixTotal, setPixTotal] = useState<number>();
  const [isLoading, setLoading] = useState(false);

  const target = data?.targets.find((t) => t.id == targetId);

  const choose = (id: string, targets = data) => {
    setTargetId(id);
    setPixTotal(undefined);
    const debt = targets?.targets.find((t) => t.id == id)?.debt ?? 0;
    setValue(debt > 0 ? debt.toFixed(2) : "");
  };

  const handleOpen = async () => {
    const next = !open;
    setOpen(next);
    if (next && data === undefined) {
      const loaded = await getPayTargets(kind);
      setData(loaded);
      if (loaded?.lastTargetId) choose(loaded.lastTargetId, loaded);
    }
  };

  const handleGenerate = async () => {
    if (isLoading) return;
    setLoading(true);
    const result = await createPayIntent(
      kind,
      targetId,
      Number(value.replace(",", ".")),
      includeOwn,
    );
    setLoading(false);
    if (!result.ok) {
      toast({ variant: "destructive", title: "Erro", description: result.error });
      return;
    }
    setPixTotal(result.total);
  };

  const pix =
    pixTotal === undefined
      ? null
      : kind == "MP"
        ? generatePixMP(String(-pixTotal), userId)
        : generatePixFacca(String(pixTotal));

  return (
    <>
      <Button className="w-full mb-2" variant={"ghost"} size="sm" onClick={handleOpen}>
        <UsersIcon className="mr-2 size-4" /> Pagar para alguém
      </Button>
      {open ? (
        <Card className="mb-2 space-y-2 p-3 text-sm">
          {data === undefined ? (
            <p>Carregando…</p>
          ) : data === null || !data.targets.length ? (
            <p>Não há para quem pagar.</p>
          ) : (
            <>
              <select
                className={selectClass}
                value={targetId}
                onChange={(e) => {
                  choose(e.target.value);
                  // guarda na conta na hora, sem esperar o "Gerar Pix"
                  rememberPayTarget(kind, e.target.value).then((r) => {
                    if (!r.ok) console.error("Não salvou a pessoa: " + r.error);
                  });
                }}
              >
                <option value="">Para quem?</option>
                {data.targets.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                    {t.debt > 0 ? ` (deve ${BRL.format(t.debt)})` : ""}
                  </option>
                ))}
              </select>
              {target ? (
                <p className="text-xs text-secondary-foreground">
                  {target.debt > 0
                    ? `${target.name} está devendo ${BRL.format(target.debt)}.`
                    : `${target.name} não está devendo.`}
                </p>
              ) : (
                <></>
              )}
              <Input
                className="h-9"
                inputMode="decimal"
                placeholder="Valor para essa pessoa"
                value={value}
                onChange={(e) => {
                  setValue(e.target.value);
                  setPixTotal(undefined);
                }}
              />
              {data.myDebt > 0 ? (
                <label className="flex items-center gap-2 text-xs">
                  <input
                    type="checkbox"
                    checked={includeOwn}
                    onChange={(e) => {
                      setIncludeOwn(e.target.checked);
                      setPixTotal(undefined);
                    }}
                  />
                  Somar a minha dívida ({BRL.format(data.myDebt)})
                </label>
              ) : (
                <></>
              )}
              <Button
                size="sm"
                className="w-full"
                onClick={handleGenerate}
                disabled={!targetId || !value || isLoading}
              >
                Gerar Pix
              </Button>
              {pixTotal !== undefined ? (
                <PaymentQrCode
                  pix={pix}
                  title={`Pix: ${BRL.format(pixTotal)}`}
                  emptyMessage="Pix não configurado"
                />
              ) : (
                <></>
              )}
            </>
          )}
        </Card>
      ) : (
        <></>
      )}
    </>
  );
};

export default PayForSomeone;
