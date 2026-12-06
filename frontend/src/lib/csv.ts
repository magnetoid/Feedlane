/*
  CSV files for download. Values are quoted where needed, and text that a spreadsheet would
  run as a formula (starting with =, +, -, @ or a tab) is prefixed with a quote, since product
  titles and descriptions come from the shop.
*/

export type Cell = string | number | undefined | null;

function cell(value: Cell): string {
  if (value === undefined || value === null) return "";
  let text = typeof value === "number" ? String(value) : value;
  if (typeof value === "string" && /^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

export function toCsv(rows: Cell[][]): string {
  return rows.map((r) => r.map(cell).join(",")).join("\r\n");
}

/** Save rows as a CSV file. The byte-order mark lets spreadsheets read it as UTF-8. */
export function downloadCsv(filename: string, rows: Cell[][]) {
  const blob = new Blob(["﻿", toCsv(rows)], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 0);
}

/** A file name from words: "Irving Books on Google US" becomes "irving-books-on-google-us". */
export function fileSlug(...parts: string[]): string {
  return parts
    .join(" ")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}
