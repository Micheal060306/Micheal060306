"use client";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { ArrowDown, ArrowUp, ChevronLeft, ChevronRight, Columns3, Download, Search } from "lucide-react";
import { cx } from "./ui";
import { logExport } from "@/app/actions/ops";
import { csvCell } from "@/lib/csv";

export type Col = { key: string; label: string; hidden?: boolean; align?: "right" | "center"; nosort?: boolean };
/** cells: what to show; values: plain text/number used for search, sort and CSV export. */
export type DTRow = { id: string; cells: Record<string, ReactNode>; values: Record<string, string | number> };

/**
 * Reusable list screen from the spec: search, sortable columns, column picker (remembered per table),
 * pagination 10/20/50, and CSV export of the current filtered view.
 */
export function DataTable({ id, columns, rows, toolbar, empty = "No records yet.", exportName, logged = false }: {
  id: string; columns: Col[]; rows: DTRow[]; toolbar?: ReactNode; empty?: string; exportName?: string; /** record exports in Data Administration (admin pages only) */ logged?: boolean;
}) {
  const [q, setQ] = useState("");
  const [sort, setSort] = useState<{ key: string; dir: 1 | -1 } | null>(null);
  const [size, setSize] = useState(20);
  const [page, setPage] = useState(0);
  const [hidden, setHidden] = useState<string[]>(() => columns.filter((c) => c.hidden).map((c) => c.key));
  const [picker, setPicker] = useState(false);
  const [pickerAt, setPickerAt] = useState<{ top: number; right: number } | null>(null);
  // The picker is fixed to the screen, so close it when the page scrolls or resizes rather than let it drift.
  useEffect(() => {
    if (!picker) return;
    const shut = () => setPicker(false);
    window.addEventListener("scroll", shut, { passive: true }); window.addEventListener("resize", shut);
    return () => { window.removeEventListener("scroll", shut); window.removeEventListener("resize", shut); };
  }, [picker]);

  useEffect(() => {
    try { const v = localStorage.getItem(`dt:${id}`); if (v) setHidden(JSON.parse(v)); } catch { /* ignore */ }
  }, [id]);
  const toggleCol = (k: string) => {
    const next = hidden.includes(k) ? hidden.filter((x) => x !== k) : [...hidden, k];
    setHidden(next);
    try { localStorage.setItem(`dt:${id}`, JSON.stringify(next)); } catch { /* ignore */ }
  };

  const shown = columns.filter((c) => !hidden.includes(c.key));
  const filtered = useMemo(() => {
    const t = q.trim().toLowerCase();
    let r = t ? rows.filter((x) => Object.values(x.values).some((v) => String(v).toLowerCase().includes(t))) : rows;
    if (sort) r = [...r].sort((a, b) => {
      const x = a.values[sort.key] ?? "", y = b.values[sort.key] ?? "";
      return (typeof x === "number" && typeof y === "number" ? x - y : String(x).localeCompare(String(y), undefined, { numeric: true })) * sort.dir;
    });
    return r;
  }, [rows, q, sort]);
  const pages = Math.max(1, Math.ceil(filtered.length / size));
  const cur = Math.min(page, pages - 1);
  const slice = filtered.slice(cur * size, cur * size + size);

  function exportCsv() {
    const cols = shown.filter((c) => c.key !== "actions");
    // Formula-safe cells (ZP-31): typed text like =HYPERLINK(...) can't run when the file is opened in a spreadsheet.
    const csv = [cols.map((c) => csvCell(c.label)).join(","), ...filtered.map((r) => cols.map((c) => csvCell(r.values[c.key])).join(","))].join("\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob(["\ufeff" + csv], { type: "text/csv" }));
    a.download = `${exportName || id}-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
    if (logged) logExport(exportName || id, filtered.length).catch(() => {});
  }

  return (
    <div className="card overflow-hidden">
      <div className="flex flex-wrap items-center gap-2 border-b border-line p-3">
        <label className="relative min-w-[200px] flex-1">
          <span className="sr-only">Search this list</span>
          <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
          <input value={q} onChange={(e) => { setQ(e.target.value); setPage(0); }} placeholder="Search" className="input !pl-9" />
        </label>
        {toolbar}
        <div className="relative">
          <button type="button" onClick={(e) => {
            // Fixed to the screen under the button: the card around the table hides overflow and would cut the list off.
            const r = e.currentTarget.getBoundingClientRect();
            setPickerAt({ top: r.bottom + 8, right: Math.max(8, window.innerWidth - r.right) });
            setPicker(!picker);
          }} className="btn-ghost btn-sm" aria-expanded={picker}><Columns3 size={14} /> Columns</button>
          {picker && pickerAt && (
            <div style={{ top: pickerAt.top, right: pickerAt.right, maxHeight: `calc(100dvh - ${pickerAt.top + 8}px)` }} className="fixed z-50 w-56 overflow-y-auto rounded-2xl border border-line bg-surface p-2 shadow-pop">
              {columns.map((c) => (
                <label key={c.key} className="flex cursor-pointer items-center gap-2 rounded-lg px-2 py-1.5 text-sm hover:bg-canvas">
                  <input type="checkbox" checked={!hidden.includes(c.key)} onChange={() => toggleCol(c.key)} className="accent-brand-500" />{c.label}
                </label>
              ))}
            </div>
          )}
        </div>
        <button type="button" onClick={exportCsv} className="btn-ghost btn-sm"><Download size={14} /> Export</button>
      </div>
      <div className="relative overflow-x-auto">
        <table className="table">
          <thead><tr>{shown.map((c) => (
            <th key={c.key} className={cx(c.align === "right" && "text-right", c.align === "center" && "text-center")}>
              {c.nosort || c.key === "actions" ? (c.label || <span className="sr-only">Actions</span>) : (
                <button type="button" className="inline-flex items-center gap-1 uppercase" onClick={() => setSort(sort?.key === c.key ? { key: c.key, dir: sort.dir === 1 ? -1 : 1 } : { key: c.key, dir: 1 })}>
                  {c.label}{sort?.key === c.key && (sort.dir === 1 ? <ArrowUp size={11} /> : <ArrowDown size={11} />)}
                </button>
              )}
            </th>
          ))}</tr></thead>
          <tbody>
            {slice.map((r) => <tr key={r.id}>{shown.map((c) => <td key={c.key} className={cx(c.align === "right" && "text-right", c.align === "center" && "text-center")}>{r.cells[c.key] ?? r.values[c.key] ?? ""}</td>)}</tr>)}
            {!slice.length && <tr><td colSpan={shown.length} className="py-10 text-center text-sm text-muted">{empty}</td></tr>}
          </tbody>
        </table>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line px-4 py-2.5 text-xs text-muted">
        <span>{filtered.length ? `${cur * size + 1}–${Math.min(filtered.length, cur * size + size)} of ${filtered.length}` : "0 records"}</span>
        <div className="flex items-center gap-2">
          <label className="flex items-center gap-1">Rows
            <select value={size} onChange={(e) => { setSize(Number(e.target.value)); setPage(0); }} className="rounded-lg border border-line bg-surface px-1.5 py-1">
              {[10, 20, 50].map((n) => <option key={n}>{n}</option>)}
            </select>
          </label>
          <button type="button" disabled={cur === 0} onClick={() => setPage(cur - 1)} className="rounded-lg p-1.5 hover:bg-canvas disabled:opacity-40" aria-label="Previous page"><ChevronLeft size={15} /></button>
          <span>{cur + 1}/{pages}</span>
          <button type="button" disabled={cur >= pages - 1} onClick={() => setPage(cur + 1)} className="rounded-lg p-1.5 hover:bg-canvas disabled:opacity-40" aria-label="Next page"><ChevronRight size={15} /></button>
        </div>
      </div>
    </div>
  );
}
