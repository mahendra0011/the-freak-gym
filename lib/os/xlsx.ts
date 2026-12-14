import * as XLSX from "xlsx";

/** Build a real .xlsx workbook (single sheet) from row objects. Server-only. */
export function toXlsx(rows: Record<string, unknown>[], sheetName = "Sheet1"): Buffer {
  const ws = XLSX.utils.json_to_sheet(rows.length ? rows : [{}]);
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
