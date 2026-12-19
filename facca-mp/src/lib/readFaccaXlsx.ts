import { parseBalanceRows } from "./faccaSheet";

/** Lê os saldos da aba MENSALIDADES de um arquivo .xlsx da FACCA. */
export const readFaccaXlsx = async (data: ArrayBuffer) => {
  const ExcelJS = (await import("exceljs")).default;
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(data);
  const sheet = workbook.worksheets.find(
    (ws) => ws.name.trim().toUpperCase() == "MENSALIDADES",
  );
  if (!sheet) return { ok: false as const, error: "Não achei a aba MENSALIDADES." };
  const rows: unknown[][] = [];
  sheet.eachRow({ includeEmpty: true }, (row, rowNumber) => {
    const values = row.values as unknown[]; // no exceljs o índice 0 fica vazio
    rows[rowNumber - 1] = values.slice(1);
  });
  return parseBalanceRows(Array.from(rows, (row) => row ?? []));
};
