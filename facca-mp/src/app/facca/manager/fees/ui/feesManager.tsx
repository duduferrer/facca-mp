"use client";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { toast } from "@/hooks/use-toast";
import { getMonthlyFees, setMonthlyFees } from "@/app/utils/db/facca/fees";
import { MONTHS } from "@/lib/faccaFees";

const FeesManager = () => {
  const [year, setYear] = useState(new Date().getFullYear());
  const [values, setValues] = useState<string[]>();
  const [all, setAll] = useState("");
  const [isLoading, setLoading] = useState(false);

  useEffect(() => {
    setValues(undefined);
    getMonthlyFees(year).then((fees) => setValues(fees?.map(String)));
  }, [year]);

  const handleSave = async () => {
    if (!values || isLoading) return;
    setLoading(true);
    const result = await setMonthlyFees(
      year,
      values.map((v) => Number(v.replace(",", "."))),
    );
    setLoading(false);
    if (!result.ok) {
      toast({ variant: "destructive", title: "Erro", description: result.error });
      return;
    }
    toast({ title: `Valores de ${year} salvos` });
  };

  return (
    <Card className="space-y-3 p-4">
      <label className="text-sm">
        Ano
        <Input
          type="number"
          value={year}
          onChange={(e) => setYear(Number(e.target.value))}
        />
      </label>
      <div className="flex items-end gap-2">
        <label className="flex-1 text-sm">
          Mesmo valor para todos os meses
          <Input
            inputMode="decimal"
            value={all}
            onChange={(e) => setAll(e.target.value)}
            placeholder="50"
          />
        </label>
        <Button
          variant="outline"
          onClick={() => all && setValues(Array(12).fill(all))}
        >
          Aplicar
        </Button>
      </div>
      {values ? (
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {MONTHS.map((month, i) => (
            <label key={month} className="text-sm">
              {month}
              <Input
                inputMode="decimal"
                value={values[i]}
                onChange={(e) =>
                  setValues(values.map((v, j) => (j == i ? e.target.value : v)))
                }
              />
            </label>
          ))}
        </div>
      ) : (
        <p className="text-sm">Carregando…</p>
      )}
      <Button onClick={handleSave} disabled={!values || isLoading} className="w-full">
        Salvar
      </Button>
    </Card>
  );
};

export default FeesManager;
