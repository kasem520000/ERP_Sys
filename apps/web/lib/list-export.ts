"use client";

/**
 * PHASE-062 (W-213 — T-05, CR-32; FD-04 the export from the list
 * itself): THE LIST EXPORT — the current page's visible columns in the
 * chooser's own order, as a CSV download. THE SCOPE LAW (the L1-21
 * binding's own letter): the server-side saved-mappings/export-
 * templates half closes in PHASE-040 — this is the list's own export
 * of the rows IN HAND (the page the user sees), never a fabricated
 * full-data claim.
 *
 * THE CSV LAWS: RFC-4180 quoting (a cell containing the separator, a
 * quote, or a newline is quoted; quotes doubled) · the UTF-8 BOM (the
 * Excel Arabic-first floor) · CRLF rows (the RFC's own shape).
 */

/** A cell value is stringified — null/undefined render empty. */
function csvCell(value: unknown): string {
  const text = value === null || value === undefined ? "" : String(value);
  if (/[",\r\n]/.test(text)) {
    return `"${text.replaceAll('"', '""')}"`;
  }
  return text;
}

/** The CSV body of the visible rows over the visible headers. */
export function listToCsv(headers: readonly string[], rows: ReadonlyArray<readonly unknown[]>): string {
  const lines = [headers.map(csvCell).join(",")];
  for (const row of rows) {
    lines.push(row.map(csvCell).join(","));
  }
  return `\uFEFF${lines.join("\r\n")}\r\n`;
}

/** The download act: a Blob + the object-URL anchor click. */
export function downloadCsv(filename: string, headers: readonly string[], rows: ReadonlyArray<readonly unknown[]>): void {
  const blob = new Blob([listToCsv(headers, rows)], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.rel = "noopener";
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}
