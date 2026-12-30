import { Copy, Pencil, Trash2 } from "lucide-react";
import { db } from "@/lib/db";
import { dateKey, fmtDate } from "@/lib/time";
import { addHoliday, clearHolidays, copyHolidays, deleteHoliday, importHolidays, updateHoliday } from "@/app/actions/admin";
import { dayWeight, shiftFor } from "@/lib/shift";
import { DataTable } from "./data-table";
import { Field, Row } from "./fields";
import { ActionButton, FormModal } from "./request-bits";
import { Badge, PageHeader } from "./ui";
import { YearNav } from "./year-nav";

/** Shared by Operations → Holidays and → Exceptional Working Days (classification WORKING). Works for any year. */
export async function HolidayAdmin({ working, year }: { working: boolean; year: number }) {
  const today = dateKey();
  const [locations, list, shift, rhType, prevCount] = await Promise.all([
    db.location.findMany({ orderBy: { name: "asc" } }),
    db.holiday.findMany({ where: { date: { startsWith: String(year) }, classification: working ? "WORKING" : { in: ["HOLIDAY", "RESTRICTED"] } }, include: { location: true }, orderBy: { date: "asc" } }),
    // Notes follow the shift most employees are on (falls back to the default shift).
    db.user.groupBy({ by: ["shiftId"], where: { active: true }, _count: { _all: true }, orderBy: { _count: { shiftId: "desc" } }, take: 1 })
      .then((g) => shiftFor({ shiftId: g[0]?.shiftId ?? null })),
    db.leaveType.findFirst({ where: { restrictedOnly: true, active: true } }),
    db.holiday.count({ where: { date: { startsWith: String(year - 1) }, classification: working ? "WORKING" : { in: ["HOLIDAY", "RESTRICTED"] } } }),
  ]);
  const noun = working ? "working day" : "holiday";
  const ch = list.filter((h) => h.classification === "HOLIDAY").length, rh = list.length - ch;
  /** What the main shift's weekly offs mean for each date. */
  const note = (date: string, cls: string) => {
    const w = dayWeight(date, shift), day = fmtDate(date, { weekday: "long" });
    if (working) return w === 1 ? `${day} is already a working day` : "";
    if (w === 0) return cls === "RESTRICTED" ? `${day} is a weekly off, so it can't be taken` : `Falls on a weekly off (${day}): no extra day off`;
    if (w === 0.5) return cls === "RESTRICTED" ? "Half-day Saturday: taking it uses 1 restricted holiday" : "Half-day Saturday: the half day becomes a holiday";
    return "";
  };
  const locSelect = (v?: string | null) => (
    <select name="locationId" className="input" defaultValue={v ?? ""}><option value="">All locations</option>{locations.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}</select>
  );
  const clsSelect = (v = "HOLIDAY") => working ? <input type="hidden" name="classification" value="WORKING" /> : (
    <Field label="Kind"><select name="classification" className="input" defaultValue={v}><option value="HOLIDAY">Company holiday</option><option value="RESTRICTED">Restricted holiday (optional)</option></select></Field>
  );

  return (
    <div>
      <PageHeader title={working ? `Exceptional working days ${year}` : `Holidays ${year}`}
        subtitle={working ? "Weekly offs that become working days (e.g. a Saturday worked to make up for a holiday). Attendance and leave count them as full days." : "Company holidays and restricted (optional) holidays, per location. Add each year's calendar here."}
        actions={<YearNav year={year} />} />
      {!working && list.length > 0 && (
        <div className="mb-4 flex flex-wrap gap-2 text-sm">
          <span className="rounded-xl bg-sun-400/20 px-3 py-1.5 font-semibold text-ink">{ch} company holiday{ch === 1 ? "" : "s"}</span>
          <span className="rounded-xl bg-sky-100 px-3 py-1.5 font-semibold text-sky-800">{rh} restricted holiday{rh === 1 ? "" : "s"}</span>
          {rhType && rh > 0 && <span className="rounded-xl bg-canvas px-3 py-1.5 text-muted">Each employee can take {rhType.halfYearlyCredit} in Jan–Jun and {rhType.halfYearlyCredit} in Jul–Dec ({parseCarry(rhType.policy) ? "unused ones carry into Jul–Dec" : "unused ones lapse on 30 June"})</span>}
        </div>
      )}
      {list.length === 0 && (
        <div className="card mb-4 flex flex-wrap items-center justify-between gap-3 p-5">
          <div>
            <div className="font-semibold">No {noun}s for {year} yet</div>
            <div className="text-sm text-muted">{working ? "Add a weekly off that becomes a working day." : "Add them one by one, import your holiday list"}{prevCount > 0 ? `, or start from ${year - 1}'s list (${prevCount}) and fix the dates that move.` : "."}</div>
          </div>
          {prevCount > 0 && <ActionButton action={copyHolidays.bind(null, year, working)} label={`Copy from ${year - 1}`} icon={<Copy size={14} />} className="btn-ghost btn-sm" />}
        </div>
      )}
      <DataTable id={working ? "ops-working" : "ops-holidays"} exportName={working ? `working-days-${year}` : `holidays-${year}`} logged empty={`No ${noun}s for ${year}.`}
        columns={[{ key: "date", label: "Date" }, { key: "day", label: "Day" }, { key: "name", label: working ? "Reason" : "Holiday" }, ...(working ? [] : [{ key: "cls", label: "Kind" }]), { key: "loc", label: "Location" }, { key: "note", label: "Note" }, { key: "actions", label: "" }]}
        rows={list.map((h) => ({
          id: h.id,
          values: { date: h.date, day: fmtDate(h.date, { weekday: "long" }), name: h.name, cls: h.classification === "RESTRICTED" ? "Restricted" : "Company", loc: h.location?.name ?? "All locations", note: note(h.date, h.classification) },
          cells: {
            date: <span className={h.date < today ? "text-muted" : "font-medium"}>{fmtDate(h.date)}</span>,
            cls: <Badge tone={h.classification === "RESTRICTED" ? "blue" : "sun"}>{h.classification === "RESTRICTED" ? "Restricted" : "Company"}</Badge>,
            note: note(h.date, h.classification) ? <span className="text-xs text-amber-700">{note(h.date, h.classification)}</span> : null,
            actions: (
              <div className="flex justify-end gap-1">
                <FormModal label="" title={`Edit ${noun}`} action={updateHoliday} className="btn-ghost btn-sm" icon={<Pencil size={13} />} submitLabel="Save">
                  <input type="hidden" name="id" value={h.id} />
                  <Row><Field label="Date"><input type="date" name="date" className="input" required defaultValue={h.date} /></Field><Field label={working ? "Reason" : "Name"}><input name="name" className="input" required defaultValue={h.name} /></Field></Row>
                  <Row>{clsSelect(h.classification)}<Field label="Location">{locSelect(h.locationId)}</Field></Row>
                </FormModal>
                <ActionButton action={deleteHoliday.bind(null, h.id)} label="" icon={<Trash2 size={13} />} confirmText={`Delete ${h.name} (${fmtDate(h.date)})?`} />
              </div>
            ),
          },
        }))}
        toolbar={<div className="flex flex-wrap gap-2">
          {list.length > 0 && <ActionButton action={clearHolidays.bind(null, year, working)} label={`Clear ${year}`} icon={<Trash2 size={13} />} className="btn-ghost btn-sm text-red-600" confirmText={`Delete all ${list.length} ${noun}s of ${year}?`} />}
          {!working && <FormModal label="Import list" title={`Import holidays`} action={importHolidays} className="btn-ghost btn-sm" submitLabel="Import">
            <Field label="One holiday per line"><textarea name="lines" rows={9} className="input font-mono text-[13px]" required
              placeholder={`01 Jan ${year}, New Year's Day, CH\n16 Jan ${year}, Thiruvalluvar Day, RH\n${year}-01-26 Republic Day CH`} /></Field>
            <p className="text-xs text-muted">Copy the table from your holiday calendar (any year). CH or nothing = company holiday, RH = restricted holiday. Weekday names are ignored, and entries that already exist are updated.</p>
            <Field label="Location">{locSelect()}</Field>
          </FormModal>}
          <FormModal label={`Add ${noun}`} title={`Add ${noun}`} action={addHoliday} className="btn-primary btn-sm" submitLabel="Add">
            <Row><Field label="Date"><input type="date" name="date" className="input" required defaultValue={`${year}-01-01`} /></Field><Field label={working ? "Reason" : "Name"}><input name="name" className="input" required placeholder={working ? "Compensation for Diwali" : ""} /></Field></Row>
            <Row>{clsSelect()}<Field label="Location">{locSelect()}</Field></Row>
          </FormModal>
        </div>} />
    </div>
  );
}

function parseCarry(policy: string) {
  try { return !!JSON.parse(policy || "{}").halfCarry; } catch { return false; }
}
