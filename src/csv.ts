import type { Report } from "./types";

const cell = (v: string | number) => {
  let s = String(v);
  // Stops a spreadsheet from running text in the PDF as a formula.
  if (/^[=+@\t\r-]/.test(s)) s = `'${s}`;
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

export function toCsv(report: Report, file: string): string {
  const head = ["file", "product", "lot", "test", "result", "unit", "limit", "status", "check_this", "page", "source_line"];
  const rows = report.rows.map((r) => [file, report.product?.value ?? "", report.lot?.value ?? "", r.test, r.result, r.unit, r.limit, r.status, r.flags.join("; "), r.page, r.source]);
  return [head, ...rows].map((r) => r.map(cell).join(",")).join("\r\n") + "\r\n";
}
