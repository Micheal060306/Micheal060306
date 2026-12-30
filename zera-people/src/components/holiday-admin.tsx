import { Trash2 } from "lucide-react";
import { db } from "@/lib/db";
import { dateKey, fmtDate } from "@/lib/time";
import { addHoliday, deleteHoliday, importHolidays, loadHolidayPreset } from "@/app/actions/admin";
import { HOLIDAY_PRESETS } from "@/lib/holiday-presets";
import { dayWeight, shiftFor } from "@/lib/shift";
import { DataTable } from "./data-table";
import { Field, Row } from "./fields";
import { ActionButton, FormModal } from "./request-bits";
import { Badge, PageHeader } from "./ui";

/** Shared by Operations → Holidays and → Exceptional Working Days (classification WORKING). */
export async function HolidayAdmin({ working, year }: { working: boolean; year: number }) {
  const today = dateKey();
  const [locations, list, shift, rhType] = await Promise.all([
    db.location.findMany({ orderBy: { name: "asc" } }),
    db.holiday.findMany({ where: { date: { startsWith: String(year) }, classification: working ? "WORKING" : { in: ["HOLIDAY", "RESTRICTED"] } }, include: { location: true }, orderBy: { date: "asc" } }),
    // Notes follow the shift most employees are on (falls back to the default shift).
    db.user.groupBy({ by: ["shiftId"], where: { active: true }, _count: { _all: true }, orderBy: { _count: { shiftId: "desc" } }, take: 1 })
      .then((g) => shiftFor({ shiftId: g[0]?.shiftId ?? null })),
    db.leaveType.findFirst({ where: { restrictedOnly: true, active: true } }),
  ]);
  const preset = !working && list.length === 0 ? HOLIDAY_PRESETS[String(year)] : undefined;
  const ch = list.filter((h) => h.classification === "HOLIDAY").length, rh = list.length - ch;
  /** What the default shift's weekly offs mean for each date. */
  const note = (date: string, cls: string) => {
    const w = dayWeight(date, shift), day = fmtDate(date, { weekday: "long" });
    if (working) return w === 0 ? "" : `${day} is already a working day`;
    if (w === 0) return cls === "RESTRICTED" ? `${day} is a weekly off, so it can't be taken` : `Falls on a weekly off (${day}): no extra day off`;
    if (w === 0.5) return cls === "RESTRICTED" ? "Half-day Saturday: taking it uses 1 restricted holiday" : "Half-day Saturday: the half day becomes a holiday";
    return "";
  };
  const noun = working ? "working day" : "holiday";
  return (
    <div>
      <PageHeader title={working ? `Exceptional working days ${year}` : `Holidays ${year}`}
        subtitle={working ? "Weekly offs that become working days (e.g. a Saturday or Sunday to make up for a holiday). Attendance and leave count them as full days." : "Holidays and restricted (optional) holidays, per location."}
        actions={<form className="flex gap-2"><select name="year" defaultValue={year} className="input w-28">{[year - 1, year, year + 1].map((y) => <option key={y}>{y}</option>)}</select><button className="btn-ghost">View</button></form>} />
      {!working && list.length > 0 && (
        <div className="mb-4 flex flex-wrap gap-2 text-sm">
          <span className="rounded-xl bg-sun-400/20 px-3 py-1.5 font-semibold text-ink">{ch} company holiday{ch === 1 ? "" : "s"}</span>
          <span className="rounded-xl bg-sky-100 px-3 py-1.5 font-semibold text-sky-800">{rh} restricted holiday{rh === 1 ? "" : "s"}</span>
          {rhType && rh > 0 && <span className="rounded-xl bg-canvas px-3 py-1.5 text-muted">Each employee can take {rhType.halfYearlyCredit} in Jan–Jun and {rhType.halfYearlyCredit} in Jul–Dec</span>}
        </div>
      )}
      {preset && (
        <div className="card mb-4 flex flex-wrap items-center justify-between gap-3 border-brand-200 bg-brand-50/60 p-5">
          <div>
            <div className="font-semibold">{preset.title} is ready</div>
            <div className="text-sm text-muted">{preset.rows.filter((r) => r[2] === "HOLIDAY").length} company holidays and {preset.rows.filter((r) => r[2] === "RESTRICTED").length} restricted holidays, for all locations.</div>
          </div>
          <ActionButton action={loadHolidayPreset.bind(null, String(year))} label={`Load ${year} calendar`} className="btn-primary btn-sm" />
        </div>
      )}
      <DataTable id={working ? "ops-working" : "ops-holidays"} exportName={working ? `working-days-${year}` : `holidays-${year}`} logged empty={`No ${noun}s for ${year}.`}
        columns={[{ key: "date", label: "Date" }, { key: "day", label: "Day" }, { key: "name", label: working ? "Reason" : "Holiday" }, ...(working ? [] : [{ key: "cls", label: "Classification" }]), { key: "loc", label: "Location" }, { key: "note", label: "Note" }, { key: "actions", label: "" }]}
        rows={list.map((h) => ({
          id: h.id,
          values: { date: h.date, day: fmtDate(h.date, { weekday: "long" }), name: h.name, cls: h.classification, loc: h.location?.name ?? "All locations", note: note(h.date, h.classification) },
          cells: {
            date: <span className={h.date < today ? "text-muted" : "font-medium"}>{fmtDate(h.date)}</span>,
            cls: <Badge tone={h.classification === "RESTRICTED" ? "blue" : "sun"}>{h.classification === "RESTRICTED" ? "Restricted" : "Company"}</Badge>,
            note: note(h.date, h.classification) ? <span className="text-xs text-amber-700">{note(h.date, h.classification)}</span> : null,
            actions: <ActionButton action={deleteHoliday.bind(null, h.id)} label="" icon={<Trash2 size={13} />} confirmText={`Delete ${h.name}?`} />,
          },
        }))}
        toolbar={<div className="flex gap-2">{!working && <FormModal label="Import list" title="Import holidays" action={importHolidays} className="btn-ghost btn-sm" submitLabel="Import">
          <Field label="One holiday per line"><textarea name="lines" rows={9} className="input font-mono text-[13px]" required
            placeholder={"01 Jan 2028, New Year's Day, CH\n16 Jan 2028, Thiruvalluvar Day, RH\n2028-01-26 Republic Day CH"} /></Field>
          <p className="text-xs text-muted">Copy the table from your holiday calendar. CH or nothing = company holiday, RH = restricted holiday. Weekday names are ignored, and dates already in the list are updated.</p>
          <Field label="Location"><select name="locationId" className="input"><option value="">All locations</option>{locations.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}</select></Field>
        </FormModal>}<FormModal label={`Add ${noun}`} title={`Add ${noun}`} action={addHoliday} className="btn-primary btn-sm" submitLabel="Add">
          <Row><Field label="Date"><input type="date" name="date" className="input" required /></Field><Field label={working ? "Reason" : "Name"}><input name="name" className="input" required placeholder={working ? "Compensation for Diwali" : ""} /></Field></Row>
          <Row>
            {working ? <input type="hidden" name="classification" value="WORKING" /> :
              <Field label="Classification"><select name="classification" className="input"><option value="HOLIDAY">Company holiday</option><option value="RESTRICTED">Restricted holiday</option></select></Field>}
            <Field label="Location"><select name="locationId" className="input"><option value="">All locations</option>{locations.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}</select></Field>
          </Row>
        </FormModal></div>} />
    </div>
  );
}
