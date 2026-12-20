"use client";
import { BRL } from "@/app/utils/convertAsCurrency";

export interface IntentOption {
  id: string;
  targetName: string;
  value: number;
}

/**
 * Itens pendentes de "pagar para alguém" de quem pagou, para o gerente
 * marcar quais recebem baixa junto com este pagamento.
 */
const PayIntentChoices = ({
  options,
  isChecked,
  onToggle,
}: {
  options: IntentOption[];
  isChecked: (id: string) => boolean;
  onToggle: (id: string, on: boolean) => void;
}) => {
  if (!options.length) return <></>;
  return (
    <div className="mt-1 space-y-0.5 text-xs">
      <p className="text-muted-foreground">Pagando para outras pessoas:</p>
      {options.map((o) => (
        <label key={o.id} className="flex items-center gap-1">
          <input
            type="checkbox"
            checked={isChecked(o.id)}
            onChange={(e) => onToggle(o.id, e.target.checked)}
          />
          {BRL.format(o.value)} vai para {o.targetName}
        </label>
      ))}
    </div>
  );
};

export default PayIntentChoices;
