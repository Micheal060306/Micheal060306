// All business dates are computed in the organisation timezone.
export const TZ = "Asia/Kolkata";

function parts(d: Date) {
  const f = new Intl.DateTimeFormat("en-CA", {
    timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", hourCycle: "h23",
  }).formatToParts(d);
  const get = (t: string) => f.find((p) => p.type === t)!.value;
  return { y: get("year"), m: get("month"), d: get("day"), hh: get("hour"), mm: get("minute") };
}

/** YYYY-MM-DD for a moment, in org timezone */
export function dateKey(d: Date = new Date()) {
  const p = parts(d);
  return `${p.y}-${p.m}-${p.d}`;
}
/** Minutes since midnight in org timezone */
export function minutesOfDay(d: Date = new Date()) {
  const p = parts(d);
  return Number(p.hh) * 60 + Number(p.mm);
}
export function hmToMin(hm: string) {
  const [h, m] = hm.split(":").map(Number);
  return h * 60 + m;
}
export function minToHm(min: number) {
  const h = Math.floor(min / 60), m = min % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}
export function fmtTime(d: Date | null | undefined) {
  if (!d) return "—";
  return new Intl.DateTimeFormat("en-IN", { timeZone: TZ, hour: "numeric", minute: "2-digit", hour12: true }).format(d);
}
export function fmtHm(hm: string) {
  const [h, m] = hm.split(":").map(Number);
  const ap = h >= 12 ? "PM" : "AM";
  return `${((h + 11) % 12) + 1}:${String(m).padStart(2, "0")} ${ap}`;
}
export function fmtDate(key: string, opts: Intl.DateTimeFormatOptions = { day: "numeric", month: "short", year: "numeric" }) {
  return new Intl.DateTimeFormat("en-IN", { ...opts, timeZone: "UTC" }).format(new Date(key + "T00:00:00Z"));
}
export function fmtDuration(min: number) {
  if (!min) return "0h";
  const h = Math.floor(min / 60), m = min % 60;
  return m ? `${h}h ${m}m` : `${h}h`;
}
/** Iterate YYYY-MM-DD keys inclusive */
export function eachDay(from: string, to: string) {
  const out: string[] = [];
  const d = new Date(from + "T00:00:00Z"), end = new Date(to + "T00:00:00Z");
  while (d <= end) { out.push(d.toISOString().slice(0, 10)); d.setUTCDate(d.getUTCDate() + 1); }
  return out;
}
export function weekday(key: string) {
  return new Date(key + "T00:00:00Z").getUTCDay(); // 0 = Sunday
}
export function addDays(key: string, n: number) {
  const d = new Date(key + "T00:00:00Z"); d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
export function quarterOf(key: string) {
  return Math.floor((Number(key.slice(5, 7)) - 1) / 3) + 1;
}
/** A real calendar date as YYYY-MM-DD (rejects 2027-02-31, which Date.parse would quietly roll over). */
export function isDate(s: unknown): s is string {
  if (typeof s !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const d = new Date(s + "T00:00:00Z");
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}
/** 1 → "1st", 22 → "22nd", 25 → "25th" */
export function ordinal(n: number) {
  const t = n % 100;
  return `${n}${t >= 11 && t <= 13 ? "th" : ["th", "st", "nd", "rd"][n % 10] ?? "th"}`;
}
