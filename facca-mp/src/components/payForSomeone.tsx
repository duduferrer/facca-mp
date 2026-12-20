"use client";
import { useState } from "react";
import { Trash2Icon, UsersIcon } from "lucide-react";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import PaymentQrCode from "./ui/paymentQrCode";
import { toast } from "@/hooks/use-toast";
import { BRL } from "@/app/utils/convertAsCurrency";
import {
  addPayListItem,
  getMyPayList,
  getPayTargets,
  PayListItem,
  PayTargets,
  rememberPayTarget,
  removePayListItem,
} from "@/app/utils/db/payIntents";
import { generatePixFacca, generatePixMP } from "@/app/utils/pixGenerator";

const selectClass = "h-9 w-full rounded-md border border-input bg-background px-2 text-sm";

/**
 * "Pagar para alguém": a pessoa monta a lista de quem está pagando, com o
 * valor de cada um, e pode tirar itens enquanto o gerente não der baixa.
 * O Pix soma a lista (e a própria dívida, se quiser).
 */
const PayForSomeone = ({ kind, userId }: { kind: "MP" | "FACCA"; userId: string }) => {
  const [open, setOpen] = useState(false);
  const [data, setData] = useState<PayTargets | null>();
  const [list, setList] = useState<PayListItem[]>([]);
  const [targetId, setTargetId] = useState("");
  const [value, setValue] = useState("");
  const [includeOwn, setIncludeOwn] = useState(false);
  const [showPix, setShowPix] = useState(false);
  const [isLoading, setLoading] = useState(false);

  const target = data?.targets.find((t) => t.id == targetId);
  const showError = (description: string) =>
    toast({ variant: "destructive", title: "Erro", description });

  const choose = (id: string, targets = data) => {
    setTargetId(id);
    const debt = targets?.targets.find((t) => t.id == id)?.debt ?? 0;
    setValue(debt > 0 ? debt.toFixed(2) : "");
  };

  const loadList = async () => setList((await getMyPayList(kind)) ?? []);

  const handleOpen = async () => {
    const next = !open;
    setOpen(next);
    if (next && data === undefined) {
      const [loaded] = await Promise.all([getPayTargets(kind), loadList()]);
      setData(loaded);
      if (loaded?.lastTargetId) choose(loaded.lastTargetId, loaded);
    }
  };

  const handleAdd = async () => {
    if (isLoading) return;
    setLoading(true);
    const result = await addPayListItem(kind, targetId, Number(value.replace(",", ".")));
    if (result.ok) await loadList();
    setLoading(false);
    if (!result.ok) return showError(result.error);
    setShowPix(false);
  };

  const handleRemove = async (id: string) => {
    if (isLoading) return;
    setLoading(true);
    const result = await removePayListItem(id);
    await loadList();
    setLoading(false);
    if (!result.ok) return showError(result.error);
    setShowPix(false);
  };

  const listTotal = list.reduce((acc, i) => acc + Math.round(i.value * 100), 0) / 100;
  const ownValue = includeOwn ? (data?.myDebt ?? 0) : 0;
  const pixTotal = Math.round((listTotal + ownValue) * 100) / 100;

  const pix =
    !showPix || pixTotal <= 0
      ? null
      : kind == "MP"
        ? generatePixMP(String(-pixTotal), userId)
        : generatePixFacca(String(pixTotal));

  return (
    <>
      <Button className="w-full" variant={"outline"} size="sm" onClick={handleOpen}>
        <UsersIcon className="mr-2 size-4" /> Pagar para alguém
      </Button>
      {open ? (
        <div className="mt-2 space-y-2 border-t pt-2 text-sm">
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
                  // guarda na conta na hora, para já vir marcada da próxima vez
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
              <div className="flex gap-2">
                <Input
                  className="h-9"
                  inputMode="decimal"
                  placeholder="Valor para essa pessoa"
                  value={value}
                  onChange={(e) => setValue(e.target.value)}
                />
                <Button
                  size="sm"
                  className="h-9"
                  onClick={handleAdd}
                  disabled={!targetId || !value || isLoading}
                >
                  Pôr na lista
                </Button>
              </div>
              <div>
                <p className="font-medium">Estou pagando para</p>
                {list.length ? (
                  <ul className="divide-y">
                    {list.map((item) => (
                      <li key={item.id} className="flex items-center justify-between gap-2 py-1">
                        <span>
                          {item.targetName} · {BRL.format(item.value)}
                        </span>
                        <Button
                          variant="ghost"
                          size="icon"
                          aria-label={`Tirar ${item.targetName} da lista`}
                          disabled={isLoading}
                          onClick={() => handleRemove(item.id)}
                        >
                          <Trash2Icon className="size-4" />
                        </Button>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-xs text-secondary-foreground">Ninguém na lista.</p>
                )}
                <p className="mt-1 text-xs text-secondary-foreground">
                  Cada pessoa sai da lista quando o gerente lançar o seu pagamento. Até lá, você
                  pode tirar quem quiser.
                </p>
              </div>
              {data.myDebt > 0 ? (
                <label className="flex items-center gap-2 text-xs">
                  <input
                    type="checkbox"
                    checked={includeOwn}
                    onChange={(e) => {
                      setIncludeOwn(e.target.checked);
                      setShowPix(false);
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
                onClick={() => setShowPix(true)}
                disabled={pixTotal <= 0}
              >
                Gerar Pix de {BRL.format(pixTotal)}
              </Button>
              {showPix && pixTotal > 0 ? (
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
        </div>
      ) : (
        <></>
      )}
    </>
  );
};

export default PayForSomeone;
