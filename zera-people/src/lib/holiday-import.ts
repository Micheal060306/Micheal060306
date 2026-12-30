import { isDate } from "./time";

/** Bulk add. Lines like "01 Jan 2027, New Year's Day, CH" or "2027-01-16 Thiruvalluvar Day RH" (tab, comma or | separated; the weekday is ignored). */
export function parseHolidayLines(text: string) {
  const MON: Record<string, string> = { jan: "01", feb: "02", mar: "03", apr: "04", may: "05", jun: "06", jul: "07", aug: "08", sep: "09", oct: "10", nov: "11", dec: "12" };
  const DAYS = /^(mon|tue|wed|thu|fri|sat|sun)[a-z]*$/i;
  const rows: { date: string; name: string; classification: "HOLIDAY" | "RESTRICTED" }[] = [], bad: string[] = [];
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || /^date\b/i.test(line)) continue;
    let m = line.match(/^(\d{4})-(\d{2})-(\d{2})[\s,|\t]+(.*)$/), date = "", rest = "";
    if (m) { date = `${m[1]}-${m[2]}-${m[3]}`; rest = m[4]; }
    else if ((m = line.match(/^(\d{1,2})[\s\-/.]+([A-Za-z]{3})[a-z]*[\s\-/.,]+(\d{4})[\s,|\t]+(.*)$/)) && MON[m[2].toLowerCase()]) { date = `${m[3]}-${MON[m[2].toLowerCase()]}-${m[1].padStart(2, "0")}`; rest = m[4]; }
    else if ((m = line.match(/^(\d{1,2})[/\-.](\d{1,2})[/\-.](\d{4})[\s,|\t]+(.*)$/))) { date = `${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`; rest = m[4]; }
    if (!isDate(date)) { bad.push(line); continue; }
    const parts = rest.split(/\t|\||,(?![^()]*\))/).map((x) => x.trim()).filter(Boolean);
    let words = parts.length > 1 ? parts : rest.split(/\s+/);
    if (words.length && DAYS.test(words[0])) words = words.slice(1);
    let cls: "HOLIDAY" | "RESTRICTED" = "HOLIDAY";
    const last = (words[words.length - 1] || "").toUpperCase();
    if (["RH", "RESTRICTED", "OPTIONAL"].includes(last)) { cls = "RESTRICTED"; words = words.slice(0, -1); }
    else if (["CH", "HOLIDAY", "COMPANY", "PH", "GH"].includes(last)) words = words.slice(0, -1);
    const name = words.join(parts.length > 1 ? ", " : " ").trim();
    if (!name) { bad.push(line); continue; }
    rows.push({ date, name: name.slice(0, 120), classification: cls });
  }
  return { rows, bad };
}

