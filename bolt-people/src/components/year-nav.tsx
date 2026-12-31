import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";

/** Previous / next year and a box to jump to any year. Keeps other query values (e.g. location). */
export function YearNav({ year, extra = {} }: { year: number; extra?: Record<string, string> }) {
  const q = (y: number) => "?" + new URLSearchParams({ ...extra, year: String(y) }).toString();
  return (
    <div className="flex items-center gap-1">
      <Link href={q(year - 1)} className="btn-ghost btn-sm" aria-label={`Previous year (${year - 1})`}><ChevronLeft size={15} /></Link>
      <form className="flex">
        {Object.entries(extra).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
        <input type="number" name="year" min={1900} max={2200} defaultValue={year} aria-label="Year" className="input w-24 py-2 text-center font-semibold" />
      </form>
      <Link href={q(year + 1)} className="btn-ghost btn-sm" aria-label={`Next year (${year + 1})`}><ChevronRight size={15} /></Link>
    </div>
  );
}
