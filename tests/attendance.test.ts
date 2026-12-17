import { describe, expect, it } from "vitest";
import type { Shift } from "../src/features/shared/types";
import { dutyHours, dutyInputInstant, monthlyAttendance, scheduledDuty } from "../shared/attendance";

const hour = 3600000;
const duty = (id: string, start: string, end: string, schedule?: {start: string; end: string}): Shift => {
  const startTime = dutyInputInstant(start)!;
  return {
    id, staffId: "ravi", staffName: "Ravi", role: "Waiter",
    status: "Completed", startTime, endTime: dutyInputInstant(end), ...scheduledDuty(startTime, schedule),
  };
};

describe("attendance calculations (India time)", () => {
  it("fills the late arrival gap before counting overtime", () => {
    const shift = duty("one", "2026-01-01T10:30", "2026-01-01T19:30", {start:"10:00",end:"18:00"});
    expect(dutyHours(shift)).toEqual({total:9*hour,regular:8*hour,overtime:hour,scheduled:true});
  });

  it("uses the previous schedule day for an after-midnight arrival on an overnight shift", () => {
    const shift = duty("night", "2026-02-01T01:00", "2026-02-01T07:00", {start:"22:00",end:"06:00"});
    expect(shift.scheduledStartTime).toBe(dutyInputInstant("2026-01-31T22:00"));
    expect(dutyHours(shift)).toEqual({total:6*hour, regular:6*hour, overtime:0, scheduled:true});
  });

  it("splits overnight hours at the month boundary and counts each attendance date once", () => {
    const shift = duty("night", "2026-01-31T23:00", "2026-02-01T07:00", {start:"22:00",end:"06:00"});
    const second = duty("second", "2026-02-01T15:00", "2026-02-01T17:00");
    expect(monthlyAttendance([shift,second], [], "2026-01")[0]).toMatchObject({days:new Set(["2026-01-31"]),total:hour,overtime:0});
    expect(monthlyAttendance([shift,second], [], "2026-02")[0]).toMatchObject({days:new Set(["2026-02-01"]),total:9*hour,overtime:0});
  });

  it("attributes overtime to the next month if makeup time crosses midnight", () => {
    const shift = duty("cross-month", "2026-01-31T16:45", "2026-02-01T01:00", {start:"16:00",end:"00:00"});
    expect(dutyHours(shift)).toMatchObject({regular:8*hour,overtime:0.25*hour});
    expect(monthlyAttendance([shift], [], "2026-01")[0]).toMatchObject({total:7.25*hour,overtime:0});
    expect(monthlyAttendance([shift], [], "2026-02")[0]).toMatchObject({total:hour,overtime:0.25*hour});
  });

  it("counts no overtime when time after schedule end only partly covers the late arrival", () => {
    const shift = duty("partial", "2026-01-05T11:00", "2026-01-05T18:30", {start:"10:00",end:"18:00"});
    expect(dutyHours(shift)).toMatchObject({regular:7.5*hour,overtime:0});
  });

  it("leaves missing clock-outs out of payroll hours and does not invent overtime without a schedule", () => {
    const closed = duty("closed", "2026-01-05T10:00", "2026-01-05T18:00");
    const open = {...closed, id:"open", status:"Active" as const, endTime:undefined};
    expect(monthlyAttendance([closed,open], [], "2026-01")[0]).toMatchObject({total:8*hour,overtime:0,open:1});
    expect(dutyInputInstant("2026-02-30T10:00")).toBeUndefined();
  });
});
