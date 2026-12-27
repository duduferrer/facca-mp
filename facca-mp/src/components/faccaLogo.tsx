// Logo da FACCA: xícara de café com uma faca no pires.
// As cores vêm das variáveis do tema, então o mesmo desenho serve no claro e no
// escuro (xícara café no claro, creme no escuro; vapor e lâmina sempre laranja).
export function FaccaSymbol({ className }: { className?: string }) {
  return (
    <svg viewBox="5 9 55 50" className={className} aria-hidden="true">
      <path
        className="facca-steam"
        d="M21 20q-3.5-4 0-8M29 20q-3.5-4 0-8M37 20q-3.5-4 0-8"
        fill="none"
        stroke="hsl(var(--highlight))"
        strokeWidth="3"
        strokeLinecap="round"
      />
      <path
        d="M13 25H43V37Q43 48 32 48H24Q13 48 13 37Z"
        fill="hsl(var(--logo))"
      />
      <path
        d="M43 29H46A6 6 0 0 1 46 41H42"
        fill="none"
        stroke="hsl(var(--logo))"
        strokeWidth="4.5"
        strokeLinecap="round"
      />
      <path
        fillRule="evenodd"
        d="M10 51H21A3 3 0 0 1 21 57H10A3 3 0 0 1 10 51ZM12 52.7A1.3 1.3 0 1 0 12 55.3A1.3 1.3 0 1 0 12 52.7Z"
        fill="hsl(var(--logo))"
      />
      <path
        d="M25.5 51H52Q58 51 56 53.5Q52 57 25.5 57Z"
        fill="hsl(var(--highlight))"
      />
    </svg>
  );
}

export function FaccaLogo({ className }: { className?: string }) {
  return (
    <span className={`flex items-center gap-1.5 ${className ?? ""}`}>
      <FaccaSymbol className="h-8 w-auto" />
      <span
        className="font-display text-3xl font-semibold leading-none tracking-tight"
        style={{ color: "hsl(var(--logo))" }}
        aria-hidden="true"
      >
        facca
      </span>
      <span className="sr-only">FACCA</span>
    </span>
  );
}
