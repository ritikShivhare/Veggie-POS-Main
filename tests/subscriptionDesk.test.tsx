// @vitest-environment jsdom
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { it, vi, expect } from 'vitest';
import { SubscriptionDesk } from '../src/features/saas/SubscriptionDesk';
import { dayStart, dayMs, indiaDay } from '../shared/subscriptionAdmin';

it('filters restaurants, reviews a term and records a manual receipt only after confirmation', async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  Object.defineProperty(HTMLDialogElement.prototype, 'showModal', {
    configurable: true,
    value: function () {
      this.open = true;
    },
  });
  Object.defineProperty(HTMLDialogElement.prototype, 'close', {
    configurable: true,
    value: function () {
      this.open = false;
    },
  });
  const host = document.createElement('div');
  document.body.append(host);
  const root = createRoot(host);
  const request = vi
    .fn()
    .mockResolvedValueOnce(Response.json({ success: true, record: { action: 'Plan changed' } }))
    .mockResolvedValueOnce(Response.json({ success: true, records: [] }));
  vi.stubGlobal('fetch', request);
  const refresh = vi.fn(async () => {});
  const row = {
    name: 'Spice Garden',
    tenantId: 'test-01',
    plan: 'free',
    subscription: { plan: 'free', status: 'active' },
    subscriptionRevision: 'v1',
  };
  const click = async (element: HTMLElement) => act(async () => element.click());
  const button = (label: string) =>
    [...host.querySelectorAll('button')].find((e) => e.textContent === label)!;
  const input = async (selector: string, value: string) =>
    act(async () => {
      const el = host.querySelector(selector)!;
      Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el), 'value')!.set!.call(el, value);
      el.dispatchEvent(new Event('input', { bubbles: true }));
    });
  try {
    await act(async () =>
      root.render(
        <SubscriptionDesk
          tenants={[row, { ...row, name: 'Other', tenantId: 'test-02' }] as any}
          session="session"
          loading={false}
          refresh={refresh}
          error={null}
        />,
      ),
    );
    await input('input[aria-label="Search restaurant or ID"]', 'spice');
    expect(host.querySelectorAll('tbody tr')).toHaveLength(1);
    await click(button('Update'));
    await click(host.querySelectorAll<HTMLInputElement>('input[name=plan]')[1]);
    await click(button("+7 days"));
    await click(host.querySelectorAll<HTMLInputElement>("input[name=plan]")[2]);
    expect(host.querySelectorAll<HTMLInputElement>("input[type=date]")[1].value).toBe(indiaDay(dayStart(indiaDay()) + 6 * dayMs));
    await click(host.querySelectorAll<HTMLInputElement>("input[name=plan]")[1]);
    for (const n of [7, 15, 30, 90, 365]) {
      await click(button('+' + n + ' days'));
      expect(host.querySelectorAll<HTMLInputElement>('input[type=date]')[1].value).toBe(
        indiaDay(dayStart(indiaDay()) + (n - 1) * dayMs),
      );
    }
    await click(host.querySelector<HTMLInputElement>('input[type=checkbox]')!);
    await input('input[inputmode=decimal]', '999');
    await input('input[maxlength="100"]', 'RCPT-12');
    await input('textarea', 'Manual renewal');
    await click(button('Review changes'));
    expect(request).not.toHaveBeenCalled();
    expect(host.textContent).toContain('RCPT-12');
    await click(button('Confirm update'));
    expect(request).toHaveBeenCalledOnce();
    expect(JSON.parse(request.mock.calls[0][1].body)).toMatchObject({
      tenantId: 'test-01',
      plan: 'pro',
      payment: { reference: 'RCPT-12', amount: 999, method: 'Cash' },
    });
    expect(refresh).toHaveBeenCalledOnce();
    await click(host.querySelector('button[title="Subscription history"]')!);
    expect(host.textContent).toContain('No manual changes recorded.');
  } finally {
    await act(async () => root.unmount());
    host.remove();
    Reflect.deleteProperty(HTMLDialogElement.prototype, 'showModal');
    Reflect.deleteProperty(HTMLDialogElement.prototype, 'close');
    vi.unstubAllGlobals();
  }
});
