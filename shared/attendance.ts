import type { Shift, StaffMember } from "../src/features/shared/types";
import { orderBusinessDate } from "./orderNumber";

export interface DutySchedule {
  start: string;
  end: string;
}

const dayMs = 24 * 60 * 60 * 1000;
const clockTime = /^(?:[01]\d|2[0-3]):[0-5]\d$/;
const wallTime = /^\d{4}-\d{2}-\d{2}T(?:[01]\d|2[0-3]):[0-5]\d$/;

export function validDutySchedule(value: unknown): value is DutySchedule {
  const schedule = value as DutySchedule | null;
  return typeof schedule?.start === "string" && typeof schedule.end === "string"
    && clockTime.test(schedule.start) && clockTime.test(schedule.end) && schedule.start !== schedule.end;
}

export function dutyInputValue(value: string | number): string {
  const instant = new Date(value);
  if (!Number.isFinite(instant.getTime())) return "";
  const time = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Kolkata", hour: "2-digit", minute: "2-digit", hourCycle: "h23",
  }).format(instant);
  return `${orderBusinessDate(instant)}T${time}`;
}

export function dutyInputInstant(value: string): string | undefined {
  if (!wallTime.test(value)) return;
  const instant = new Date(`${value}:00+05:30`);
  if (dutyInputValue(instant.getTime()) === value) return instant.toISOString();
}

export function scheduledDuty(value: string, schedule: DutySchedule | undefined) {
  if (!validDutySchedule(schedule)) return {};
  const local = dutyInputValue(value);
  const day = local.slice(0, 10);
  const overnight = schedule.end < schedule.start;
  const startDay = overnight && local.slice(11) < schedule.end
    ? orderBusinessDate(new Date(Date.parse(value) - dayMs)) : day;
  const scheduledStartTime = dutyInputInstant(`${startDay}T${schedule.start}`)!;
  const end = Date.parse(dutyInputInstant(`${startDay}T${schedule.end}`)!);
  return { scheduledStartTime, scheduledEndTime: new Date(end + (overnight ? dayMs : 0)).toISOString() };
}

export function dutyHours(shift: Shift, lower = -Infinity, upper = Infinity) {
  const clockIn = Date.parse(shift.startTime);
  const start = Math.max(clockIn, lower);
  const end = Math.min(Date.parse(shift.endTime || ""), upper);
  if (!(end > start)) return { total: 0, regular: 0, overtime: 0, scheduled: false };
  const plannedStart = Date.parse(shift.scheduledStartTime || "");
  const plannedEnd = Date.parse(shift.scheduledEndTime || "");
  const scheduled = plannedEnd > plannedStart;
  const total = end - start;
  // Apply the makeup time once to the full shift, even when reporting only one month.
  const regularEnd = plannedEnd + Math.max(0, clockIn - plannedStart);
  const regular = scheduled ? Math.max(0, Math.min(end, regularEnd) - Math.max(start, plannedStart)) : total;
  return { total, regular, overtime: total - regular, scheduled };
}

export function monthlyAttendance(shifts: Shift[], staff: StaffMember[], month: string) {
  const from = Date.parse(`${month}-01T00:00:00+05:30`);
  if (!Number.isFinite(from)) return [];
  const nextMonth = new Date(`${month}-01T00:00:00Z`);
  nextMonth.setUTCMonth(nextMonth.getUTCMonth() + 1);
  const to = Date.parse(`${nextMonth.toISOString().slice(0, 10)}T00:00:00+05:30`);
  const rows = new Map(staff.map(member => [member.id, {
    id: member.id, name: member.name, days: new Set<string>(), total: 0, overtime: 0, open: 0,
  }]));
  for (const shift of shifts) {
    const start = Date.parse(shift.startTime);
    const end = Date.parse(shift.endTime || "");
    if (!(start < to) || (Number.isFinite(end) ? (end < from || (end === from && start < from)) : start < from)) continue;
    const row = rows.get(shift.staffId) || {
      id: shift.staffId, name: shift.staffName, days: new Set<string>(), total: 0, overtime: 0, open: 0,
    };
    rows.set(shift.staffId, row);
    if (!Number.isFinite(end)) {
      row.open++;
      row.days.add(orderBusinessDate(new Date(start)));
      continue;
    }
    if (end === start && start >= from) row.days.add(orderBusinessDate(new Date(start)));
    const hours = dutyHours(shift, from, to);
    row.total += hours.total;
    row.overtime += hours.overtime;
    for (let time = Math.max(start, from); time < Math.min(end, to);) {
      const day = orderBusinessDate(new Date(time));
      row.days.add(day);
      time = Date.parse(`${day}T00:00:00+05:30`) + dayMs;
    }
  }
  return [...rows.values()].sort((a, b) => a.name.localeCompare(b.name));
}
