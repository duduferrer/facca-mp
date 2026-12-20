"use client";
import { useRouter } from "next/navigation";

// Troca o ano da página da FACCA (pagamentos, extras e mensalidades).
const YearSelect = ({ year, years }: { year: number; years: number[] }) => {
  const router = useRouter();
  return (
    <select
      className="h-8 rounded-md border border-input bg-background px-2 text-sm"
      value={year}
      aria-label="Ano"
      onChange={(e) => router.push(`/facca?ano=${e.target.value}`)}
    >
      {years.map((y) => (
        <option key={y} value={y}>
          {y}
        </option>
      ))}
    </select>
  );
};

export default YearSelect;
