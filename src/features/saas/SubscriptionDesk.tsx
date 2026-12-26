import {Offers} from "./PricingStudio";
import React, { useState, useEffect } from 'react';
import {
  Store,
  CheckCircle2,
  FlaskConical,
  AlertCircle,
  RefreshCw,
  Search,
  Pencil,
  History,
  ArrowRight,
  Check,
} from 'lucide-react';
import { Dialog } from '../shared/components/ui/Dialog';
import type { RestaurantTenant } from '../shared/types';
import { PLAN_LIMITS, type PlanId } from '../../../shared/planCatalog';
import {
  lastDay,
  indiaDay,
  dayMs,
  dayStart,
  extensionDays,
  paymentMethods,
  type ChangeRecord,
  type AdminChange,
} from '../../../shared/subscriptionAdmin';
import type { TenantSubscription } from '../../../server/features/shared/subscription';

type StoreRow = RestaurantTenant & { subscription?: TenantSubscription; subscriptionRevision?: string };
type Props = {
  tenants: StoreRow[];
  session?: string | null;
  loading: boolean;
  refresh: () => Promise<void>;
  error: string | null;
};
const plans = Object.keys(PLAN_LIMITS) as PlanId[];
const field =
  'w-full min-w-0 rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm font-normal text-slate-900 focus:outline-2 focus:outline-teal-600';
const secondary =
  'inline-flex items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-semibold hover:bg-slate-50 disabled:opacity-50';
const primary =
  'inline-flex items-center justify-center gap-2 rounded-xl bg-teal-800 px-4 py-2.5 font-bold text-white hover:bg-teal-900 disabled:opacity-50';
const drawer = 'm-0! ml-auto! h-dvh! max-h-dvh! w-full! max-w-xl! rounded-none! text-sm text-slate-900!';
const fmt = (day: string) =>
  day
    ? new Date(dayStart(day)).toLocaleDateString('en-GB', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
        timeZone: 'Asia/Kolkata',
      })
    : 'No expiry';
const rupees = (n: number) => '₹' + n.toLocaleString('en-IN');
const planName = (p?: PlanId) => (p ? PLAN_LIMITS[p]?.label : '—');
function status(t: StoreRow) {
  const s = t.subscription;
  if (!s) return 'Unavailable';
  if (s.financialReview || s.reviewRequired || s.scheduledPlan?.blocked) return 'Review';
  if (s.trialEndsAt) return 'On trial';
  if (s.plan === 'free' && (s.expiredAt || (s.paidUntil && Date.parse(s.paidUntil) <= Date.now())))
    return 'Expired';
  return s.status === 'active' ? 'Active' : s.status;
}
function title(t: StoreRow) {
  return (
    <div className="flex items-center gap-3">
      <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-teal-100 text-sm font-bold text-teal-900">
        {t.name
          .split(/\s+/)
          .slice(0, 2)
          .map((w) => w[0])
          .join('')
          .toUpperCase()}
      </span>
      <div className="min-w-0">
        <div className="font-bold break-words">{t.name}</div>
        <div className="text-xs text-slate-500 break-all">{t.tenantId}</div>
      </div>
    </div>
  );
}
const headers = (session: string) => ({
  'Content-Type': 'application/json',
  'x-session-id': session,
  'x-tenant-id': 'saas-admin',
});
export function SubscriptionDesk({ tenants, session, loading, refresh, error }: Props) {
  const [q, search] = useState(''),
    [plan, filter] = useState(''),
    [state, select] = useState(''),
    [page, setPage] = useState(0);
  const [panel, open] = useState<{ row: StoreRow; history: boolean }>();
  const [notice, setNotice] = useState('');
  const rows = tenants.filter(
    (t) =>
      (!plan || t.plan === plan) &&
      (!state || status(t) === state) &&
      (t.name + ' ' + t.tenantId).toLowerCase().includes(q.trim().toLowerCase()),
  );
  const index = Math.min(page, Math.max(0, Math.ceil(rows.length / 10) - 1));
  const cards = [
    { label: 'Total restaurants', icon: Store, color: 'bg-slate-100 text-slate-800', value: '' },
    { label: 'Active', icon: CheckCircle2, color: 'bg-emerald-100 text-emerald-800', value: 'Active' },
    { label: 'On trial', icon: FlaskConical, color: 'bg-blue-100 text-blue-800', value: 'On trial' },
    { label: 'Expired', icon: AlertCircle, color: 'bg-rose-100 text-rose-800', value: 'Expired' },
  ];
  return (
    <section aria-label="Billing and Subscriptions" className="space-y-5 text-slate-900">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-2xl font-extrabold tracking-tight">Billing &amp; Subscriptions</h2>
        <button className={secondary} disabled={loading} onClick={refresh}>
          <RefreshCw size={16} className={loading ? 'animate-spin' : ''} />
          Refresh
        </button>
      </div>
      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        {cards.map((c) => (
          <button
            key={c.label}
            aria-pressed={state === c.value}
            onClick={() => {
              select(c.value);
              filter('');
              search('');
              setPage(0);
            }}
            className={
              'flex items-center gap-3 rounded-2xl border bg-white p-4 text-left shadow-sm hover:border-teal-600 ' +
              (state === c.value ? 'border-teal-600' : 'border-slate-200')
            }
          >
            <span className={'hidden rounded-xl p-3 sm:block ' + c.color}>
              <c.icon size={23} />
            </span>
            <span>
              <span className="block text-xs font-semibold text-slate-600">{c.label}</span>
              <strong className="text-2xl">
                {c.value ? tenants.filter((t) => status(t) === c.value).length : tenants.length}
              </strong>
            </span>
          </button>
        ))}
      </div>
      {error && (
        <p role="alert" className="text-rose-700">
          {error}
        </p>
      )}
      {notice && (
        <p role="status" className="rounded-xl bg-teal-50 p-3 text-sm text-teal-900">
          {notice}
        </p>
      )}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="grid gap-3 p-4 md:grid-cols-[2fr_1fr_1fr]">
          <div className="relative">
            <Search size={17} className="absolute left-3 top-3 text-slate-500" />
            <input
              aria-label="Search restaurant or ID"
              className={field + ' pl-10!'}
              placeholder="Search restaurant or ID"
              value={q}
              onChange={(e) => {
                search(e.target.value);
                setPage(0);
              }}
            />
          </div>
          <select
            aria-label="Plan filter"
            className={field}
            value={plan}
            onChange={(e) => {
              filter(e.target.value);
              setPage(0);
            }}
          >
            <option value="">All plans</option>
            {plans.map((p) => (
              <option key={p} value={p}>
                {planName(p)}
              </option>
            ))}
          </select>
          <select
            aria-label="Status filter"
            className={field}
            value={state}
            onChange={(e) => {
              select(e.target.value);
              setPage(0);
            }}
          >
            <option value="">All statuses</option>
            {Array.from(new Set(['Active', 'On trial', 'Expired', ...tenants.map(status)])).map((v) => (
              <option key={v}>{v}</option>
            ))}
          </select>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] text-left text-sm">
            <thead className="bg-slate-50 text-xs text-slate-600">
              <tr>
                {['Restaurant', 'Plan', 'Status', 'Valid until', 'Action'].map((h) => (
                  <th className="px-4 py-3" key={h}>
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.slice(index * 10, index * 10 + 10).map((t) => {
                const s = t.subscription,
                  label = status(t);
                const expiry = s?.plan === 'free' ? s.expiredAt : s?.trialEndsAt || s?.paidUntil;
                const remaining = Math.ceil((Date.parse(expiry || '') - Date.now()) / dayMs);
                return (
                  <tr key={t.tenantId} className="border-t border-slate-100 hover:bg-slate-50">
                    <td className="max-w-64 p-4">{title(t)}</td>
                    <td className="p-4">
                      {planName(s?.plan)}
                      <div className="text-xs text-slate-500">
                        {s && <>{rupees((s.limits||PLAN_LIMITS[s.plan]).price)} {s.plan==='free'?'forever':'/ 30 days'} · Unlimited orders · Owner + {t.usage?.staffCount ?? '—'} / {(s.limits||PLAN_LIMITS[s.plan]).staffCount} staff</>}
                      </div>
                      {s?.scheduledPlan && (
                        <div className="text-xs text-teal-800">
                          {s.scheduledPlan.blocked ? 'On hold' : 'Scheduled'} ·{' '}
                          {planName(s.scheduledPlan.plan)} ·{' '}
                          {fmt(indiaDay(Date.parse(s.scheduledPlan.start)))}
                        </div>
                      )}
                    </td>
                    <td className="p-4">
                      <span
                        className={
                          'whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-bold ' +
                          (cards.find((c) => c.value === label)?.color || 'bg-amber-100 text-amber-900')
                        }
                      >
                        {label}
                      </span>
                    </td>
                    <td className="p-4">
                      {expiry ? fmt(lastDay(expiry)) : '—'}
                      {remaining > 0 && (
                        <p className="text-xs font-medium text-emerald-700">
                          {remaining} {remaining === 1 ? 'day' : 'days'} remaining
                        </p>
                      )}
                    </td>
                    <td className="p-4">
                      <div className="flex gap-2">
                        <button
                          className={secondary + ' border-teal-700! text-teal-800 hover:bg-teal-50!'}
                          disabled={!t.subscriptionRevision || !session || loading}
                          onClick={() => {
                            open({ row: t, history: false });
                            setNotice('');
                          }}
                        >
                          <Pencil size={15} />
                          Update
                        </button>
                        <button
                          disabled={!session}
                          className={secondary}
                          aria-label={'History for ' + t.name}
                          title="Subscription history"
                          onClick={() => open({ row: t, history: true })}
                        >
                          <History size={17} />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        {!rows.length && (
          <p className="p-5 text-center text-sm">
            {loading ? 'Loading restaurants…' : 'No matching restaurants.'}
          </p>
        )}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t p-4 text-xs text-slate-600">
          <span>
            {rows.length
              ? 'Showing ' +
                (index * 10 + 1) +
                '–' +
                Math.min(rows.length, index * 10 + 10) +
                ' of ' +
                rows.length
              : '0 restaurants'}{' '}
            · IST
          </span>
          <div className="flex gap-2">
            <button className={secondary} disabled={!index} onClick={() => setPage(index - 1)}>
              Previous
            </button>
            <button
              className={secondary}
              disabled={(index + 1) * 10 >= rows.length}
              onClick={() => setPage(index + 1)}
            >
              Next
            </button>
          </div>
        </div>
      </div>
      {panel &&
        session &&
        (panel.history ? (
          <SubscriptionHistory t={panel.row} session={session} close={() => open(undefined)} />
        ) : (
          <Editor
            t={panel.row}
            session={session}
            close={() => open(undefined)}
            saved={(action) => {
              setNotice(panel.row.name + ' · ' + action);
              open(undefined);
              void refresh();
            }}
          />
        ))}
    </section>
  );
}
type PanelProps = { t: StoreRow; session: string; close: () => void };
function SubscriptionHistory({ t, session, close }: PanelProps) {
  const [events, setEvents] = useState<{ at: string; label: string; detail: string }[]>([]);
  const [records, set] = useState<ChangeRecord[]>(),
    [error, fail] = useState('');
  useEffect(() => {
    const controller = new AbortController();
    fetch('/api/admin/subscription/history?tenantId=' + encodeURIComponent(t.tenantId), {
      headers: headers(session),
      credentials: 'include',
      signal: controller.signal,
    })
      .then(async (res) => {
        const result = await res.json();
        if (!res.ok || !result.success) throw Error('Could not load history.');
        set(result.records);
        setEvents(result.events || []);
      })
      .catch(() => {
        if (!controller.signal.aborted) fail('History unavailable. Reopen to retry.');
      });
    return () => controller.abort();
  }, [session, t.tenantId]);
  return (
    <Dialog open onOpenChange={close} title="Subscription history" className={drawer}>
      {title(t)}
      <p className="my-3 text-slate-500">SaaS Owner updates · IST</p>
      {error ||
        (!records
          ? 'Loading…'
          : !records.length
            ? 'No manual changes recorded.'
            : records.map((r) => (
                <article key={r.id} className="space-y-1 border-t py-4 break-words">
                  <strong>{r.action}</strong>
                  <p className="text-xs text-slate-500">
                    {new Date(r.at).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })} · {r.actor}
                  </p>
                  <p>
                    {planName(r.previous)} → {r.change.trial ? planName(r.change.plan)+' trial' : planName(r.change.plan)}
                  </p>
                  {r.change.from && (
                    <p>
                      {fmt(r.change.from)} – {fmt(r.change.until)}
                    </p>
                  )}
                  {r.previousEnd && <p>Prior expiry · {fmt(lastDay(r.previousEnd))}</p>}
                  <p>{r.reason}</p>
                  {r.payment && (
                    <p className="rounded-lg bg-teal-50 p-2 text-teal-900">
                      {rupees(r.payment.amount)} · {r.payment.method} · {r.payment.reference}
                    </p>
                  )}
                </article>
              )))}
      {events.length > 0 && (
        <div className="mt-5">
          <strong>Cashfree and review history</strong>
          {events.map((entry, i) => (
            <article key={i} className="border-t py-3 break-words">
              <p>{entry.label}</p>
              <p className="text-xs text-slate-600">
                {new Date(entry.at).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })} · {entry.detail}
              </p>
            </article>
          ))}
        </div>
      )}
    </Dialog>
  );
}
function Editor({ t, session, close, saved }: PanelProps & { saved: (action: string) => void }) {
  const offers=React.useContext(Offers);
  const sub = t.subscription!,
    schedule = sub.scheduledPlan,
    today = indiaDay();
  const [plan, choose] = useState(sub.plan),
    [trial, setTrial] = useState(Boolean(sub.trialEndsAt));
  const currentEnd = lastDay(sub.trialEndsAt || sub.paidUntil);
  const [from, start] = useState(today),
    [until, end] = useState(currentEnd >= today ? currentEnd : indiaDay(dayStart(today) + 29 * dayMs));
  const [reason, explain] = useState(''),
    [manual, setManual] = useState(false),
    [method, setMethod] = useState('Cash'),
    [amount, setAmount] = useState(''),
    [reference, setRef] = useState('');
  const [review, setReview] = useState<AdminChange>(),
    [busy, setBusy] = useState(false),
    [error, fail] = useState('');
  const free = plan === 'free';
  const [datesEdited, setDatesEdited] = useState(false);
  const selectPlan = (p: PlanId, asTrial = false) => {
    choose(p);
    setTrial(asTrial);
    setManual(false);
    setAmount('');
    setRef('');
    fail('');
    if (datesEdited) return;
    start(today);
    end(
      asTrial || (p === sub.plan && !sub.trialEndsAt && currentEnd >= today)
        ? currentEnd
        : indiaDay(dayStart(today) + 29 * dayMs),
    );
  };
  function extend(n: number) {
    setDatesEdited(true);
    const anchor =
      (trial || (plan === sub.plan && !sub.trialEndsAt)) && currentEnd >= from
        ? dayStart(currentEnd)
        : dayStart(from) - dayMs;
    if (Number.isFinite(anchor)) end(indiaDay(anchor + n * dayMs));
  }
  function prepare() {
    fail('');
    if (!schedule && (sub.financialReview || sub.reviewRequired))
      return fail('Resolve the pending review under Restaurants first.');
    if (!schedule && free && sub.plan === 'free') return fail('Choose a different plan.');
    if (!schedule && !free && (!from || from < today || !until || until < from))
      return fail('Check the start and end dates.');
    if (!schedule && trial && until <= currentEnd)
      return fail('Extend the trial beyond its current end date.');
    if (reason.trim().length < 5) return fail('Enter a reason of at least 5 characters.');
    if (
      manual &&
      (!/^\d+(\.\d{1,2})?$/.test(amount) ||
        Number(amount) <= 0 ||
        !/^[A-Za-z0-9][A-Za-z0-9._/-]{2,99}$/.test(reference.trim()))
    )
      return fail('Enter the actual amount received and a transaction or receipt ID.');
    setReview({
      tenantId: t.tenantId,
      requestId: crypto.randomUUID(),
      revision: t.subscriptionRevision!,
      reason: reason.trim(),
      plan,
      trial: !schedule && trial,
      from: schedule ? '' : free ? today : from,
      until: free || schedule ? '' : until,
      cancelSchedule: Boolean(schedule),
      payment: manual ? { method, amount: Number(amount), reference: reference.trim() } : undefined,
    });
  }
  async function save() {
    if (!review || busy) return;
    setBusy(true);
    fail('');
    try {
      const response = await fetch('/api/admin/subscription/update', {
        method: 'POST',
        headers: headers(session),
        credentials: 'include',
        body: JSON.stringify(review),
      });
      const result = await response.json();
      if (!response.ok || !result.success) throw Error(result.error || 'Check history before retrying.');
      saved(result.record.action);
    } catch (e: any) {
      fail(e.message || 'Check subscription history before retrying.');
      setBusy(false);
    }
  }
  const label = trial ? planName(plan)+' trial' : planName(plan);
  const summary = schedule
    ? 'Cancel scheduled ' +
      planName(schedule.plan) +
      ' · ' +
      fmt(indiaDay(Date.parse(schedule.start))) +
      ' – ' +
      fmt(lastDay(schedule.end))
    : label;
  return (
    <Dialog
      open
      onOpenChange={() => {
        if (!busy) close();
      }}
      title={review ? 'Review changes' : 'Update subscription'}
      className={drawer}
      footer={
        <div className="space-y-2">
          {error && (
            <p role="alert" className="text-rose-700">
              {error}
            </p>
          )}
          <div className="flex justify-between gap-2">
            <button
              className={secondary}
              disabled={busy}
              onClick={() => {
                if (review) {
                  setReview(undefined);
                  fail('');
                } else close();
              }}
            >
              {review ? 'Back' : 'Cancel'}
            </button>
            <button disabled={busy} onClick={review ? save : prepare} className={primary}>
              {busy ? 'Saving…' : review ? 'Confirm update' : 'Review changes'}
              {review ? <Check size={16} /> : <ArrowRight size={16} />}
            </button>
          </div>
        </div>
      }
    >
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-slate-100 p-4">
          {title(t)}
          <div>
            <span className="text-xs text-slate-500">Current plan</span>
            <p className="font-semibold">
              {planName(sub.plan)} · {status(t)}
            </p>
            {currentEnd && <p className="text-xs">Through {fmt(currentEnd)}</p>}
          </div>
        </div>
        {!review && !schedule && (
          <>
            <fieldset className="space-y-2">
              <legend className="text-base font-bold">Choose a plan</legend>
              {plans.map((p) => {
                const info = offers[p];
                return (
                  <label
                    key={p}
                    className={
                      'flex cursor-pointer items-center gap-3 rounded-xl border p-3 ' +
                      (plan === p && !trial
                        ? 'border-teal-700 bg-teal-50'
                        : 'border-slate-300 hover:border-teal-500')
                    }
                  >
                    <input
                      type="radio"
                      name="plan"
                      className="size-4 accent-teal-700"
                      checked={plan === p && !trial}
                      onChange={() => selectPlan(p)}
                    />
                    <span className="flex-1">
                      <b>{info.label}</b>
                      <span className="block text-xs text-slate-600">
                        Owner + {info.staffCount} staff · {info.deviceLimit||'Unlimited'} devices ·{' '}
                        {info.monthlyOrders < 0
                          ? 'Unlimited orders (fair use)'
                          : info.monthlyOrders + ' orders per cycle'}
                      </span>
                    </span>
                    <strong>{rupees(info.price)} {info.price ? '/ 30 days' : 'forever'}</strong>
                  </label>
                );
              })}
              {sub.trialEndsAt && (
                <label className="flex items-center gap-2 rounded-xl bg-blue-50 p-3 text-blue-900">
                  <input type="radio" name="plan" checked={trial} onChange={() => selectPlan(sub.plan, true)} />
                  Extend {planName(sub.plan)} trial · Unlimited orders
                </label>
              )}
            </fieldset>
            {free ? (
              <p className="rounded-lg bg-amber-50 p-3 text-amber-900">
                Free Starter begins today. Paid access ends and inventory becomes read-only. This does not
                issue a refund.
              </p>
            ) : (
              <>
                <div className="grid grid-cols-2 gap-3 font-semibold">
                  <label className="min-w-0">
                    {trial ? 'Extend from' : 'Valid from'}
                    <input
                      type="date"
                      className={field}
                      value={from}
                      disabled={trial}
                      min={today}
                      onChange={(e) => {setDatesEdited(true); start(e.target.value);}}
                    />
                  </label>
                  <label className="min-w-0">
                    Valid until
                    <input
                      type="date"
                      className={field}
                      value={until}
                      min={from}
                      onChange={(e) => {setDatesEdited(true); end(e.target.value);}}
                    />
                  </label>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {extensionDays.map((n) => (
                    <button key={n} className={secondary + ' px-2! text-xs!'} onClick={() => extend(n)}>
                      +{n} days
                    </button>
                  ))}
                </div>
                <p className="text-xs text-slate-600">
                  Dates include the last day in IST. Extensions use the current expiry for renewals, or the
                  selected start for new plans.
                </p>
                {!trial && (
                  <div className="space-y-3 rounded-xl border border-slate-200 p-3">
                    <label className="flex items-center gap-2 font-semibold">
                      <input
                        type="checkbox"
                        className="size-4 accent-teal-700"
                        checked={manual}
                        onChange={(e) => setManual(e.target.checked)}
                      />
                      Record payment already received
                    </label>
                    {manual && (
                      <>
                        <div className="grid grid-cols-2 gap-2">
                          <label>
                            Method
                            <select
                              value={method}
                              onChange={(e) => setMethod(e.target.value)}
                              className={field}
                            >
                              {paymentMethods.map((m) => (
                                <option key={m}>{m}</option>
                              ))}
                            </select>
                          </label>
                          <label>
                            Amount (INR)
                            <input
                              inputMode="decimal"
                              value={amount}
                              onChange={(e) => setAmount(e.target.value)}
                              className={field}
                            />
                          </label>
                        </div>
                        <label className="block">
                          Transaction or receipt ID
                          <input
                            maxLength={100}
                            className={field}
                            value={reference}
                            onChange={(e) => setRef(e.target.value)}
                          />
                        </label>
                        <p className="text-xs">
                          Only for payments received outside Cashfree. Do not enter card numbers or PINs.
                        </p>
                      </>
                    )}
                  </div>
                )}
              </>
            )}
          </>
        )}
        {schedule && (
          <p className="rounded-lg bg-amber-50 p-3 text-amber-900">
            {schedule.blocked ? 'Schedule on hold. ' : ''}Cancel this schedule before replacing it. The
            current plan will stay unchanged. Any recorded payment will remain in history.
          </p>
        )}
        {!review && (
          <label className="block font-semibold">
            Reason for change
            <textarea
              className={field}
              value={reason}
              maxLength={500}
              rows={2}
              placeholder="Why is this change needed?"
              onChange={(e) => explain(e.target.value)}
            />
          </label>
        )}
        <div className="space-y-2 rounded-xl bg-teal-50 p-4 text-teal-950">
          <div className="flex flex-wrap items-center gap-2 font-bold">
            {planName(sub.plan)}
            <ArrowRight size={17} />
            {summary}
          </div>
          {!schedule && (
            <p>
              {from > today ? 'Scheduled for' : 'Effective'} {fmt(from)} ·{' '}
              {free ? 'No expiry' : 'Through ' + fmt(until)} (IST)
            </p>
          )}
          {!schedule && !free && currentEnd > until && (
            <p className="font-semibold text-amber-900">
              This shortens access from {fmt(currentEnd)} to {fmt(until)}. No refund will be issued.
            </p>
          )}
          {review && (
            <>
              <p className="break-words">{review.reason}</p>
              <p className="break-all">
                {review.payment
                  ? 'Manual receipt · ' +
                    rupees(review.payment.amount) +
                    ' · ' +
                    review.payment.method +
                    ' · ' +
                    review.payment.reference
                  : 'No payment recorded'}
              </p>
            </>
          )}
        </div>
        <p className="text-xs text-slate-600">This change will not collect payment or create an invoice.</p>
      </div>
    </Dialog>
  );
}
