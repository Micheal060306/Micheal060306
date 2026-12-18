"use client";
import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { useState, type ReactNode } from "react";
import {
  Home, Fingerprint, ClipboardList, CalendarDays, Users, LayoutDashboard, Settings, CheckSquare, LogOut, Menu, X, UserRound, MapPin,
} from "lucide-react";
import { logout } from "@/app/actions/auth";
import { Avatar, cx } from "./ui";

type Item = { href: string; label: string; icon: ReactNode; badge?: number };

export function Shell({ user, pendingApprovals, children }: {
  user: { name: string; role: string; designation: string; email: string };
  pendingApprovals: number;
  children: ReactNode;
}) {
  const path = usePathname();
  const [open, setOpen] = useState(false);
  const me: Item[] = [
    { href: "/home", label: "Home", icon: <Home size={18} /> },
    { href: "/attendance", label: "Attendance", icon: <Fingerprint size={18} /> },
    { href: "/timesheets", label: "Timesheets", icon: <ClipboardList size={18} /> },
    { href: "/leave", label: "Leave", icon: <CalendarDays size={18} /> },
    { href: "/profile", label: "My profile", icon: <UserRound size={18} /> },
  ];
  const team: Item[] = user.role === "MANAGER" ? [{ href: "/team", label: "Team & approvals", icon: <CheckSquare size={18} />, badge: pendingApprovals }] : [];
  const admin: Item[] = user.role === "ADMIN" ? [
    { href: "/admin", label: "Dashboard", icon: <LayoutDashboard size={18} /> },
    { href: "/admin/employees", label: "Employees", icon: <Users size={18} /> },
    { href: "/admin/attendance", label: "Attendance log", icon: <MapPin size={18} /> },
    { href: "/admin/timesheets", label: "Timesheets", icon: <ClipboardList size={18} /> },
    { href: "/admin/leave", label: "Leave & approvals", icon: <CheckSquare size={18} />, badge: pendingApprovals },
    { href: "/admin/settings", label: "Settings", icon: <Settings size={18} /> },
  ] : [];

  const isActive = (href: string) => (href === "/admin" ? path === "/admin" : path === href || path.startsWith(href + "/"));
  const link = (i: Item) => (
    <Link
      key={i.href}
      href={i.href}
      onClick={() => setOpen(false)}
      className={cx(
        "group flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition",
        isActive(i.href) ? "bg-white/10 text-white" : "text-white/60 hover:bg-white/5 hover:text-white",
      )}
    >
      <span className={cx(isActive(i.href) ? "text-sun-400" : "text-white/50 group-hover:text-white/80")}>{i.icon}</span>
      <span className="flex-1">{i.label}</span>
      {!!i.badge && <span className="rounded-full bg-sun-400 px-2 py-0.5 text-[10px] font-bold text-ink">{i.badge}</span>}
    </Link>
  );

  const nav = (
    <div className="flex h-full flex-col">
      <Link href="/home" className="flex items-center gap-3 px-5 py-6">
        <Image src="/logo.webp" alt="" width={36} height={36} className="rounded-lg" />
        <div className="leading-tight">
          <div className="font-display text-[15px] font-bold text-white">Zeralytics</div>
          <div className="text-[11px] font-semibold uppercase tracking-[0.18em] text-brand-300">People</div>
        </div>
      </Link>
      <nav className="flex-1 space-y-6 overflow-y-auto px-3 pb-4">
        <div className="space-y-1">
          <div className="px-3 pb-1 text-[10px] font-semibold uppercase tracking-[0.16em] text-white/30">My space</div>
          {me.map(link)}
          {team.map(link)}
        </div>
        {admin.length > 0 && (
          <div className="space-y-1">
            <div className="px-3 pb-1 text-[10px] font-semibold uppercase tracking-[0.16em] text-white/30">Organisation</div>
            {admin.map(link)}
          </div>
        )}
      </nav>
      <div className="m-3 flex items-center gap-3 rounded-2xl bg-white/5 p-3">
        <Avatar name={user.name} size={34} />
        <div className="min-w-0 flex-1">
          <div className="truncate text-sm font-semibold text-white">{user.name}</div>
          <div className="truncate text-xs text-white/50">{user.designation || user.role.toLowerCase()}</div>
        </div>
        <form action={logout}>
          <button className="rounded-lg p-2 text-white/50 hover:bg-white/10 hover:text-white" title="Sign out" aria-label="Sign out">
            <LogOut size={16} />
          </button>
        </form>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen lg:pl-64">
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 bg-night lg:block">
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(120%_60%_at_0%_0%,rgba(139,61,255,0.28),transparent_60%)]" />
        <div className="relative h-full">{nav}</div>
      </aside>
      {open && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div className="absolute inset-0 bg-ink/50" onClick={() => setOpen(false)} />
          <aside className="absolute inset-y-0 left-0 w-72 bg-night shadow-pop">
            <button onClick={() => setOpen(false)} className="absolute right-3 top-5 rounded-lg p-2 text-white/60" aria-label="Close menu"><X size={18} /></button>
            {nav}
          </aside>
        </div>
      )}
      <header className="sticky top-0 z-20 flex items-center gap-3 border-b border-line bg-white/80 px-4 py-3 backdrop-blur lg:hidden">
        <button onClick={() => setOpen(true)} className="rounded-lg p-2 hover:bg-brand-50" aria-label="Open menu"><Menu size={20} /></button>
        <Image src="/logo.webp" alt="" width={28} height={28} className="rounded-md" />
        <span className="font-display font-bold">Zeralytics People</span>
      </header>
      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8 lg:py-8">{children}</main>
    </div>
  );
}
