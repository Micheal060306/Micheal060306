"use client";
import { useRef, useState, useTransition } from "react";
import { Crosshair, Trash2 } from "lucide-react";
import { addDepartment, addHoliday, deleteAnnouncement, deleteHoliday, postAnnouncement, saveOrgSettings, toggleProject, upsertOffice, upsertProject } from "@/app/actions/admin";
import { ActionForm, Submit } from "@/components/action-form";
import type { Settings } from "@/lib/settings";

const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export function OrgSettingsForm({ s }: { s: Settings }) {
  const working = s.workingDays.split(",");
  return (
    <ActionForm action={saveOrgSettings} className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <label><span className="label">Shift start</span><input type="time" name="shiftStart" defaultValue={s.shiftStart} className="input" /></label>
        <label><span className="label">Shift end</span><input type="time" name="shiftEnd" defaultValue={s.shiftEnd} className="input" /></label>
        <label><span className="label">Late after (grace minutes)</span><input type="number" min="0" name="graceMinutes" defaultValue={s.graceMinutes} className="input" /></label>
        <label><span className="label">Half day if worked less than (min)</span><input type="number" min="0" name="halfDayMinutes" defaultValue={s.halfDayMinutes} className="input" /></label>
        <label><span className="label">Timesheet slot length</span>
          <select name="slotMinutes" defaultValue={s.slotMinutes} className="input"><option value="30">30 minutes</option><option value="60">1 hour</option><option value="90">1.5 hours</option><option value="120">2 hours</option></select>
        </label>
        <label><span className="label">Outside geofence</span>
          <select name="geofenceMode" defaultValue={s.geofenceMode} className="input"><option value="flag">Allow, but flag for HR</option><option value="block">Block check-in</option></select>
        </label>
      </div>
      <div>
        <span className="label">Working days</span>
        <div className="flex flex-wrap gap-2">
          {DAYS.map((d, i) => (
            <label key={d} className="cursor-pointer">
              <input type="checkbox" name="workingDays" value={i} defaultChecked={working.includes(String(i))} className="peer sr-only" />
              <span className="inline-block rounded-lg px-3 py-1.5 text-xs font-semibold ring-1 ring-line peer-checked:bg-brand-500 peer-checked:text-white peer-checked:ring-brand-500 peer-focus-visible:ring-2">{d}</span>
            </label>
          ))}
        </div>
      </div>
      <Submit>Save policy</Submit>
    </ActionForm>
  );
}

type O = { id: string; name: string; address: string; lat: number; lng: number; radiusM: number };
export function OfficeForm({ o }: { o: O | null }) {
  const [open, setOpen] = useState(false);
  const lat = useRef<HTMLInputElement>(null), lng = useRef<HTMLInputElement>(null);
  const [locMsg, setLocMsg] = useState("");
  if (!open) return <button onClick={() => setOpen(true)} className="btn-ghost btn-sm">{o ? "Edit" : "+ Add office"}</button>;
  function here() {
    setLocMsg("Locating…");
    navigator.geolocation.getCurrentPosition(
      (p) => { lat.current!.value = p.coords.latitude.toFixed(6); lng.current!.value = p.coords.longitude.toFixed(6); setLocMsg(`Accuracy ±${Math.round(p.coords.accuracy)} m`); },
      () => setLocMsg("Couldn't get location"), { enableHighAccuracy: true, timeout: 15000 },
    );
  }
  return (
    <div className={o ? "fixed inset-0 z-50 flex items-center justify-center bg-ink/50 p-4" : ""} onClick={(e) => o && e.target === e.currentTarget && setOpen(false)}>
      <div className={o ? "w-full max-w-lg rounded-3xl bg-white p-6 shadow-pop" : "rounded-2xl border border-dashed border-brand-200 p-4"}>
        <ActionForm action={upsertOffice} onSuccess={() => setOpen(false)} className="space-y-3">
          {o && <input type="hidden" name="id" value={o.id} />}
          <label className="block"><span className="label">Office name</span><input name="name" required defaultValue={o?.name} className="input" /></label>
          <label className="block"><span className="label">Address</span><input name="address" defaultValue={o?.address} className="input" /></label>
          <div className="grid grid-cols-3 gap-3">
            <label><span className="label">Latitude</span><input ref={lat} name="lat" required defaultValue={o?.lat} className="input" inputMode="decimal" /></label>
            <label><span className="label">Longitude</span><input ref={lng} name="lng" required defaultValue={o?.lng} className="input" inputMode="decimal" /></label>
            <label><span className="label">Radius (m)</span><input name="radiusM" type="number" min="20" max="5000" required defaultValue={o?.radiusM ?? 150} className="input" /></label>
          </div>
          <div className="flex items-center gap-3 text-xs text-muted">
            <button type="button" onClick={here} className="btn-ghost btn-sm"><Crosshair size={14} /> Use my current location</button>{locMsg}
          </div>
          <div className="flex gap-2"><Submit>Save office</Submit><button type="button" onClick={() => setOpen(false)} className="btn-ghost">Cancel</button></div>
        </ActionForm>
      </div>
    </div>
  );
}

export function HolidayForm() {
  return (
    <ActionForm action={addHoliday} resetOnSuccess className="space-y-2">
      <input name="date" type="date" required className="input" aria-label="Date" />
      <div className="flex gap-2"><input name="name" required placeholder="Holiday name" className="input" /><Submit>Add</Submit></div>
    </ActionForm>
  );
}
export function DeleteHoliday({ id }: { id: string }) {
  const [p, start] = useTransition();
  return <button disabled={p} onClick={() => start(() => deleteHoliday(id))} className="rounded-lg p-1.5 text-muted hover:bg-red-50 hover:text-red-500" aria-label="Delete holiday"><Trash2 size={14} /></button>;
}
export function ProjectForm() {
  return (
    <ActionForm action={upsertProject} resetOnSuccess className="space-y-2">
      <div className="flex gap-2">
        <input name="name" required placeholder="Project name" className="input" />
        <input name="color" type="color" defaultValue="#8B3DFF" className="input h-[42px] w-14 p-1" aria-label="Colour" />
      </div>
      <input name="client" placeholder="Client (optional)" className="input" />
      <Submit className="w-full">Add project</Submit>
    </ActionForm>
  );
}
export function ToggleProject({ id, active }: { id: string; active: boolean }) {
  const [p, start] = useTransition();
  return <button disabled={p} onClick={() => start(() => toggleProject(id))} className="text-xs font-semibold text-brand-500 hover:underline">{active ? "Archive" : "Restore"}</button>;
}
export function DepartmentForm() {
  return (
    <ActionForm action={addDepartment} resetOnSuccess className="flex gap-2">
      <input name="name" required placeholder="New department" className="input" />
      <Submit>Add</Submit>
    </ActionForm>
  );
}
export function AnnouncementForm() {
  return (
    <ActionForm action={postAnnouncement} resetOnSuccess className="space-y-2">
      <input name="title" required placeholder="Title" className="input" />
      <textarea name="body" required rows={2} placeholder="Message for everyone" className="input" />
      <Submit className="w-full">Post</Submit>
    </ActionForm>
  );
}
export function DeleteAnnouncement({ id }: { id: string }) {
  const [p, start] = useTransition();
  return <button disabled={p} onClick={() => start(() => deleteAnnouncement(id))} className="shrink-0 rounded-lg p-1 text-muted hover:text-red-500" aria-label="Delete"><Trash2 size={13} /></button>;
}
