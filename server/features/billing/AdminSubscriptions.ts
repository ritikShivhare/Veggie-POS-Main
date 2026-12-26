import {published} from './Catalog';
import { Database } from '../shared/database';
import type { TenantSubscription } from '../shared/subscription';
import {
  applyTerm,
  freezeToFree,
  getSubscription,
  saveSubscription,
  subscriptionUsage,
} from './SubscriptionLifecycle';
import { PLAN_LIMITS } from '../../../shared/planCatalog';
import { isCurrency } from '../../../shared/decimal';
import {
  dayMs,
  dayStart,
  indiaDay,
  paymentMethods,
  validDay,
  type AdminChange,
  type ChangeRecord,
} from '../../../shared/subscriptionAdmin';

const historyKey = 'subscription_admin_history_v1';
const db = () => Database.getInstance();
const fail = (message: string, status = 400) => Object.assign(new Error(message), { status });
export function revision(sub: TenantSubscription) {
  return JSON.stringify([
    sub.adminRevision,
    sub.plan,
    sub.status,
    sub.paidUntil,
    sub.trialEndsAt,
    sub.financialReview,
    sub.reviewRequired,
    sub.scheduledPlan?.start,
    sub.scheduledPlan?.blocked,
  ]);
}
export async function history(id: string) {
  return (await db().getObject<ChangeRecord[]>(id, historyKey)) || [];
}

export async function updateSubscription(input: AdminChange, actor: string) {
  const { tenantId: id, plan, from, until, trial, requestId, reason, payment } = input;
  if (
    typeof requestId !== 'string' ||
    !/^[a-zA-Z0-9_-]{12,100}$/.test(requestId) ||
    typeof reason !== 'string' ||
    reason.trim().length < 5 ||
    reason.length > 500 ||
    typeof plan !== 'string' ||
    !Object.hasOwn(PLAN_LIMITS, plan) ||
    typeof trial !== 'boolean'
  )
    throw fail('Choose a valid plan and enter a reason (5–500 characters).');
  return db().runTransaction(id, async () => {
    const records = await history(id);
    const previous = records.find((r) => r.id === requestId);
    if (previous) {
      if (
        previous.actor !== actor ||
        previous.reason !== reason.trim() ||
        previous.change.plan !== plan ||
        previous.change.from !== from ||
        previous.change.until !== until ||
        previous.change.trial !== trial ||
        Boolean(input.cancelSchedule) !== (previous.action === 'Schedule cancelled') ||
        previous.payment?.reference !== payment?.reference ||
        previous.payment?.amount !== payment?.amount ||
        previous.payment?.method !== payment?.method
      )
        throw fail('Request already used. Refresh and review.', 409);
      return { record: previous, replayed: true };
    }
    const sub = await getSubscription(id);
    if (revision(sub) !== input.revision)
      throw fail('Subscription changed. Refresh and review the new terms.', 409);
    const now = Date.now();
    let next: TenantSubscription;
    let action: string;
    if (input.cancelSchedule === true) {
      if (!sub.scheduledPlan || payment || trial || from !== '' || until !== '' || plan !== sub.plan)
        throw fail('No matching schedule to cancel.');
      next = { ...sub, scheduledPlan: undefined };
      action = 'Schedule cancelled';
    } else {
      if (sub.financialReview || sub.reviewRequired)
        throw fail('Resolve the pending review under Restaurants first.', 409);
      if (sub.scheduledPlan) throw fail('Cancel the existing schedule before replacing it.', 409);
      const links =
        (await db().getObject<Record<string, { status: string; expiresAt: string }>>(id, 'cashfree_links')) ||
        {};
      if (
        Object.values(links).some(
          (l) =>
            ['CREATING', 'CANCEL_PENDING'].includes(l.status) ||
            (l.status === 'ACTIVE' && Date.parse(l.expiresAt) > now),
        )
      )
        throw fail('Reconcile the open Cashfree checkout first.', 409);
      if (!validDay(from) || from < indiaDay(now)) throw fail('Start today or later (IST).');
      const start = Math.max(now, dayStart(from));
      const { staffCount } = await subscriptionUsage(id, sub);
      if (staffCount > (plan===sub.plan?sub.limits:(await published()).plans[plan]).staffCount)
        throw fail('Active staff exceed the new plan limit. Review staff first.', 409);
      if (plan === 'free') {
        if (trial || payment || until !== '' || from !== indiaDay(now) || sub.plan === 'free')
          throw fail('Free Starter starts today with no payment or expiry.');
        next = {
          ...(await freezeToFree(id, sub, now, Boolean(sub.trialEndsAt))),
          paidUntil: undefined,
          lastPaidPlan: undefined,
          expiredAt: undefined,
        };
        action = 'Moved to Free Starter';
      } else {
        if (!validDay(until) || until < from || until > '9999-12-30')
          throw fail('Choose a valid end date on or after the start.');
        const end = dayStart(until) + dayMs;
        if (trial) {
          if (
            payment ||
            plan !== sub.plan ||
            !sub.trialEndsAt ||
            from !== indiaDay(now) ||
            end <= Date.parse(sub.trialEndsAt)
          )
            throw fail('Only an active trial may be extended. Choose a later end date.');
          next = { ...sub, trialEndsAt: new Date(end).toISOString(), cycleEnd: new Date(end).toISOString() };
          action = 'Trial extended';
        } else if (start > now) {
          next = {
            ...sub,
            scheduledPlan: { plan, start: new Date(start).toISOString(), end: new Date(end).toISOString() },
          };
          action = 'Plan scheduled';
        } else {
          next = applyTerm(sub, plan, start, end);
          action = sub.plan === plan && !sub.trialEndsAt ? 'Validity updated' : 'Plan changed';
        }
      }
    }
    const record: ChangeRecord = {
      id: requestId,
      at: new Date(now).toISOString(),
      actor,
      action,
      reason: reason.trim(),
      previous: sub.plan,
      previousEnd: sub.trialEndsAt || sub.paidUntil,
      change: { plan, from, until, trial },
    };
    if (payment !== undefined) {
      if (
        !payment ||
        !paymentMethods.includes(payment.method) ||
        typeof payment.amount !== 'number' ||
        !isCurrency(payment.amount) ||
        payment.amount <= 0 ||
        payment.amount > 99999999 ||
        typeof payment.reference !== 'string' ||
        !/^[A-Za-z0-9][A-Za-z0-9._/-]{2,99}$/.test(payment.reference)
      )
        throw fail('Enter a positive INR amount and a transaction or receipt ID (3–100 characters).');
      if (records.some((r) => r.payment?.reference.toLowerCase() === payment.reference.toLowerCase()))
        throw fail('This transaction ID is already recorded for this restaurant.', 409);
      record.payment = { amount: payment.amount, method: payment.method, reference: payment.reference };
    }
    await saveSubscription(id, { ...next, adminRevision: requestId });
    await db().saveObject(id, historyKey, [record, ...records]);
    return { record, replayed: false };
  });
}
