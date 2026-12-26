import {planFor, fixedPermissions, type PlanId} from '../../../shared/planCatalog';
import {isActiveStaff} from '../../../src/features/shared/staffStatus';

// Existing custom designations retain their stored permissions for an upgrade.
// Lower plans expose only the intersection with their fixed role.
export function loginPermissions(staff:any,plan: PlanId) {
  if (staff.role==='Owner'||plan==='enterprise') return staff.permissions || [];
  const allowed = fixedPermissions(staff.role,plan!=='free');
  return (staff.permissions || []).filter((p:string)=>allowed.includes(p) || p==='orders');
}
export function hasSeat(staff:any, roster:any[],plan:PlanId) {
  if (staff.role==='Owner') return true;
  const rank=(role:string)=>role==='Cashier'?0:role==='Manager'?1:2;
  return roster.filter(s=>s.role!=='Owner' && isActiveStaff(s))
    .sort((a,b)=>rank(a.role)-rank(b.role) || a.id.localeCompare(b.id))
    .slice(0,planFor(plan).staffCount).some(s=>s.id===staff.id);
}
export function requiredUpgrade(path:string,plan:PlanId) {
  const route=path.toLowerCase().replace(/^\/api\//,'/').replace(/\/+$/,'');
  const f=planFor(plan).features;
  if (!f.shifts && /^\/(shifts|duty-schedules)(\/|$)/.test(route)) return 'Business Elite';
  if (!f.loyalty && /^\/customers\/[^/]+\/points$/.test(route)) return 'Business Elite';
  if (!f.aiCopilot && route==='/reports/generate') return 'Business Elite';
  if (!f.basicReports && /^\/(reports|customers|ingredients|recipes|purchases|inventory-movements|orders\/audit-discount)(\/|$)/.test(route)) return 'Growth Pro';
}
export function customerView(customer:any,plan:PlanId) {
  if(!customer || plan==='enterprise') return customer;
  const {loyaltyPoints,...profile}=customer;
  return profile;
}
export function syncView(state:any,plan:PlanId) {
  if(!state) return state;
  const features=planFor(plan).features;
  if(!features.shifts) delete state.shifts;
  if(!features.advancedInventory) {
    delete state.recipes;
    delete state.ingredients;
    delete state.purchases;
    delete state.customers;
  } else if(state.customers) state.customers=state.customers.map((c:any)=>customerView(c,plan));
  if(state.staffList) state.staffList=state.staffList.map((s:any)=>({...s,permissions:loginPermissions(s,plan)}));
  return {...state, plan};
}
