import { beforeEach, afterEach, it, expect, vi } from 'vitest';
import { Database } from '../server/features/shared/database';
import {
  getSubscription,
  saveSubscription,
  activatePaidPlan,
} from '../server/features/billing/SubscriptionLifecycle';
import { history, revision, updateSubscription } from '../server/features/billing/AdminSubscriptions';
import type { AdminChange } from '../shared/subscriptionAdmin';
const tenant = 'test-admin-subscription',
  db = Database.getInstance();
let command: AdminChange;
beforeEach(async () => {
  (db as any).tablesByTenant[tenant] = {};
  (db as any).objectsByTenant[tenant] = {};
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-12-26T10:00:00Z'));
  command = {
    tenantId: tenant,
    plan: 'pro',
    trial: false,
    from: '2026-12-26',
    until: '2027-01-24',
    revision: revision(await getSubscription(tenant)),
    requestId: crypto.randomUUID(),
    reason: 'Manual activation',
  };
});
afterEach(() => vi.useRealTimers());
async function change(extra: Partial<AdminChange> = {}) {
  return updateSubscription({ ...command, ...extra }, 'owner');
}
it('serializes concurrent updates, preserves manual receipts and deduplicates retries', async () => {
  const payment = { method: 'UPI', reference: 'ABC123456', amount: 999.25 };
  const results = await Promise.all([change({ payment }), change({ payment })]);
  expect(results.map((r) => r.replayed)).toEqual([false, true]);
  const sub = await getSubscription(tenant);
  expect(sub).toMatchObject({ plan: 'pro', inventoryFrozen: false, paidUntil: '2027-01-24T18:30:00.000Z' });
  await expect(change({ requestId: crypto.randomUUID() })).rejects.toThrow(/changed/);
  await expect(
    change({
      payment: { ...payment, reference: 'abc123456' },
      requestId: crypto.randomUUID(),
      revision: revision(sub),
    }),
  ).rejects.toThrow(/already recorded/);
  expect(await history(tenant)).toHaveLength(1);
  expect((await history(tenant))[0]).toMatchObject({ actor: 'owner', payment, previous: 'free' });
  expect(await db.getObject(tenant, 'cashfree_links')).toBeNull();
});
it('starts scheduled access at IST midnight, then expires it after the last day', async () => {
  await change({ from: '2027-01-01' });
  expect((await getSubscription(tenant)).plan).toBe('free');
  vi.setSystemTime(new Date('2026-12-31T18:30:00Z'));
  expect((await getSubscription(tenant)).plan).toBe('pro');
  vi.setSystemTime(new Date('2027-01-24T18:30:00Z'));
  expect(await getSubscription(tenant)).toMatchObject({
    plan: 'free',
    inventoryFrozen: true,
    expiredAt: '2027-01-24T18:30:00.000Z',
  });
});
it('protects a newer gateway activation from an overlapping schedule', async () => {
  await change({ from: '2027-01-01' });
  await activatePaidPlan(tenant, 'enterprise', new Date().toISOString(), 'cf-123');
  vi.setSystemTime(new Date('2027-01-01T09:00:00Z'));
  expect(await getSubscription(tenant)).toMatchObject({
    plan: 'enterprise',
    scheduledPlan: { blocked: true },
  });
});
it('cancels only the requested schedule', async () => {
  await change({ from: '2027-01-01' });
  await change({
    plan: 'free',
    from: '',
    until: '',
    cancelSchedule: true,
    revision: revision(await getSubscription(tenant)),
    requestId: crypto.randomUUID(),
  });
  vi.setSystemTime(new Date('2027-01-01T09:00:00Z'));
  expect((await getSubscription(tenant)).plan).toBe('free');
  expect(await history(tenant)).toHaveLength(2);
});
it('extends an active trial without granting a second trial or resetting usage', async () => {
  await expect(change({ trial: true })).rejects.toThrow(/active trial/);
  const trial = {
    ...(await getSubscription(tenant)),
    trialUsed: true,
    plan: 'pro' as const,
    trialEndsAt: '2027-01-01T00:00:00.000Z',
  };
  await saveSubscription(tenant, trial);
  await change({ trial: true, revision: revision(trial) });
  expect(await getSubscription(tenant)).toMatchObject({
    trialUsed: true,
    cycleStart: trial.cycleStart,
    trialEndsAt: '2027-01-24T18:30:00.000Z',
  });
});
it('rejects invalid dates and receipts without writing any history', async () => {
  await expect(change({ until: '2027-02-29' })).rejects.toThrow();
  await expect(change({ payment: { amount: -1, reference: 'abc', method: 'Cash' } })).rejects.toThrow();
  expect(await history(tenant)).toHaveLength(0);
  expect((await getSubscription(tenant)).plan).toBe('free');
});
it('protects staff on downgrades and applies existing inventory restrictions', async () => {
  await change();
  const down = {
    plan: 'free' as const,
    until: '',
    requestId: crypto.randomUUID(),
    revision: revision(await getSubscription(tenant)),
  };
  await db.saveSlice(
    tenant,
    'staff',
    Array.from({ length: 4 }, (_, i) => ({ id: String(i), role: 'Waiter', status: 'active' })),
  );
  await expect(change(down)).rejects.toThrow(/staff/);
  await db.saveSlice(tenant, 'staff', []);
  await change(down);
  expect(await getSubscription(tenant)).toMatchObject({ plan: 'free', inventoryFrozen: true });
});
it('refuses updates during a review or outstanding payment link', async () => {
  await db.saveObject(tenant, 'cashfree_links', { one: { status: 'CREATING' } });
  await expect(change()).rejects.toThrow(/Cashfree/);
  const review = { ...(await getSubscription(tenant)), financialReview: true };
  await saveSubscription(tenant, review);
  await expect(change({ revision: revision(review) })).rejects.toThrow(/review/);
});
