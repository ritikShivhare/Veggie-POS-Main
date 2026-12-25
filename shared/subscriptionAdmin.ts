import type { PlanId } from './planCatalog';

export const extensionDays = [7, 15, 30, 90, 365];
export const paymentMethods = ['Cash', 'UPI', 'Bank transfer', 'Card'];
export type ManualReceipt = { method: string; amount: number; reference: string };
export type PlanChange = {
  plan: PlanId;
  from: string;
  until: string;
  trial: boolean;
};
export type AdminChange = PlanChange & {
  tenantId: string;
  requestId: string;
  revision: string;
  reason: string;
  payment?: ManualReceipt;
  cancelSchedule?: boolean;
};
export type ChangeRecord = {
  id: string;
  at: string;
  actor: string;
  action: string;
  reason: string;
  previous: PlanId;
  previousEnd?: string;
  change: PlanChange;
  payment?: ManualReceipt;
};
export const dayMs = 86400000;
export function indiaDay(time = Date.now()) {
  return new Date(time + 19800000).toISOString().slice(0, 10);
}
export function dayStart(day: string) {
  return Date.parse(day + 'T00:00:00+05:30');
}
export function validDay(day: string) {
  return (
    typeof day === 'string' &&
    /^\d{4}-\d\d-\d\d$/.test(day) &&
    Number.isFinite(dayStart(day)) &&
    indiaDay(dayStart(day)) === day
  );
}
export function lastDay(end?: string) {
  return end && Number.isFinite(Date.parse(end)) ? indiaDay(Date.parse(end) - 1) : '';
}
