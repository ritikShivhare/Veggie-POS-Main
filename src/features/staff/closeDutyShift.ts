import { Shift } from "../shared/types";
import { ApiClient } from "../shared/services/api";
import { offlineRepository } from "../shared/services/offline";

export async function closeDutyShift(tenantId: string, shift: Shift, cashCount?: {physicalCashCount:number; managerPin?:string}) {
  const headers = {"x-tenant-id":tenantId, "Content-Type":"application/json"};
  const uri = `/api/shifts/${encodeURIComponent(shift.id)}/${cashCount ? "close-blind" : "end"}`;
  const submit = () => ApiClient.authenticatedFetch(uri, {method:"POST", headers, body:JSON.stringify(cashCount || {})});
  let response = await submit();
  let result = await response.json();
  if (response.status === 404 || result.error === "SHIFT_ALREADY_CLOSED") {
    const snapshot = await ApiClient.authenticatedFetch("/api/shifts", {headers});
    const state = await snapshot.json();
    if (!snapshot.ok || !Array.isArray(state.data)) throw new Error("Could not refresh duty logs. Retry clock-out.");
    await offlineRepository.saveShifts(tenantId, state.data);
    const saved = state.data.find((s:Shift) => s.id === shift.id);
    if (saved?.status === "Completed") {
      result = {success:true, shift:saved};
    } else {
      window.dispatchEvent(new CustomEvent("veggiepos_realtime_event", {detail:{tenantId, entityType:"shift"}}));
      const start = (await offlineRepository.getAllOutbox(tenantId)).find(q => q.entityType === "shift" && q.entityId === shift.id && q.endpoint === "/api/shifts");
      if (!start) throw new Error("Duty logs refreshed. Check the current shift before clocking out.");
      const started = await ApiClient.authenticatedFetch(start.endpoint, {method:"POST", headers:{...headers,"Idempotency-Key":start.idempotencyKey}, body:JSON.stringify(start.payload)});
      if (!started.ok) throw new Error("Could not sync the clock-in. Refresh duty logs and retry.");
      response = await submit();
      result = await response.json();
    }
  }
  if (result.requireManagerOverride) return result;
  if (!result.success || !result.shift) throw new Error(result.message || result.error || "Could not end the shift.");
  await offlineRepository.applyShiftClosure(tenantId, [result.shift]);
  return result;
}
