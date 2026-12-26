import { fixedPermissions } from "../../../shared/planCatalog";
import { isActiveStaff } from "../../../src/features/shared/staffStatus";

// Existing custom designations retain their stored permissions for an upgrade.
// Lower plans expose only the intersection with their fixed role.
export function loginPermissions(staff: any, plan: any) {
  if (staff.role === "Owner" || plan.limits.features.staffManagement)
    return staff.permissions || [];
  const allowed = fixedPermissions(
    staff.role,
    plan.limits.features.advancedInventory,
  );
  return (staff.permissions || []).filter(
    (p: string) => allowed.includes(p) || p === "orders",
  );
}
export function hasSeat(staff: any, roster: any[], plan: any) {
  if (staff.role === "Owner") return true;
  const rank = (role: string) =>
    role === "Cashier" ? 0 : role === "Manager" ? 1 : 2;
  return roster
    .filter((s) => s.role !== "Owner" && isActiveStaff(s))
    .sort((a, b) => rank(a.role) - rank(b.role) || a.id.localeCompare(b.id))
    .slice(0, plan.limits.staffCount)
    .some((s) => s.id === staff.id);
}
export function requiredUpgrade(path: string, plan: any) {
  const route = path
    .toLowerCase()
    .replace(/^\/api\//, "/")
    .replace(/\/+$/, "");
  const f = plan.limits.features;
  if (!f.shifts && /^\/(shifts|duty-schedules)(\/|$)/.test(route))
    return "Business Elite";
  if (!f.loyalty && /^\/customers\/[^/]+\/points$/.test(route))
    return "Business Elite";
  if (!f.aiCopilot && route === "/reports/generate") return "Business Elite";
  const group = route.split("/")[1];
  if (
    (group === "reports" && !f.basicReports) ||
    (group === "customers" && !f.crm) ||
    (["ingredients", "purchases", "inventory-movements"].includes(group) &&
      !f.advancedInventory) ||
    (group === "recipes" && !f.recipes) ||
    (route === "/orders/audit-discount" && !f.discounts)
  )
    return "An enabled plan feature";
}
export function customerView(customer: any, plan: any) {
  if (!customer || plan.limits.features.loyalty) return customer;
  const { loyaltyPoints, ...profile } = customer;
  return profile;
}
export function syncView(state: any, plan: any) {
  if (!state) return state;
  const features = plan.limits.features;
  if (!features.shifts) delete state.shifts;
  if (!features.advancedInventory) {
    delete state.recipes;
    delete state.ingredients;
    delete state.purchases;
  }
  if (!features.recipes) delete state.recipes;
  if (!features.crm) delete state.customers;
  else if (state.customers)
    state.customers = state.customers.map((c: any) => customerView(c, plan));
  if (state.staffList)
    state.staffList = state.staffList.map((s: any) => ({
      ...s,
      permissions: loginPermissions(s, plan),
    }));
  const offlineUntil = plan.plan === "free" ? undefined : plan.trialEndsAt || plan.paidUntil;
  return { ...state, plan: plan.plan, limits: { ...plan.limits, offlineUntil } };
}
