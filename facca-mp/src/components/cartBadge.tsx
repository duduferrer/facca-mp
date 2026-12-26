// Bolinha com a quantidade (ex.: itens no carrinho). Some quando é zero.
const CountBadge = ({ count, className = "" }: { count: number; className?: string }) =>
  count > 0 ? (
    <span
      className={`absolute -right-2 -top-1.5 grid h-5 min-w-5 place-items-center rounded-full bg-highlight px-1 text-[11px] font-bold leading-none text-highlight-foreground ${className}`}
    >
      {count > 99 ? "99+" : count}
    </span>
  ) : (
    <></>
  );

export default CountBadge;
