import type { Plan } from "../../../../shared/planCatalog";
import { ApiClient } from "./api";

export function canBillOffline(limits?:Plan) {
  return !!limits?.features.offlineBilling &&
    (!limits.offlineUntil || Date.now() < Date.parse(limits.offlineUntil));
}

// Only gate new sales. Existing outbox entries must drain even after a downgrade.
export async function requireBillingAccess(tenantId: string, limits?: Plan) {
  if (canBillOffline(limits)) return;

  const message = "Internet required for this plan. Reconnect before taking an order or payment.";
  if (!navigator.onLine) throw new Error(message);
  // navigator.onLine can be true even when the server is unreachable.
  try {
    const response = await ApiClient.authenticatedFetch("/api/billing/online-check", {
      headers: { "x-tenant-id": tenantId },
      cache: "no-store",
      signal: AbortSignal.timeout(10000),
    });
    if (response.ok && (await response.json()).tenantId === tenantId) return;
  } catch { /* Never enqueue a new sale on an unverified online-only terminal. */ }
  throw new Error("Cannot verify online billing. Check your connection and session before collecting payment.");
}
