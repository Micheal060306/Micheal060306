/** One CSV cell, safe to open in Excel / Sheets: numbers (including negative ones such as -5 or -2.5) stay numbers;
 *  text that a spreadsheet would run as a formula (=, +, -, @, tab, CR, also after leading spaces) gets a leading '. */
export function csvCell(v: unknown) {
  let s = String(v ?? "");
  const numeric = typeof v === "number" || /^-?\d+(\.\d+)?$/.test(s);
  if (!numeric && /^[\s]*[=+\-@\t\r]/.test(s)) s = "'" + s;
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}
