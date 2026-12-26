import { cn } from "@/lib/utils";

// Preço no estilo de vitrine: reais grandes e centavos pequenos no alto
// ("R$ 5⁵⁰"). Sem centavos, mostra só os reais ("R$ 5").
const Price = ({ value, className }: { value: number; className?: string }) => {
  const negative = value < 0;
  const [reais, cents] = Math.abs(value).toFixed(2).split(".");
  const reaisText = Number(reais).toLocaleString("pt-BR");
  return (
    <span
      className={cn("inline-flex items-start font-normal leading-none", className)}
      aria-label={`${negative ? "menos " : ""}${reaisText} reais${cents != "00" ? ` e ${cents} centavos` : ""}`}
    >
      <span aria-hidden="true">
        {negative ? "-" : ""}R$ {reaisText}
      </span>
      {cents != "00" ? (
        <span aria-hidden="true" className="ml-0.5 text-[0.5em] leading-none">
          {cents}
        </span>
      ) : (
        <></>
      )}
    </span>
  );
};

export default Price;
