import React from 'react';
import { PLAN_LIMITS, type PlanId } from '../../../../shared/planCatalog';
import {
  dayMs,
  dayStart,
  indiaDay,
} from '../../../../shared/subscriptionAdmin';
const format = (time: number, clock = true) =>
  new Date(time).toLocaleString('en-IN', {
    timeZone: 'Asia/Kolkata',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    ...(clock ? { hour: 'numeric', minute: '2-digit' } : {}),
  });
export function PlanValidity({
  sub,
  now,
}: {
  sub: {
    plan: PlanId;
    trialEndsAt?: string;
    paidUntil?: string;
    accessStartedAt?: string;
    cycleStart: string;
    cycleEnd: string;
  };
  now: number;
}) {
  const trial = !!sub.trialEndsAt;
  const expiry = Date.parse(
    sub.trialEndsAt || (sub.plan === 'free' ? '' : sub.paidUntil || ''),
  );
  const start = Date.parse(
    sub.accessStartedAt || (trial ? sub.cycleStart : ''),
  );
  const midnight =
    Number.isFinite(expiry) && dayStart(indiaDay(expiry)) === expiry;
  const days = Math.max(0, Math.ceil((expiry - now) / dayMs));
  return (
    <>
      <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-emerald-950">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <strong className="text-lg">
            {PLAN_LIMITS[sub.plan]?.label}
            {trial ? ' · Trial' : ''}
          </strong>
          {Number.isFinite(days) && (
            <span className="rounded-full bg-emerald-800 px-3 py-1 font-semibold text-white">
              {days} {days === 1 ? 'day' : 'days'} remaining
            </span>
          )}
        </div>
        <dl className="mt-3 grid gap-2 sm:grid-cols-2">
          {Number.isFinite(start) && (
            <div>
              <dt>Access started</dt>
              <dd className="font-semibold">{format(start)} IST</dd>
            </div>
          )}
          <div>
            <dt>Valid until</dt>
            <dd className="font-semibold">
              {sub.plan === 'free'
                ? 'No expiry'
                : Number.isFinite(expiry)
                  ? midnight
                    ? format(expiry - 1, false) + ' · End of day IST'
                    : format(expiry) + ' IST'
                  : 'Unavailable'}
            </dd>
          </div>
        </dl>
        <p className="mt-3 text-xs">Last synced {format(now)} IST</p>
      </div>
      <h3 className="font-semibold">
        {trial ? 'Trial order allowance' : '30-day order cycle'}
      </h3>
      <p>
        {format(Date.parse(sub.cycleStart))} –{' '}
        {format(Date.parse(sub.cycleEnd))} IST
      </p>
      {!trial && (
        <p className="text-xs">
          This period tracks order usage only. It does not extend plan validity.
        </p>
      )}
    </>
  );
}
