"use client";
import { useRouter } from "next/navigation";

// Troca o ano da página da FACCA (pagamentos, extras e mensalidades).
const YearSelect = ({
  year,
  years,
  path = "/facca",
}: {
  year: number;
  years: number[];
  path?: string;
}) => {
  const router = useRouter();
  return (
    <select
      className="h-8 rounded-md border border-input bg-background px-2 text-sm"
      value={year}
      aria-label="Ano"
      onChange={(e) => router.push(`${path}?ano=${e.target.value}`)}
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
