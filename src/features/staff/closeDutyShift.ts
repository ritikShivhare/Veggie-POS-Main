import type { Shift } from "../shared/types";
import { ApiClient } from "../shared/services/api";
import { offlineRepository } from "../shared/services/offline";

export async function closeDutyShift(tenantId: string, shift: Shift, cashCount?: {physicalCashCount: number; managerPin?: string}) {
  const headers = {"x-tenant-id": tenantId, "Content-Type": "application/json"};
  const submit = async (id: string) => {
    const response = await ApiClient.authenticatedFetch(
      `/api/shifts/${encodeURIComponent(id)}/${cashCount ? "close-blind" : "end"}`,
      {method: "POST", headers, body: JSON.stringify(cashCount || {})},
    );
    return {id, status: response.status, data: await response.json()};
  };

  let result = await submit(shift.id);
  if (result.status === 404 || result.data.error === "SHIFT_ALREADY_CLOSED") {
    // Capture the pending clock-in before the snapshot reconciles its local ID.
    const pending = (await offlineRepository.getAllOutbox(tenantId)).find(item =>
      item.entityType === "shift" && item.entityId === shift.id && item.endpoint === "/api/shifts"
      && !["SYNCED", "completed"].includes(item.status),
    );
    const snapshot = await ApiClient.authenticatedFetch("/api/shifts", {headers});
    const state = await snapshot.json();
    if (!snapshot.ok || !Array.isArray(state.data)) throw new Error("Could not refresh duty logs. Retry clock-out.");
    const records: Shift[] = state.data;
    await offlineRepository.saveShifts(tenantId, records);
    window.dispatchEvent(new CustomEvent("veggiepos_realtime_event", {detail: {tenantId, entityType: "shift"}}));

    const saved = records.find(item => item.id === shift.id && item.staffId === shift.staffId);
    if (saved?.status === "Completed" && saved.endTime) {
      result = {id: saved.id, status: 200, data: {success: true, shift: saved}};
    } else if (saved) {
      result = await submit(saved.id);
    } else if (pending && pending.payload.staffId === shift.staffId) {
      const previousActive = records.find(item => item.staffId === shift.staffId && item.status === "Active"
        && !item.endTime && Date.parse(item.startTime) <= Date.parse(shift.startTime));
      if (previousActive) {
        result = await submit(previousActive.id);
      } else if ((await offlineRepository.getAllOutbox(tenantId)).some(item => item.id === pending.id)) {
        // An actual offline clock-in must reach the server before it can be closed.
        const started = await ApiClient.authenticatedFetch(pending.endpoint, {
          method: "POST", headers: {...headers, "Idempotency-Key": pending.idempotencyKey},
          body: JSON.stringify(pending.payload),
        });
        const start = await started.json();
        if (started.ok && start.data?.id === shift.id) {
          result = await submit(shift.id);
        } else if (start.error === "ACTIVE_SHIFT_EXISTS" && start.shift?.staffId === shift.staffId
          && Date.parse(start.shift.startTime) <= Date.parse(shift.startTime)) {
          result = await submit(start.shift.id);
        }
      } else {
        result = await submit(shift.id);
      }
    }
    if (result.status === 404) throw new Error("Duty logs refreshed. Check the current shift before clocking out.");
  }
  if (result.data.requireManagerOverride) return {...result.data, shiftId: result.id};
  if (!result.data.success || !result.data.shift) throw new Error(result.data.message || result.data.error || "Could not end the shift.");
  await offlineRepository.applyShiftClosure(tenantId, [result.data.shift]);
  return result.data;
}
