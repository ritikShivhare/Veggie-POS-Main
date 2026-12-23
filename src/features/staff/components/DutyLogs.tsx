import React, { useEffect, useMemo, useState } from "react";
import { dutyHours, dutyInputInstant, dutyInputValue, monthlyAttendance, validDutySchedule, type DutySchedule } from "../../../../shared/attendance";
import type { Shift, StaffMember } from "../../shared/types";
import { ApiClient } from "../../shared/services/api";
import { offlineRepository } from "../../shared/services/offline";
import { isActiveStaff } from "../../shared/staffStatus";

const inputClass = "w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white [color-scheme:dark]";
const actionClass = "rounded-lg border border-slate-700 px-3 py-2 text-xs font-semibold text-slate-100 disabled:opacity-50";
const saveClass = "rounded-lg bg-emerald-500 px-3 py-2 text-xs font-bold text-slate-950 disabled:opacity-50";

function hoursText(ms: number) {
  const minutes = Math.floor(ms / 60000);
  return `${Math.floor(minutes / 60)}h ${minutes % 60}m`;
}

const dutyDate = new Intl.DateTimeFormat("en-IN", {
  timeZone: "Asia/Kolkata",
  dateStyle: "medium",
  timeStyle: "short",
});

function dateText(value?: string) {
  const instant = Date.parse(value || "");
  return Number.isFinite(instant) ? dutyDate.format(instant) : "—";
}

function DutyLogEditor({ shift, tenantId, onClose }: {shift: Shift; tenantId: string; onClose: () => void}) {
  const [start, setStart] = useState(dutyInputValue(shift.startTime));
  const [end, setEnd] = useState(shift.endTime ? dutyInputValue(shift.endTime) : "");
  const [plannedStart, setPlannedStart] = useState(shift.scheduledStartTime ? dutyInputValue(shift.scheduledStartTime) : "");
  const [plannedEnd, setPlannedEnd] = useState(shift.scheduledEndTime ? dutyInputValue(shift.scheduledEndTime) : "");
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  const toInstant = (input: string, original?: string | null) =>
    input && original && input === dutyInputValue(original) ? original : dutyInputInstant(input);

  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    if (saving) return;
    const startTime = toInstant(start, shift.startTime);
    const endTime = toInstant(end, shift.endTime);
    const scheduledStartTime = toInstant(plannedStart, shift.scheduledStartTime);
    const scheduledEndTime = toInstant(plannedEnd, shift.scheduledEndTime);
    if (!startTime || (end && !endTime) || (plannedStart || plannedEnd) && (!scheduledStartTime || !scheduledEndTime)) {
      setError("Check the dates and enter both scheduled times or clear both.");
      return;
    }
    setError("");
    setSaving(true);
    try {
      const response = await ApiClient.authenticatedFetch(`/api/shifts/${encodeURIComponent(shift.id)}/attendance`, {
        method: "PATCH",
        headers: {"Content-Type": "application/json", "x-tenant-id": tenantId},
        body: JSON.stringify({
          startTime, endTime: endTime || null, reason, version: shift.version ?? 1,
          scheduledStartTime: scheduledStartTime || null, scheduledEndTime: scheduledEndTime || null,
        }),
      });
      const result = await response.json();
      if (!response.ok || !result.shift) throw new Error(result.message || "Could not update the duty log.");
      await offlineRepository.applyShiftClosure(tenantId, [result.shift]);
      onClose();
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Could not update the duty log.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-slate-950/80 p-4">
      <form onSubmit={save} role="dialog" aria-modal="true" aria-labelledby="attendance-edit-heading"
        onKeyDown={event => { if (event.key === "Escape" && !saving) onClose(); }}
        className="max-h-[90dvh] w-full max-w-md space-y-4 overflow-y-auto rounded-2xl border border-slate-700 bg-slate-900 p-5">
        <div>
          <h3 id="attendance-edit-heading" className="font-bold text-white">Edit Duty Log · {shift.staffName}</h3>
          <p className="mt-1 text-xs text-slate-400">Use India time (IST). Add Clock Out to close a forgotten shift.</p>
          {shift.role === "Cashier" && <p className="mt-1 text-xs text-amber-300">Time corrections affect attendance only. To count the drawer, use End Shift.</p>}
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="space-y-1 text-xs">Clock In <input autoFocus className={inputClass} type="datetime-local" value={start} onChange={event => setStart(event.target.value)} required /></label>
          <label className="space-y-1 text-xs">Clock Out <input className={inputClass} type="datetime-local" value={end} onChange={event => setEnd(event.target.value)} required={shift.status === "Completed"} /></label>
          <label className="space-y-1 text-xs">Scheduled start <input className={inputClass} type="datetime-local" value={plannedStart} onChange={event => setPlannedStart(event.target.value)} /></label>
          <label className="space-y-1 text-xs">Scheduled end <input className={inputClass} type="datetime-local" value={plannedEnd} onChange={event => setPlannedEnd(event.target.value)} /></label>
        </div>
        <label className="block space-y-1 text-xs">Reason for correction
          <textarea className={inputClass} value={reason} onChange={event => setReason(event.target.value)} maxLength={500} required />
        </label>
        {error && <p role="alert" className="text-sm text-rose-300">{error}</p>}
        <div className="flex justify-end gap-2">
          <button type="button" className={actionClass} onClick={onClose} disabled={saving}>Cancel</button>
          <button className={saveClass} disabled={saving}>{saving ? "Saving…" : "Save Duty Log"}</button>
        </div>
      </form>
    </div>
  );
}

function DefaultScheduleEditor({ staff, tenantId }: {staff: StaffMember[]; tenantId: string}) {
  const [selected, setSelected] = useState("");
  const [schedules, setSchedules] = useState<Record<string, DutySchedule> | null>(null);
  const [start, setStart] = useState("");
  const [end, setEnd] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let cancelled = false;
    ApiClient.authenticatedFetch("/api/duty-schedules", {headers: {"x-tenant-id": tenantId}})
      .then(async response => {
        const result = await response.json();
        if (!response.ok || !result.success) throw new Error(result.message || "Could not load schedules.");
        if (!cancelled) setSchedules(result.data);
      })
      .catch(() => { if (!cancelled) setError("Could not load schedules. Reopen Monthly Summary to retry."); });
    return () => { cancelled = true; };
  }, [tenantId]);

  const selectStaff = (id: string) => {
    setSelected(id);
    setStart(schedules?.[id]?.start || "");
    setEnd(schedules?.[id]?.end || "");
    setMessage("");
    setError("");
  };

  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!selected || !schedules || saving) return;
    setError("");
    setMessage("");
    const schedule = start || end ? {start, end} : null;
    if (schedule && !validDutySchedule(schedule)) {
      setError("Enter different start and end times, or clear both to remove the default.");
      return;
    }
    setSaving(true);
    try {
      const response = await ApiClient.authenticatedFetch(`/api/duty-schedules/${encodeURIComponent(selected)}`, {
        method: "PUT", headers: {"Content-Type": "application/json", "x-tenant-id": tenantId},
        body: JSON.stringify({schedule}),
      });
      const result = await response.json();
      if (!response.ok || !result.success) throw new Error(result.message || "Could not save the schedule.");
      const next = {...schedules};
      if (schedule) next[selected] = schedule;
      else delete next[selected];
      setSchedules(next);
      setMessage("Schedule saved for future clock-ins.");
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Could not save the schedule.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={save} className="space-y-3 rounded-xl border border-slate-800 p-4">
      <h3 className="text-sm font-semibold text-white">Default Staff Schedule</h3>
      <p className="text-xs text-slate-400">Applies to future clock-ins in IST. An end time before the start time means the shift ends the next day.</p>
      <div className="grid gap-3 sm:grid-cols-3">
        <label className="space-y-1 text-xs">Staff member
          <select className={inputClass} disabled={!schedules || saving} value={selected} onChange={event => selectStaff(event.target.value)} required>
            <option value="">Select staff</option>
            {staff.map(member => <option key={member.id} value={member.id}>{member.name}</option>)}
          </select>
        </label>
        <label className="space-y-1 text-xs">Scheduled start <input className={inputClass} type="time" disabled={!selected || saving} value={start} onChange={event => setStart(event.target.value)} /></label>
        <label className="space-y-1 text-xs">Scheduled end <input className={inputClass} type="time" disabled={!selected || saving} value={end} onChange={event => setEnd(event.target.value)} /></label>
      </div>
      <button className={saveClass} disabled={!selected || saving}>{saving ? "Saving…" : "Save Schedule"}</button>
      {message && <p role="status" className="text-xs text-emerald-300">{message}</p>}
      {error && <p role="alert" className="text-xs text-rose-300">{error}</p>}
    </form>
  );
}

interface Props {
  shifts: Shift[];
  staff: StaffMember[];
  tenantId: string;
  mode: "logs" | "summary";
  isOwner: boolean;
  canEndTeamShifts: boolean;
  onEnd: (shift: Shift) => void;
  closing: boolean;
  notice: {text: string; error?: boolean} | null;
}

export default function DutyLogs({shifts, staff, tenantId, mode, isOwner, canEndTeamShifts, onEnd, closing, notice}: Props) {
  const [month, setMonth] = useState(dutyInputValue(Date.now()).slice(0, 7));
  const [filter, setFilter] = useState<"all" | "active">("all");
  const [editing, setEditing] = useState<Shift | null>(null);
  const roster = useMemo(() => staff.filter(isActiveStaff), [staff]);
  const activeIds = useMemo(() => new Set(roster.map(member => member.id)), [roster]);
  const rows = useMemo(() => {
    if (mode !== "summary") return [];
    return monthlyAttendance(shifts, roster, month)
      .sort((a, b) => Number(activeIds.has(b.id)) - Number(activeIds.has(a.id)));
  }, [shifts, roster, month, mode, activeIds]);

  if (mode === "summary") return (
    <section className="flex-1 space-y-4 overflow-y-auto rounded-2xl bg-slate-900/40 p-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="font-bold text-white">Monthly Summary</h2>
          <p className="text-xs text-slate-400">India time (IST). Hours use logs with both times. Time after the scheduled end covers late arrival first.</p>
        </div>
        <label className="space-y-1 text-xs">Month <input type="month" className={inputClass} value={month} onChange={event => setMonth(event.target.value)} /></label>
      </div>
      <div className="overflow-x-auto rounded-xl border border-slate-800">
        <table className="w-full min-w-[30rem] text-left text-sm">
          <thead className="bg-slate-900 text-xs text-slate-300">
            <tr>{["Staff member", "Days present", "Total hours", "Overtime hours", "Missing clock-out"].map(label => <th key={label} className="p-3">{label}</th>)}</tr>
          </thead>
          <tbody>
            {rows.map(row => (
              <tr className="border-t border-slate-800" key={row.id}>
                <th scope="row" className="p-3 font-medium">{row.name}{!activeIds.has(row.id) && <span className="block text-xs text-amber-300">Removed / Inactive</span>}</th>
                <td className="p-3">{row.days.size}</td><td className="p-3">{hoursText(row.total)}</td>
                <td className="p-3">{hoursText(row.overtime)}</td><td className="p-3">{row.open}</td>
              </tr>
            ))}
            {!rows.length && <tr><td className="p-3 text-slate-400" colSpan={5}>No attendance for this month.</td></tr>}
          </tbody>
        </table>
      </div>
      <DefaultScheduleEditor key={tenantId} staff={roster} tenantId={tenantId} />
    </section>
  );

  const logs = shifts.filter(shift => filter === "all" || (shift.status === "Active" && !shift.endTime))
    .sort((a, b) => Date.parse(b.startTime) - Date.parse(a.startTime));
  return (
    <section className="flex flex-1 flex-col overflow-hidden rounded-2xl bg-slate-900/40 p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-bold text-white">{canEndTeamShifts ? "Team Duty Logs" : "Your Duty Logs"}</h2>
        <label className="flex items-center gap-2 text-xs">Show
          <select className={inputClass} value={filter} onChange={event => setFilter(event.target.value === "active" ? "active" : "all")}>
            <option value="all">All time</option><option value="active">On duty</option>
          </select>
        </label>
      </div>
      <p className="mb-3 text-xs text-slate-400">Time after the scheduled end covers late arrival before counting as overtime.</p>
      {notice && <p role={notice.error ? "alert" : "status"} className={`mb-3 text-sm ${notice.error ? "text-rose-300" : "text-emerald-300"}`}>{notice.text}</p>}
      <div className="flex-1 space-y-3 overflow-y-auto">
        {!logs.length && <p className="p-4 text-sm text-slate-400">No duty logs to show.</p>}
        {logs.map(shift => {
          const removed = canEndTeamShifts && !activeIds.has(shift.staffId);
          const open = shift.status === "Active" && !shift.endTime;
          const hours = dutyHours(shift);
          const scheduled = Boolean(shift.scheduledStartTime && shift.scheduledEndTime);
          return (
            <article key={shift.id} className="space-y-2 rounded-xl border border-slate-800 bg-slate-900 p-3 text-sm">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="font-semibold text-white">{shift.staffName}</h3>
                  <span className="text-xs text-slate-400">{shift.role}</span>
                  <span className={`rounded px-2 py-1 text-xs ${removed ? "bg-amber-500/10 text-amber-300" : open ? "bg-emerald-500/10 text-emerald-300" : "bg-slate-800 text-slate-300"}`}>
                    {removed ? "Removed / Inactive" : open ? "On Duty" : "Closed"}
                  </span>
                </div>
                <div className="flex flex-wrap gap-2">
                  {canEndTeamShifts && open && !removed && <button type="button" className={actionClass} disabled={closing} onClick={() => onEnd(shift)}>End Shift</button>}
                  {isOwner && <button type="button" className={actionClass} disabled={closing} onClick={() => setEditing(shift)}>Edit Duty Log</button>}
                </div>
              </div>
              <p className="text-xs text-slate-300">Clock In {dateText(shift.startTime)} · Clock Out {shift.endTime ? dateText(shift.endTime) : open && !removed ? "Pending" : "Needs review"} (IST)</p>
              {scheduled && <p className="text-xs text-slate-400">Schedule {dateText(shift.scheduledStartTime || undefined)} – {dateText(shift.scheduledEndTime || undefined)}</p>}
              {shift.endTime && <p className="text-xs text-slate-300">Total {hoursText(hours.total)} · Regular {hoursText(hours.regular)} · Overtime {hoursText(hours.overtime)}{!scheduled && " (no schedule)"}</p>}
            </article>
          );
        })}
      </div>
      {editing && <DutyLogEditor key={editing.id} shift={editing} tenantId={tenantId} onClose={() => setEditing(null)} />}
    </section>
  );
}
