import type { ReactNode } from "react";

export function cx(...c: (string | false | null | undefined)[]) {
  return c.filter(Boolean).join(" ");
}

export function PageHeader({ title, subtitle, actions }: { title: string; subtitle?: string; actions?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="text-2xl font-bold text-ink">{title}</h1>
        {subtitle && <p className="mt-1 text-sm text-muted">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}

export function Card({ title, action, children, className, pad = true }: {
  title?: ReactNode; action?: ReactNode; children: ReactNode; className?: string; pad?: boolean;
}) {
  return (
    <section className={cx("card", className)}>
      {title && (
        <header className="flex items-center justify-between gap-3 border-b border-line px-5 py-4">
          <h2 className="text-[15px] font-semibold">{title}</h2>
          {action}
        </header>
      )}
      <div className={pad ? "p-5" : ""}>{children}</div>
    </section>
  );
}

const tones = {
  brand: "bg-brand-50 text-brand-600 ring-brand-200",
  sun: "bg-sun-100 text-amber-800 ring-sun-300",
  green: "bg-emerald-50 text-emerald-700 ring-emerald-200",
  red: "bg-red-50 text-red-700 ring-red-200",
  gray: "bg-gray-50 text-gray-700 ring-gray-200",
  blue: "bg-sky-50 text-sky-700 ring-sky-200",
};
export type Tone = keyof typeof tones;
export function Badge({ tone = "gray", children }: { tone?: Tone; children: ReactNode }) {
  return <span className={cx("inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ring-1 ring-inset", tones[tone])}>{children}</span>;
}

export const statusTone: Record<string, Tone> = {
  PRESENT: "green", LATE: "sun", HALF_DAY: "blue", ABSENT: "red", LEAVE: "brand", HOLIDAY: "gray", WEEKOFF: "gray",
  PENDING: "sun", APPROVED: "green", REJECTED: "red", CANCELLED: "gray",
  PLANNED: "gray", DONE: "green", PARTIAL: "sun", NOT_DONE: "red", DROPPED: "gray", WITHDRAWN: "gray", COMPLETED: "green", OPEN: "blue", IN_PROGRESS: "sun",
  NOT_STARTED: "gray", ACTIVE: "green", ON_HOLD: "sun", HIGH: "red", MEDIUM: "sun", LOW: "gray", UPCOMING: "gray",
};
export const statusLabel: Record<string, string> = {
  PRESENT: "Present", LATE: "Late", HALF_DAY: "Half day", ABSENT: "Absent", LEAVE: "On leave", HOLIDAY: "Holiday", WEEKOFF: "Weekly off",
  PENDING: "Pending", APPROVED: "Approved", REJECTED: "Rejected", CANCELLED: "Cancelled",
  PLANNED: "Planned", DONE: "Done", PARTIAL: "In progress", NOT_DONE: "Not done", DROPPED: "Dropped", WITHDRAWN: "Withdrawn", COMPLETED: "Completed", OPEN: "Open",
  IN_PROGRESS: "In progress", NOT_STARTED: "Not started", ACTIVE: "Active", ON_HOLD: "On hold", HIGH: "High", MEDIUM: "Medium", LOW: "Low", UPCOMING: "—",
};
export function Status({ s }: { s: string }) {
  return <Badge tone={statusTone[s] ?? "gray"}>{statusLabel[s] ?? s}</Badge>;
}

// Darker shades so white initials stay readable (WCAG AA 4.5:1).
const avatarColors = ["#B35600", "#A16207", "#0369A1", "#047857", "#BE185D", "#4F46E5", "#C2410C"];

/** Black or white text, whichever reads better on a background colour such as a leave type's colour. */
export function onColor(hex?: string | null) {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex ?? "");
  if (!m) return "#ffffff";
  const n = parseInt(m[1], 16);
  const lin = (c: number) => { c /= 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
  const L = 0.2126 * lin(n >> 16) + 0.7152 * lin((n >> 8) & 255) + 0.0722 * lin(n & 255);
  return 1.05 / (L + 0.05) >= (L + 0.05) / 0.05 ? "#ffffff" : "#0a0a0a";
}
export function Avatar({ name, size = 36, photo }: { name: string; size?: number; photo?: string | null }) {
  if (photo)
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={`/api/files/${photo}`} alt="" width={size} height={size} className="shrink-0 rounded-full object-cover" style={{ width: size, height: size }} />;
  const initials = name.split(/\s+/).map((p) => p[0]).slice(0, 2).join("").toUpperCase();
  const color = avatarColors[[...name].reduce((a, c) => a + c.charCodeAt(0), 0) % avatarColors.length];
  return (
    <span className="inline-flex shrink-0 items-center justify-center rounded-full font-semibold text-white" style={{ width: size, height: size, background: color, fontSize: size * 0.38 }} aria-hidden>
      {initials}
    </span>
  );
}

export function Stat({ label, value, hint, accent = "brand", icon }: {
  label: string; value: ReactNode; hint?: ReactNode; accent?: "brand" | "sun" | "green" | "red" | "blue"; icon?: ReactNode;
}) {
  const bg = { brand: "bg-brand-50 text-brand-500", sun: "bg-sun-100 text-sun-600", green: "bg-emerald-50 text-emerald-700", red: "bg-red-50 text-red-600", blue: "bg-sky-50 text-sky-600" }[accent];
  return (
    <div className="card flex items-start gap-4 p-4 sm:p-5">
      {icon && <span className={cx("hidden h-11 w-11 shrink-0 items-center justify-center rounded-xl sm:flex", bg)}>{icon}</span>}
      <div className="min-w-0">
        <div className="text-[11px] font-semibold uppercase tracking-wide text-muted sm:text-xs">{label}</div>
        <div className="mt-1 font-display text-xl font-bold sm:text-2xl">{value}</div>
        {hint && <div className="mt-0.5 text-xs text-muted">{hint}</div>}
      </div>
    </div>
  );
}

export function Empty({ title, hint, icon }: { title: string; hint?: string; icon?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center px-6 py-10 text-center">
      {icon && <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-brand-50 text-brand-500">{icon}</div>}
      <div className="font-semibold">{title}</div>
      {hint && <div className="mt-1 max-w-sm text-sm text-muted">{hint}</div>}
    </div>
  );
}

export function Segmented({ items, active }: { items: { label: string; href: string }[]; active: string }) {
  return (
    <div className="inline-flex rounded-xl border border-line bg-surface p-1">
      {items.map((i) => (
        <a key={i.href} href={i.href} className={cx("rounded-lg px-3 py-1.5 text-xs font-semibold", active === i.label ? "bg-brand-500 text-onbrand" : "text-muted hover:text-ink")}>{i.label}</a>
      ))}
    </div>
  );
}
