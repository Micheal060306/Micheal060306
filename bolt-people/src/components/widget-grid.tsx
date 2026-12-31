"use client";
import { useEffect, useState, type ReactNode } from "react";
import { ArrowDown, ArrowUp, Eye, EyeOff, RefreshCw, Settings2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { cx } from "./ui";

/** Dashboard widgets the user can reorder and hide; layout is remembered in this browser. */
export function WidgetGrid({ widgets }: { widgets: { key: string; title: string; node: ReactNode; wide?: boolean }[] }) {
  const router = useRouter();
  const [order, setOrder] = useState(widgets.map((w) => w.key));
  const [hidden, setHidden] = useState<string[]>([]);
  const [edit, setEdit] = useState(false);
  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem("zp.dashboard") || "null");
      if (saved?.order) setOrder([...saved.order.filter((k: string) => widgets.some((w) => w.key === k)), ...widgets.map((w) => w.key).filter((k) => !saved.order.includes(k))]);
      if (saved?.hidden) setHidden(saved.hidden);
    } catch {}
  }, [widgets]);
  const persist = (o: string[], h: string[]) => { setOrder(o); setHidden(h); localStorage.setItem("zp.dashboard", JSON.stringify({ order: o, hidden: h })); };
  const move = (k: string, d: number) => { const i = order.indexOf(k), j = i + d; if (j < 0 || j >= order.length) return; const o = [...order]; [o[i], o[j]] = [o[j], o[i]]; persist(o, hidden); };
  const byKey = new Map(widgets.map((w) => [w.key, w]));
  return (
    <div>
      <div className="mb-4 flex justify-end gap-2">
        <button onClick={() => router.refresh()} className="btn-ghost btn-sm"><RefreshCw size={14} /> Refresh</button>
        <button onClick={() => setEdit(!edit)} className={cx("btn-sm", edit ? "btn-primary" : "btn-ghost")}><Settings2 size={14} /> {edit ? "Done" : "Customize"}</button>
      </div>
      <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3 [&>*]:min-w-0">
        {order.map((k) => {
          const w = byKey.get(k);
          if (!w || (hidden.includes(k) && !edit)) return null;
          return (
            <section key={k} className={cx("card flex flex-col", w.wide && "md:col-span-2", hidden.includes(k) && "opacity-40")}>
              <header className="flex items-center justify-between border-b border-line px-5 py-3.5">
                <h2 className="text-[15px] font-semibold">{w.title}</h2>
                {edit && (
                  <div className="flex gap-1">
                    <button onClick={() => move(k, -1)} className="rounded p-1 hover:bg-canvas" aria-label="Move up"><ArrowUp size={14} /></button>
                    <button onClick={() => move(k, 1)} className="rounded p-1 hover:bg-canvas" aria-label="Move down"><ArrowDown size={14} /></button>
                    <button onClick={() => persist(order, hidden.includes(k) ? hidden.filter((x) => x !== k) : [...hidden, k])} className="rounded p-1 hover:bg-canvas" aria-label="Toggle visibility">{hidden.includes(k) ? <Eye size={14} /> : <EyeOff size={14} />}</button>
                  </div>
                )}
              </header>
              <div className="flex-1">{w.node}</div>
            </section>
          );
        })}
      </div>
    </div>
  );
}
