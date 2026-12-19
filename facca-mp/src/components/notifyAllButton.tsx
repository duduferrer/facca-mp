"use client";
import { useState } from "react";
import { BellRingIcon } from "lucide-react";
import { Button } from "./ui/button";
import { Card } from "./ui/card";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "./ui/alert-dialog";
import { toast } from "@/hooks/use-toast";
import { notifyBalances } from "@/app/utils/db/notifications";

// "Avisar todos": manda a cada um o próprio saldo e o Pix (FACCA ou MP).
const NotifyAllButton = ({ kind }: { kind: "MP" | "FACCA" }) => {
  const [onlyDebtors, setOnlyDebtors] = useState(true);
  const [isLoading, setLoading] = useState(false);
  const area = kind == "FACCA" ? "FACCA" : "Marketplace";

  const handleSend = async () => {
    if (isLoading) return;
    setLoading(true);
    const result = await notifyBalances(kind, onlyDebtors);
    setLoading(false);
    if (!result.ok) {
      toast({ variant: "destructive", title: "Erro", description: result.error });
      return;
    }
    toast({
      title: `Aviso enviado a ${result.people} pessoa(s)`,
      description: [
        `${result.emails} email(s) e ${result.pushes} notificação(ões).`,
        ...result.warnings,
      ].join(" "),
    });
  };

  return (
    <Card className="flex flex-wrap items-center justify-between gap-3 p-4">
      <div>
        <p className="flex items-center gap-2 font-semibold">
          <BellRingIcon className="size-5" /> Avisar todos ({area})
        </p>
        <label className="mt-1 flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={onlyDebtors}
            onChange={(e) => setOnlyDebtors(e.target.checked)}
          />
          Só quem está devendo
        </label>
      </div>
      <AlertDialog>
        <AlertDialogTrigger asChild>
          <Button disabled={isLoading}>{isLoading ? "Enviando…" : "Avisar"}</Button>
        </AlertDialogTrigger>
        <AlertDialogContent>
          <AlertDialogTitle>Avisar {onlyDebtors ? "quem deve" : "todos"}?</AlertDialogTitle>
          <AlertDialogDescription>
            Cada pessoa recebe o próprio saldo {kind == "FACCA" ? "da FACCA" : "do Marketplace"}{" "}
            e o Pix para pagar, por email e notificação, menos quem desligou os avisos.
          </AlertDialogDescription>
          <div className="flex justify-end gap-2">
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={handleSend}>Avisar</AlertDialogAction>
          </div>
        </AlertDialogContent>
      </AlertDialog>
    </Card>
  );
};

export default NotifyAllButton;
