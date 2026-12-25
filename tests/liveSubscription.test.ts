import { realtimeService } from '../server/features/shared/RealtimeService';
import { beforeAll, afterAll, beforeEach, it, expect, vi } from 'vitest';
import http from 'node:http';
import { app } from '../server';
import { Database } from '../server/features/shared/database';
import {
  staffRepo,
  menuRepo,
  sessionService,
  saveGlobalTenantsList,
} from '../server/context';
import { getSubscription } from '../server/features/shared/subscription';
const tenant = 'test-lifecycle-api',
  db = Database.getInstance();
let server: http.Server, base: string, token: string;
beforeAll(async () => {
  server = http.createServer(app);
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${(server.address() as any).port}/api`;
});
afterAll(async () => {
  server.closeAllConnections();
  await new Promise<void>((r) => server.close(() => r()));
});
beforeEach(async () => {
  (db as any).tablesByTenant[tenant] = {};
  (db as any).objectsByTenant[tenant] = {};
  (db as any).objectsByTenant['saas-admin'] = {};
  await saveGlobalTenantsList([
    {
      id: tenant,
      tenantId: tenant,
      name: 'Test',
      ownerPhone: '9876543210',
      status: 'active',
    },
  ] as any);
  await staffRepo.saveAll(tenant, [
    {
      id: 'owner',
      name: 'Owner',
      role: 'Owner',
      status: 'active',
      permissions: ['billing', 'orders', 'inventory', 'staff', 'reports'],
    } as any,
  ]);
  await menuRepo.saveAll(tenant, [
    { id: 'meal', name: 'Meal', price: 100, isAvailable: true },
  ] as any);
  token = (
    await sessionService.createSession(
      tenant,
      'owner',
      'Owner',
      'Owner',
      '',
      '',
      ['billing', 'orders', 'inventory', 'staff', 'reports'],
    )
  ).sessionId;
});
import {
  updateSubscription,
  revision,
} from '../server/features/billing/AdminSubscriptions';
import {
  indiaDay,
  dayStart,
  dayMs,
  lastDay,
} from '../shared/subscriptionAdmin';
it('reads new dates on two already signed-in devices and checks actual expiry', async () => {
  const broadcast = vi.spyOn(realtimeService, 'broadcastSyncUpdate');
  const device1 = token;
  const device2 = (
    await sessionService.createSession(
      tenant,
      'owner',
      'Owner',
      'Owner',
      '',
      'mobile',
      ['billing', 'orders', 'staff'],
    )
  ).sessionId;
  async function read(id: string) {
    const res = await fetch(base + '/billing/subscription?tenantId=' + tenant, {
      headers: { 'x-session-id': id },
    });
    expect(res.status).toBe(200);
    return (await res.json()).subscription;
  }
  for (const id of [device1, device2])
    expect((await read(id)).plan).toBe('free');
  let anchor = dayStart(indiaDay()) - dayMs;
  for (const days of [7, 15, 11]) {
    const until = indiaDay(anchor + days * dayMs);
    await updateSubscription(
      {
        tenantId: tenant,
        revision: revision(await getSubscription(tenant)),
        requestId: crypto.randomUUID(),
        plan: 'pro',
        trial: false,
        reason: 'Test extension',
        from: indiaDay(),
        until,
      },
      'test-owner',
    );
    for (const id of [device1, device2]) {
      const sub = await read(id);
      expect(lastDay(sub.paidUntil)).toBe(until);
      expect(Date.parse(sub.paidUntil)).toBe(dayStart(until) + dayMs);
      expect(Date.parse(sub.cycleEnd) - Date.parse(sub.cycleStart)).toBe(
        30 * dayMs,
      );
    }
    expect(broadcast).toHaveBeenCalledWith(tenant, 'subscription');
    broadcast.mockClear();
    anchor = dayStart(until);
  }
  broadcast.mockRestore();
});
it.each([7, 15, 11])('expires on the chosen day after %i days', async (n) => {
  vi.useFakeTimers({ toFake: ['Date'] });
  try {
    vi.setSystemTime(new Date('2027-01-01T06:00:00Z'));
    const from = indiaDay(),
      until = indiaDay(dayStart(from) + (n - 1) * dayMs);
    await updateSubscription(
      {
        tenantId: tenant,
        revision: revision(await getSubscription(tenant)),
        requestId: crypto.randomUUID(),
        plan: 'pro',
        trial: false,
        reason: 'Test expiry',
        from,
        until,
      },
      'test-owner',
    );
    vi.setSystemTime(dayStart(until) + dayMs - 1);
    expect((await getSubscription(tenant)).plan).toBe('pro');
    vi.setSystemTime(dayStart(until) + dayMs);
    expect((await getSubscription(tenant)).plan).toBe('free');
  } finally {
    vi.useRealTimers();
  }
});
