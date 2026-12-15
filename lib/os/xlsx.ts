import * as XLSX from "xlsx";
import { neutralizeCell } from "./csv";

/** Build a real .xlsx workbook (single sheet) from row objects. Server-only.
 *  String cells are formula-neutralized before writing so attacker-controlled
 *  names can never become live spreadsheet formulas. */
export function toXlsx(rows: Record<string, unknown>[], sheetName = "Sheet1"): Buffer {
  const safeRows = rows.map((row) => {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(row)) {
      out[k] = typeof v === "string" ? neutralizeCell(v) : v;
    }
    return out;
  });
  const ws = XLSX.utils.json_to_sheet(safeRows.length ? safeRows : [{}]);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, sheetName.slice(0, 31) || "Sheet1");
  const buf = XLSX.write(wb, { type: "buffer", bookType: "xlsx" }) as Buffer;
  return buf;
}

export function xlsxResponse(rows: Record<string, unknown>[], filename: string, sheetName?: string): Response {
  const buf = toXlsx(rows, sheetName);
  return new Response(new Uint8Array(buf), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${filename.replace(/\.csv$/i, ".xlsx")}"`,
    },
  });
}
