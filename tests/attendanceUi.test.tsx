// @vitest-environment jsdom
import React, { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";
import DutyLogs from "../src/features/staff/components/DutyLogs";
import type { Shift, StaffMember } from "../src/features/shared/types";
import { dutyInputValue } from "../shared/attendance";

vi.mock("../src/features/shared/services/api", () => ({
  ApiClient: {authenticatedFetch: async () => ({ok:true,json:async () => ({success:true,data:{}})})},
}));
vi.mock("../src/features/shared/services/offline", () => ({offlineRepository:{}}));

it("shows removed staff in history, exposes the correct team actions, and includes historical hours in the summary", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const container = document.createElement("div");
  document.body.append(container);
  const root = createRoot(container);
  const month = dutyInputValue(Date.now()).slice(0, 7);
  const staff: StaffMember[] = [{id:"active",name:"Ravi",role:"Waiter",permissions:[],pin:""}];
  const previous: Shift = {
    id:"closed", staffId:"former", staffName:"Neha", role:"Waiter", status:"Completed",
    startTime:`${month}-01T05:00:00Z`, endTime:`${month}-01T14:00:00Z`,
    scheduledStartTime:`${month}-01T04:30:00Z`, scheduledEndTime:`${month}-01T12:30:00Z`,
  };
  const open: Shift = {...previous,id:"open",staffId:"active",staffName:"Ravi",endTime:undefined,status:"Active"};
  const onEnd = vi.fn();
  const props = {shifts:[open,previous], staff, tenantId:"test", isOwner:true, canEndTeamShifts:true, onEnd, closing:false, notice:null};
  try {
    await act(async () => root.render(<DutyLogs {...props} mode="logs" />));
    const [current, history] = [...container.querySelectorAll("article")];
    expect(history.textContent).toContain("Removed / Inactive");
    expect(history.textContent).toContain("Regular 8h 0m · Overtime 1h 0m");
    expect(history.textContent).not.toContain("End Shift");
    const end = [...current.querySelectorAll("button")].find(button => button.textContent === "End Shift")!;
    await act(async () => end.click());
    expect(onEnd).toHaveBeenCalledWith(open);
    const edit = [...history.querySelectorAll("button")].find(button => button.textContent === "Edit Duty Log")!;
    await act(async () => edit.click());
    expect(container.querySelector('[role="dialog"]')?.textContent).toContain("Edit Duty Log · Neha");
    await act(async () => root.render(<DutyLogs {...props} mode="summary" />));
    expect(container.querySelector("tbody tr:first-child th")?.textContent).toBe("Ravi");
    const former = [...container.querySelectorAll("tbody tr")].find(row => row.textContent?.includes("Neha"));
    expect([...former!.querySelectorAll("td")].map(cell => cell.textContent)).toEqual(["1","9h 0m","1h 0m","0"]);
  } finally {
    await act(async () => root.unmount());
    container.remove();
    vi.unstubAllGlobals();
  }
});
