"use client";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { toast } from "@/hooks/use-toast";
import { BRL } from "@/app/utils/convertAsCurrency";
import { getMyBalances, transferBalance } from "@/app/utils/db/transferBalance";

const TransferForm = () => {
  const [balances, setBalances] = useState<{ mp: number; facca: number | null } | null>();
  const [from, setFrom] = useState<"MP" | "FACCA">("MP");
  const [value, setValue] = useState("");
  const [isLoading, setLoading] = useState(false);

  const load = () => getMyBalances().then(setBalances);
  useEffect(() => {
    load();
  }, []);

  if (balances === undefined) return <p className="text-sm">Carregando…</p>;
  if (balances === null) {
    return <Card className="p-4 text-sm">Entre com a sua conta para transferir saldo.</Card>;
  }
  if (balances.facca === null) {
    return (
      <Card className="p-4 text-sm">
        Sua conta ainda não está ligada a um membro da FACCA. Fale com um gerente.
      </Card>
    );
  }

  const available = Math.max(0, from == "MP" ? balances.mp : balances.facca);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isLoading) return;
    setLoading(true);
    const result = await transferBalance(from, Number(value.replace(",", ".")));
    setLoading(false);
    if (!result.ok) {
      toast({ variant: "destructive", title: "Erro", description: result.error });
      return;
    }
    toast({ title: "Saldo transferido" });
    setValue("");
    load();
  };

  return (
    <Card className="space-y-4 p-4">
      <div className="grid grid-cols-2 gap-2 text-center">
        <div>
          <p className="text-sm text-secondary-foreground">Saldo MP</p>
          <p className={`text-xl font-bold ${balances.mp < 0 ? "text-red-600" : ""}`}>
            {BRL.format(balances.mp)}
          </p>
        </div>
        <div>
          <p className="text-sm text-secondary-foreground">Saldo FACCA</p>
          <p className={`text-xl font-bold ${balances.facca < 0 ? "text-red-600" : ""}`}>
            {BRL.format(balances.facca)}
          </p>
        </div>
      </div>
      <form onSubmit={handleSubmit} className="space-y-3">
        <div className="flex flex-col gap-1 text-sm">
          <label className="flex items-center gap-2">
            <input type="radio" checked={from == "MP"} onChange={() => setFrom("MP")} />
            Do MP para a FACCA
          </label>
          <label className="flex items-center gap-2">
            <input type="radio" checked={from == "FACCA"} onChange={() => setFrom("FACCA")} />
            Da FACCA para o MP
          </label>
        </div>
        <Input
          inputMode="decimal"
          placeholder={`Valor (até ${BRL.format(available)})`}
          value={value}
          onChange={(e) => setValue(e.target.value)}
          required
        />
        <p className="text-xs text-secondary-foreground">
          Só dá para transferir o que está sobrando no saldo de onde sai.
        </p>
        <Button type="submit" disabled={isLoading || available <= 0} className="w-full">
          Transferir
        </Button>
      </form>
    </Card>
  );
};

export default TransferForm;
