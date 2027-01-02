"use client";
import { ThemeSwitch } from "./theme";
import Link from "next/link";
import { BoltLogo } from "./bolt-logo";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition, type ReactNode } from "react";
import {
  Home, CalendarDays, Fingerprint, Timer, FolderOpen, FileText, ListChecks, DoorOpen, BarChart3, ShieldCheck, Bell, Search, Plus, LogOut,
  Menu, X, MoreHorizontal, UserRound, CheckCheck, Rocket, ClipboardList, Users, Clock3, Inbox, Database, Settings, ChevronLeft, LayoutGrid, ArrowLeftRight, KeyRound,
} from "lucide-react";
import { InstallMenuItem } from "./install-app";
import { TableCards } from "./table-cards";
import { logout } from "@/app/actions/auth";
import { markNotificationsRead } from "@/app/actions/workspace";
import { MODULES, QUICK_ACTIONS, locate, type Module } from "@/lib/nav";
import { Avatar, cx } from "./ui";

const ICONS: Record<string, ReactNode> = {
  home: <Home size={20} />, leave: <CalendarDays size={20} />, attendance: <Fingerprint size={20} />, time: <Timer size={20} />,
  files: <FolderOpen size={20} />, letters: <FileText size={20} />, tasks: <ListChecks size={20} />, offboarding: <DoorOpen size={20} />,
  reports: <BarChart3 size={20} />, admin: <ShieldCheck size={20} />, onboarding: <Rocket size={20} />, general: <ClipboardList size={20} />,
  users: <Users size={20} />, shift: <Clock3 size={20} />, approvals: <Inbox size={20} />, data: <Database size={20} />, settings: <Settings size={20} />,
};
export { ICONS as MODULE_ICONS };

type Note = { id: string; title: string; body: string; link: string; read: boolean; at: string };

function useClickAway<T extends HTMLElement>(onAway: () => void) {
  const ref = useRef<T>(null);
  useEffect(() => {
    const h = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) onAway(); };
    document.addEventListener("mousedown", h);
    return () => document.removeEventListener("mousedown", h);
  }, [onAway]);
  return ref;
}

export function Shell({ user, notes, unread, pendingApprovals, hasOnboarding, children }: {
  user: { name: string; role: string; designation: string; empCode: string; photo: string | null };
  notes: Note[]; unread: number; pendingApprovals: number; hasOnboarding: boolean; children: ReactNode;
}) {
  const path = usePathname();
  const router = useRouter();
  const [drawer, setDrawer] = useState(false);
  const [menu, setMenu] = useState<null | "quick" | "bell" | "me" | "more">(null);
  // Where the rail's "More" menu opens: fixed to the screen beside the rail, so the rail's scroll area can't clip it.
  const [moreAt, setMoreAt] = useState<{ top: number; left: number } | null>(null);
  useEffect(() => {
    if (menu !== "more") return;
    const shut = () => setMenu(null);
    window.addEventListener("resize", shut);
    return () => window.removeEventListener("resize", shut);
  }, [menu]);
  const [quickQ, setQuickQ] = useState("");
  const [q, setQ] = useState("");
  const [, start] = useTransition();
  const close = () => setMenu(null);
  const quickRef = useClickAway<HTMLDivElement>(() => menu === "quick" && close());
  const bellRef = useClickAway<HTMLDivElement>(() => menu === "bell" && close());
  const meRef = useClickAway<HTMLDivElement>(() => menu === "me" && close());
  const moreRef = useClickAway<HTMLDivElement>(() => menu === "more" && close());

  const admin = user.role === "ADMIN" || user.role === "SUPER_ADMIN";
  const here = locate(path);
  // Two panels: the admin panel (Operations services + Settings) and the employee panel (everything else).
  const inAdmin = admin && !!(here?.m.ops || here?.m.settings || here?.m.key === "operations");
  // "Onboarding" only appears for people HR is onboarding.
  const visible = MODULES.filter((m) => (!m.adminOnly || admin) && !m.ops && !m.settings && (m.key !== "onboarding" || hasOnboarding));
  const main = inAdmin ? MODULES.filter((m) => m.key === "operations" || m.ops) : visible.filter((m) => !m.more && m.key !== "reports" && m.key !== "operations");
  const more = inAdmin ? [] : visible.filter((m) => m.more);
  const bottom = inAdmin ? MODULES.filter((m) => m.settings) : visible.filter((m) => m.key === "reports");
  const active = here?.m.key;
  const SHORT: Record<string, string> = { operations: "Services", "ops-employees": "Employees", "ops-data": "Data", "ops-leave": "Time Off", "ops-letters": "Letters" };

  const railItem = (m: Module, onClick?: () => void) => (
    <Link
      key={m.key}
      href={m.tabs[0].subs[0].href}
      onClick={() => { setDrawer(false); onClick?.(); }}
      className={cx("group relative flex flex-col items-center gap-1 rounded-xl px-1 py-2.5 text-[10.5px] font-medium transition",
        active === m.key ? "bg-white/12 text-white" : "text-white/55 hover:bg-white/6 hover:text-white")}
    >
      {active === m.key && <span className="absolute left-0 top-2.5 bottom-2.5 w-[3px] rounded-r bg-sun-400" />}
      <span className={active === m.key ? "text-sun-400" : ""}>{m.key === "operations" && inAdmin ? <LayoutGrid size={20} /> : ICONS[m.icon]}</span>
      <span className="text-center leading-tight">{(inAdmin && SHORT[m.key]) || m.label}</span>
      {m.key === "home" && pendingApprovals > 0 && <span className="absolute right-2 top-1.5 h-2 w-2 rounded-full bg-sun-400" />}
    </Link>
  );

  const rail = (
    <div className="flex h-full flex-col items-stretch px-2 py-3">
      <Link href={inAdmin ? "/operations" : "/home"} className="mb-3 flex flex-col items-center gap-1 py-1" aria-label={inAdmin ? "Bolt People admin panel" : "Bolt People home"}>
        <BoltLogo className="w-16 text-white" />
        {inAdmin && <span className="rounded bg-sun-400 px-1.5 text-[9px] font-extrabold uppercase tracking-wider text-ink">Admin</span>}
      </Link>
      <nav className="flex flex-1 flex-col gap-1 overflow-y-auto" aria-label="Modules">
        {main.map((m) => railItem(m))}
        {!inAdmin && <div ref={moreRef} className="relative">
          <button aria-expanded={menu === "more"} aria-haspopup="menu" onClick={(e) => {
            const b = e.currentTarget.getBoundingClientRect();
            const rail = e.currentTarget.closest("aside")?.getBoundingClientRect();
            const h = more.length * 44 + 12; // approximate menu height
            setMoreAt({ left: (rail?.right ?? b.right) + 8, top: Math.max(8, Math.min(b.top, window.innerHeight - h - 8)) });
            setMenu(menu === "more" ? null : "more");
          }}
            className={cx("flex w-full flex-col items-center gap-1 rounded-xl px-1 py-2.5 text-[10.5px] font-medium transition",
              more.some((m) => m.key === active) ? "bg-white/12 text-white" : "text-white/55 hover:bg-white/6 hover:text-white")}>
            <MoreHorizontal size={20} /> More
          </button>
          {menu === "more" && moreAt && (
            <div role="menu" style={{ top: moreAt.top, left: moreAt.left, maxHeight: "calc(100dvh - 16px)", maxWidth: `calc(100vw - ${moreAt.left + 8}px)` }}
              className="fixed z-50 w-56 overflow-y-auto rounded-2xl border border-line bg-surface p-1.5 text-ink shadow-pop">
              {more.map((m) => (
                <Link key={m.key} role="menuitem" href={m.tabs[0].subs[0].href} onClick={() => { close(); setDrawer(false); }}
                  className={cx("flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium hover:bg-brand-50", active === m.key && "bg-brand-50 text-brand-700")}>
                  <span className="text-brand-500">{ICONS[m.icon]}</span><span className="truncate">{m.label}</span>
                </Link>
              ))}
            </div>
          )}
        </div>}
      </nav>
      <div className="mt-2 flex flex-col gap-1 border-t border-white/10 pt-2">
        {bottom.map((m) => railItem(m))}
        {admin && (
          <Link href={inAdmin ? "/home" : "/operations"} onClick={() => setDrawer(false)}
            className="flex flex-col items-center gap-1 rounded-xl px-1 py-2.5 text-[10.5px] font-medium text-sun-400 transition hover:bg-white/6">
            <ArrowLeftRight size={20} /><span className="text-center leading-tight">{inAdmin ? "Employee panel" : "Admin panel"}</span>
          </Link>
        )}
      </div>
    </div>
  );

  const tabs = here?.m.tabs ?? [];
  const quick = QUICK_ACTIONS.filter((a) => a.label.toLowerCase().includes(quickQ.toLowerCase()));

  return (
    <div className="min-h-screen lg:pl-[84px]">
      <a href="#main" className="sr-only z-[90] rounded-xl bg-brand-500 px-4 py-2 font-semibold text-onbrand focus:not-sr-only focus:fixed focus:left-3 focus:top-3">Skip to content</a>
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-[84px] bg-night lg:block">
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(140%_50%_at_0%_0%,rgba(255,127,0,0.35),transparent_60%)]" />
        <div className="relative h-full">{rail}</div>
      </aside>
      {drawer && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div className="absolute inset-0 bg-ink/50" onClick={() => setDrawer(false)} />
          <aside className="absolute inset-y-0 left-0 w-[96px] bg-night shadow-pop">{rail}</aside>
          <button onClick={() => setDrawer(false)} className="absolute left-[104px] top-4 rounded-full bg-surface p-2 shadow-pop" aria-label="Close menu"><X size={18} /></button>
        </div>
      )}

      <header className="sticky top-0 z-20 border-b border-line bg-surface/90 backdrop-blur">
        <div className="flex h-14 items-center gap-2 px-3 sm:px-5">
          <button onClick={() => setDrawer(true)} className="rounded-lg p-2 hover:bg-brand-50 lg:hidden" aria-label="Open menu"><Menu size={20} /></button>
          {here?.m.ops && <Link href="/operations" className="flex items-center gap-1 rounded-lg px-2 py-1.5 text-sm font-semibold text-brand-600 hover:bg-brand-50"><ChevronLeft size={16} /><span className="hidden sm:inline">Services</span></Link>}
          {inAdmin && <span className="hidden rounded-lg bg-ink px-2 py-1 text-[11px] font-bold uppercase tracking-wide text-sun-400 md:inline">Admin panel</span>}
          <span className="mr-2 hidden truncate font-display text-[15px] font-bold sm:block">{here?.m.label ?? "Bolt People"}</span>
          <nav className="flex min-w-0 flex-1 gap-1 overflow-x-auto" aria-label="Module tabs">
            {tabs.length > 1 && tabs.map((t) => (
              <Link key={t.label} href={t.subs[0].href}
                className={cx("whitespace-nowrap rounded-lg px-3 py-1.5 text-sm font-semibold transition", here?.t === t ? "bg-brand-50 text-brand-600" : "text-muted hover:text-ink")}>
                {t.label}
              </Link>
            ))}
          </nav>

          <div ref={quickRef} className="relative">
            <button onClick={() => setMenu(menu === "quick" ? null : "quick")} className="btn-primary btn-sm h-9 px-3"><Plus size={16} /><span className="hidden sm:inline">Quick Actions</span></button>
            {menu === "quick" && (
              <div className="fixed inset-x-2 top-16 z-50 rounded-2xl border border-line bg-surface p-2 shadow-pop sm:absolute sm:inset-x-auto sm:right-0 sm:top-11 sm:w-64">
                <input autoFocus value={quickQ} onChange={(e) => setQuickQ(e.target.value)} placeholder="Search actions" className="input mb-1 py-2 text-sm" />
                {quick.map((a) => <Link key={a.href} href={a.href} onClick={close} className="block rounded-lg px-3 py-2 text-sm hover:bg-brand-50">{a.label}</Link>)}
              </div>
            )}
          </div>

          <form onSubmit={(e) => { e.preventDefault(); if (q.trim()) router.push(`/search?q=${encodeURIComponent(q.trim())}`); }} className="hidden md:block">
            <label className="flex h-9 items-center gap-2 rounded-xl border border-line bg-canvas px-3 text-sm focus-within:border-brand-300">
              <Search size={15} className="text-muted" />
              <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search employees, pages…" className="w-44 bg-transparent outline-none" aria-label="Search" />
            </label>
          </form>
          <Link href="/search" className="rounded-xl p-2 hover:bg-brand-50 md:hidden" aria-label="Search"><Search size={18} /></Link>

          {admin && <Link href="/settings/users" className={cx("rounded-xl p-2 hover:bg-brand-50", here?.m.settings && "bg-brand-50 text-brand-600")} aria-label="Settings" title="Settings"><Settings size={19} /></Link>}

          <div ref={bellRef} className="relative">
            <button onClick={() => setMenu(menu === "bell" ? null : "bell")} className="relative rounded-xl p-2 hover:bg-brand-50" aria-label={`Notifications, ${unread} unread`}>
              <Bell size={19} />
              {unread > 0 && <span className="absolute right-0.5 top-0.5 min-w-[18px] rounded-full bg-red-500 px-1 text-center text-[10px] font-bold leading-[18px] text-white">{unread > 99 ? "99+" : unread}</span>}
            </button>
            {menu === "bell" && (
              <div className="fixed inset-x-2 top-16 z-50 overflow-hidden rounded-2xl border border-line bg-surface shadow-pop sm:absolute sm:inset-x-auto sm:right-0 sm:top-11 sm:w-[340px]">
                <div className="flex items-center justify-between border-b border-line px-4 py-3">
                  <span className="font-semibold">Notifications</span>
                  {unread > 0 && <button onClick={() => start(() => markNotificationsRead())} className="flex items-center gap-1 text-xs font-semibold text-brand-500"><CheckCheck size={14} /> Mark all read</button>}
                </div>
                <ul className="max-h-96 divide-y divide-line overflow-y-auto">
                  {notes.length === 0 && <li className="px-4 py-8 text-center text-sm text-muted">You&apos;re all caught up.</li>}
                  {notes.map((n) => (
                    <li key={n.id}>
                      <Link href={n.link || "#"} onClick={close} className={cx("block px-4 py-3 hover:bg-canvas", !n.read && "bg-brand-50/50")}>
                        <div className="flex items-start gap-2">
                          {!n.read && <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-brand-500" />}
                          <div className="min-w-0">
                            <div className="text-sm font-medium">{n.title}</div>
                            {n.body && <div className="truncate text-xs text-muted">{n.body}</div>}
                            <div className="mt-0.5 text-[11px] text-muted">{n.at}</div>
                          </div>
                        </div>
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>

          <div ref={meRef} className="relative">
            <button onClick={() => setMenu(menu === "me" ? null : "me")} className="rounded-full ring-2 ring-transparent hover:ring-brand-200" aria-haspopup="menu" aria-expanded={menu === "me"}>
              <span className="sr-only">Account menu</span>
              <Avatar name={user.name} photo={user.photo} size={34} />
            </button>
            {menu === "me" && (
              <div className="fixed inset-x-2 top-16 z-50 rounded-2xl border border-line bg-surface p-2 shadow-pop sm:absolute sm:inset-x-auto sm:right-0 sm:top-11 sm:w-60">
                <div className="px-3 py-2">
                  <div className="font-semibold">{user.name}</div>
                  <div className="text-xs text-muted">{user.empCode} · {user.designation}</div>
                </div>
                <Link href="/profile" onClick={close} className="flex items-center gap-2 rounded-lg px-3 py-2 text-sm hover:bg-brand-50"><UserRound size={15} /> My profile</Link>
                <Link href="/profile/password" onClick={close} className="flex items-center gap-2 rounded-lg px-3 py-2 text-sm hover:bg-brand-50"><KeyRound size={15} /> Change password</Link>
                {admin && <Link href={inAdmin ? "/home" : "/operations"} onClick={close} className="flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-semibold text-brand-600 hover:bg-brand-50"><ArrowLeftRight size={15} /> {inAdmin ? "Switch to employee panel" : "Switch to admin panel"}</Link>}
                {admin && <Link href="/settings/users" onClick={close} className="flex items-center gap-2 rounded-lg px-3 py-2 text-sm hover:bg-brand-50"><Settings size={15} /> Settings</Link>}
                <ThemeSwitch />
                <InstallMenuItem onDone={close} />
                <form action={logout}><button className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm text-red-600 hover:bg-red-50"><LogOut size={15} /> Sign out</button></form>
              </div>
            )}
          </div>
        </div>
        {here && here.t.subs.length > 1 && (
          <nav className="flex gap-1 overflow-x-auto border-t border-line px-3 sm:px-5" aria-label="Section">
            {here.t.subs.filter((s) => (!s.adminOnly || admin)).map((s) => (
              <Link key={s.href} href={s.href} aria-current={here.s === s ? "page" : undefined}
                className={cx("relative whitespace-nowrap px-3 py-2.5 text-[13px] font-medium transition", here.s === s ? "text-brand-600" : "text-muted hover:text-ink")}>
                {s.label}
                {s.href === "/home/approvals" && pendingApprovals > 0 && <span className="ml-1.5 rounded-full bg-sun-400 px-1.5 text-[10px] font-bold text-ink">{pendingApprovals}</span>}
                {here.s === s && <span className="absolute inset-x-2 bottom-0 h-0.5 rounded-full bg-brand-500" />}
              </Link>
            ))}
          </nav>
        )}
      </header>
      <TableCards />
      <main id="main" tabIndex={-1} className="mx-auto max-w-[1400px] px-3 pb-24 pt-5 outline-none sm:px-5 lg:px-7 lg:py-6">{children}</main>

      {/* Mobile bottom bar */}
      <nav className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t border-line bg-surface/95 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden" aria-label="Main">
        {(inAdmin ? [
          { href: "/operations", label: "Services", icon: <LayoutGrid size={20} />, on: active === "operations" },
          { href: "/operations/employees", label: "Employees", icon: <Users size={20} />, on: active === "ops-employees" },
          { href: "/operations/approvals", label: "Approvals", icon: <Inbox size={20} />, on: active === "ops-approvals", badge: pendingApprovals },
          { href: "/settings/users", label: "Settings", icon: <Settings size={20} />, on: !!here?.m.settings },
        ] : [
          { href: "/home", label: "Home", icon: <Home size={20} />, on: active === "home" && !path.startsWith("/home/approvals") },
          { href: "/attendance", label: "Attendance", icon: <Fingerprint size={20} />, on: active === "attendance" },
          { href: "/leave", label: "Time Off", icon: <CalendarDays size={20} />, on: active === "leave" },
          { href: "/home/approvals", label: "Approvals", icon: <Inbox size={20} />, on: path.startsWith("/home/approvals"), badge: pendingApprovals },
        ] as { href: string; label: string; icon: ReactNode; on: boolean; badge?: number }[]).map((i) => (
          <Link key={i.href} href={i.href} className={cx("relative flex flex-col items-center gap-0.5 py-2 text-[10.5px] font-semibold", i.on ? "text-brand-600" : "text-muted")}>
            {i.icon}{i.label}
            {!!i.badge && <span className="absolute right-[22%] top-1 min-w-[16px] rounded-full bg-sun-400 px-1 text-center text-[9px] font-bold leading-4 text-ink">{i.badge}</span>}
          </Link>
        ))}
        <button onClick={() => setDrawer(true)} className="flex flex-col items-center gap-0.5 py-2 text-[10.5px] font-semibold text-muted"><Menu size={20} />More</button>
      </nav>
    </div>
  );
}
