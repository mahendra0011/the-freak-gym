/** Minimal CSV writer (RFC-4180 quoting + spreadsheet formula neutralization). */

/**
 * Neutralize spreadsheet formula injection: cells whose trimmed value starts
 * with =, +, -, @, |, % or control whitespace are prefixed with a single
 * quote so spreadsheet apps treat them as text, never as formulas.
 */
export function neutralizeCell(v: string): string {
  if (/^\s*[=+\-@|%]/.test(v) || /^[\t\r]/.test(v)) {
    return `'${v}`;
  }
  return v;
}

export function toCsv(rows: (string | number | null | undefined)[][]): string {
  return rows
    .map((row, rowIdx) =>
      row
        .map((cell) => {
          const raw = cell == null ? "" : String(cell);
          // Header row (index 0) is developer-controlled; data rows are neutralized.
          const v = rowIdx === 0 ? raw : neutralizeCell(raw);
          return /[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v;
        })
        .join(",")
    )
    .join("\n");
}

export function csvResponse(csv: string, filename: string): Response {
  return new Response(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename}"`,
    },
  });
}
