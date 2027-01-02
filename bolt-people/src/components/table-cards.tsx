"use client";
import { useEffect } from "react";

/**
 * On phones, wide tables become one card per row (see `.tcards` in globals.css) so every column, including the
 * action buttons, is visible without sideways scrolling. This labels each cell with its column heading and marks
 * the table; desktop layout is unchanged. Tables without a header row, or marked `table-grid` (calendar-style
 * grids), keep their normal layout. Without JavaScript the table simply scrolls sideways as before.
 */
export function TableCards() {
  useEffect(() => {
    let frame = 0;
    const label = () => {
      frame = 0;
      document.querySelectorAll<HTMLTableElement>("table.table:not(.table-grid)").forEach((t) => {
        const heads = t.tHead?.rows[0];
        if (!heads) return;
        const names: string[] = [];
        for (const th of Array.from(heads.cells)) for (let i = 0; i < th.colSpan; i++) names.push(th.textContent?.trim() ?? "");
        for (const body of Array.from(t.tBodies)) for (const tr of Array.from(body.rows)) {
          let i = 0;
          for (const td of Array.from(tr.cells)) {
            const want = td.colSpan > 1 ? "" : names[i] ?? "";
            if (td.getAttribute("data-label") !== want) td.setAttribute("data-label", want);
            i += td.colSpan;
          }
        }
        t.classList.add("tcards");
      });
    };
    const soon = () => { if (!frame) frame = requestAnimationFrame(label); };
    label();
    // Pages change tables without a reload (navigation, filters, paging): relabel after each change.
    const obs = new MutationObserver(soon);
    obs.observe(document.body, { childList: true, subtree: true, characterData: true });
    return () => { obs.disconnect(); if (frame) cancelAnimationFrame(frame); };
  }, []);
  return null;
}
