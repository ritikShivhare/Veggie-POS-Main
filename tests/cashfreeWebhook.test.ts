import {createHash, createHmac} from 'node:crypto';
import {createServer} from 'node:http';
import {afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi} from 'vitest';
import {app} from '../server';
import {monitoringService} from '../server/context';
import type {PaymentLink} from '../server/features/billing/CashfreeBilling';
import {Database} from '../server/features/shared/database';
import {getSubscription, saveSubscription} from '../server/features/shared/subscription';

const db = Database.getInstance();
const tenant = 'test-cashfree-webhook';
const productionSecret = 'local-production-fixture-key';
const sandboxSecret = 'local-sandbox-fixture-key';
const linkId = 'aat_webhook_fixture';
const orderId = 'webhook-order-fixture';
const post = globalThis.fetch;
const gateway = vi.fn<typeof fetch>();
const server = createServer(app);
let webhookUrl: string;
let paidAt: string;

const linkEvent = (id = linkId, status = 'PAID') => ({
  type: 'PAYMENT_LINK_EVENT', data: {link_id: id, link_status: status},
});
const validationEvent = {
  type: 'PAYMENT_LINK_EVENT',
  data: {
    link_id: 'payment_ps11', cf_link_id: 1576977, link_status: 'PARTIALLY_PAID',
    link_currency: 'INR', link_amount: '200.12', link_amount_paid: '55.00', link_partial_payments: true,
    link_url: 'https://payments-test.cashfree.com/links//U1mgll3c0e9g',
  },
};
const refund = {type: 'REFUND_STATUS_WEBHOOK', data: {refund: {order_id: orderId, refund_status: 'SUCCESS'}}};
const dispute = {type: 'DISPUTE_CREATED', data: {order_details: {order_id: orderId}}};

beforeAll(async () => {
  await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  if (!address || typeof address === 'string') throw new Error('Missing webhook test server port');
  webhookUrl = `http://127.0.0.1:${address.port}/api/webhooks/cashfree`;
});

afterAll(async () => {
  server.closeAllConnections();
  await new Promise<void>(resolve => server.close(() => resolve()));
});

beforeEach(async () => {
  vi.stubEnv('CASHFREE_ENV', 'production');
  vi.stubEnv('CASHFREE_LEGACY_ENV', undefined);
  vi.stubEnv('CASHFREE_APP_ID', 'local-app-fixture');
  vi.stubEnv('CASHFREE_SECRET_KEY', productionSecret);
  vi.spyOn(monitoringService, 'log').mockImplementation(async (level, service, message) => ({
    id: 'webhook-test', timestamp: new Date().toISOString(), level, service, message,
  }));
  gateway.mockReset().mockRejectedValue(new Error('Unexpected Cashfree request'));
  vi.stubGlobal('fetch', gateway);
  (db as any).objectsByTenant[tenant] = {};
  (db as any).objectsByTenant['saas-admin'] = {};
  (db as any).tablesByTenant[tenant] = {};
  paidAt = new Date().toISOString();
  await saveSubscription(tenant, {plan: 'pro', status: 'active', isReadOnly: false, inventoryFrozen: false,
    cycleStart: paidAt, cycleEnd: new Date(Date.now() + 86400000).toISOString(),
    paidUntil: new Date(Date.now() + 86400000).toISOString()});
});

afterEach(() => {
  db.resumeDatabase();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

function send(event: object | string, signingKey: string | null = productionSecret) {
  const body = typeof event === 'string' ? event : JSON.stringify(event);
  const timestamp = String(Date.now());
  const headers: Record<string, string> = {'Content-Type': 'application/json', 'x-webhook-timestamp': timestamp};
  if (signingKey !== null) {
    headers['x-webhook-signature'] = createHmac('sha256', signingKey).update(timestamp).update(body).digest('base64');
  }
  return post(webhookUrl, {method: 'POST', headers, body});
}

async function seedLink(overrides: Partial<PaymentLink> = {}) {
  const link: PaymentLink = {id: linkId, tenantId: tenant, plan: 'pro', amount: 999,
    requestId: 'webhook-fixture', createdAt: paidAt, expiresAt: new Date(Date.now() + 3600000).toISOString(),
    status: 'ACTIVE', mode: 'production', ...overrides};
  await db.saveObject(tenant, 'cashfree_links', {[link.id]: link});
  await db.saveObject('saas-admin', `cashfree_link:${link.id}`, {restaurantId: tenant});
  return link;
}

function mockProviderPayment(status: 'PAID' | 'PARTIALLY_PAID', paymentStatus = 'SUCCESS') {
  const responses = new Map<string, unknown>([
    [`/pg/links/${linkId}`, {link_id: linkId, link_status: status, link_currency: 'INR',
      link_amount: 999, link_amount_paid: status === 'PAID' ? 999 : 100}],
    [`/pg/links/${linkId}/orders`, [{order_id: orderId, order_status: 'PAID', order_amount: 999, order_currency: 'INR'}]],
    [`/pg/orders/${orderId}/payments`, [{payment_status: paymentStatus, payment_amount: 999, payment_currency: 'INR', payment_time: paidAt}]],
    [`/pg/orders/${orderId}/refunds`, []],
  ]);
  gateway.mockImplementation(async (input, options) => {
    const url = new URL(String(input));
    expect(url.origin).toBe('https://api.cashfree.com');
    expect(options?.method).toBe('GET');
    if (!responses.has(url.pathname)) throw new Error('Unexpected Cashfree endpoint');
    return Response.json(responses.get(url.pathname));
  });
}

describe('Cashfree production webhook', () => {
  it.each([
    {link_status: 'PARTIALLY_PAID', link_partial_payments: true},
    {link_status: 'ACTIVE', link_partial_payments: false},
    {link_status: 'CANCELLED', link_partial_payments: false},
    {link_status: 'EXPIRED', link_partial_payments: false},
  ])('acknowledges a signed sandbox sample without writing billing state or extending access (%j)', async status => {
    const before = await db.getObject(tenant, 'subscription_v1');
    const write = vi.spyOn(db, 'saveObject');
    const response = await send({...validationEvent, data: {...validationEvent.data, ...status}});
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({received: true});
    expect(gateway).not.toHaveBeenCalled();
    expect(write).not.toHaveBeenCalled();
    expect(await db.getObject(tenant, 'subscription_v1')).toEqual(before);
  });

  it.each([null, 'incorrect-key', sandboxSecret])('rejects a missing or non-production signature before database access (%s)', async signingKey => {
    db.stopDatabase();
    const response = await send(validationEvent, signingKey);
    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({success: false, error: 'INVALID_SIGNATURE'});
    expect(gateway).not.toHaveBeenCalled();
  });

  it.each([
    {link_url: undefined},
    {link_url: 'https://payments.cashfree.com/links/live'},
    {link_url: 'https://payments-test.cashfree.com.example.org/links/sample'},
    {link_id: linkId},
    {link_partial_payments: false},
    {link_status: 'PAID'},
    {link_status: 'UNRECOGNIZED'},
  ])('retries an unmapped link when the sandbox example checks fail (%j)', async changes => {
    const response = await send({...validationEvent, data: {...validationEvent.data, ...changes}});
    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({success: false, error: 'PAYMENT_MAPPING_PENDING'});
    expect(gateway).not.toHaveBeenCalled();
  });

  it('acknowledges a signed event type outside billing without affecting access', async () => {
    const before = await db.getObject(tenant, 'subscription_v1');
    const response = await send({type: 'PAYMENT_FORM_EVENT', data: {}});
    expect(response.status).toBe(200);
    expect(await db.getObject(tenant, 'subscription_v1')).toEqual(before);
    expect(gateway).not.toHaveBeenCalled();
  });

  it('keeps the missing mapping retryable when the configured provider environment is sandbox', async () => {
    vi.stubEnv('CASHFREE_ENV', 'sandbox');
    vi.stubEnv('CASHFREE_SECRET_KEY', sandboxSecret);
    const response = await send(validationEvent, sandboxSecret);
    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({success: false, error: 'PAYMENT_MAPPING_PENDING'});
  });

  it('rejects malformed signed JSON without reporting a processing outage', async () => {
    const response = await send('{');
    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({success: false, error: 'INVALID_JSON'});
  });

  it.each(['PAID', 'PARTIALLY_PAID'])('retries an unknown genuine link with status %s', async status => {
    const response = await send(linkEvent('aat_unmapped_live', status));
    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({success: false, error: 'PAYMENT_MAPPING_PENDING'});
    expect(gateway).not.toHaveBeenCalled();
  });

  it('retries a missing provider link on a signed payment event without retiring the owner checkout', async () => {
    const link = await seedLink();
    gateway.mockResolvedValueOnce(Response.json({message:'Payment link was not found'}, {status:404}));
    const response = await send(linkEvent());
    expect(response.status).toBe(503);
    expect(await response.json()).toMatchObject({error:'PAYMENT_VERIFICATION_FAILED'});
    expect(await db.getObject(tenant,'cashfree_links')).toEqual({[link.id]:link});
  });

  it('reconciles a mapped partial payment without extending the subscription or activating the invoice', async () => {
    await seedLink();
    mockProviderPayment('PARTIALLY_PAID');
    const before = await db.getObject(tenant, 'subscription_v1');
    expect((await send(linkEvent(linkId, 'PARTIALLY_PAID'))).status).toBe(200);
    expect(gateway).toHaveBeenCalledTimes(1);
    expect(await db.getObject(tenant, 'cashfree_links')).toMatchObject({[linkId]: {status: 'PARTIALLY_PAID'}});
    expect(await db.getObject(tenant, `paid_activation:${linkId}`)).toBeNull();
    expect(await db.getObject(tenant, 'subscription_v1')).toEqual(before);
  });

  it('extends the subscription exactly once across two deliveries of a verified full payment', async () => {
    await seedLink();
    mockProviderPayment('PAID');
    const before = await getSubscription(tenant);
    expect((await send(linkEvent())).status).toBe(200);
    const after = await getSubscription(tenant);
    expect(Date.parse(after.paidUntil!)).toBe(Date.parse(before.paidUntil!) + 30 * 86400000);
    expect(await db.getObject(tenant, `paid_activation:${linkId}`)).toEqual({plan: 'pro', paidAt});
    expect((await send(linkEvent())).status).toBe(200);
    expect(await getSubscription(tenant)).toEqual(after);
  });

  it('retries when the provider cannot verify a successful payment and retains existing expiry', async () => {
    await seedLink();
    mockProviderPayment('PAID', 'FAILED');
    const before = await db.getObject(tenant, 'subscription_v1');
    const response = await send(linkEvent());
    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({success: false, error: 'PAYMENT_VERIFICATION_FAILED'});
    expect(await db.getObject(tenant, `paid_activation:${linkId}`)).toBeNull();
    expect(await db.getObject(tenant, 'subscription_v1')).toEqual(before);
  });

  it.each([linkEvent(), validationEvent])('reports database unavailability separately from a missing mapping', async event => {
    db.stopDatabase();
    const response = await send(event);
    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({success: false, error: 'DATABASE_UNAVAILABLE'});
    expect(gateway).not.toHaveBeenCalled();
  });

  it('keeps provider errors and arbitrary payload data out of the webhook response and diagnostic log', async () => {
    await seedLink();
    const diagnostic = vi.spyOn(console, 'warn').mockImplementation(() => {});
    gateway.mockRejectedValue(new SyntaxError('private-provider-response-body'));
    const response = await send({...linkEvent(), sensitive: 'private-customer-data'});
    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({success: false, error: 'PROCESSING_ERROR'});
    expect(diagnostic.mock.calls).toEqual([
      ['[CASHFREE_REQUEST_FAILED]', {mode:'production',operation:'get-link',providerStatus:undefined,reference:expect.any(String)}],
      ['[CASHFREE_WEBHOOK_REJECTED]', 'PROCESSING_ERROR'],
    ]);
  });

  it.each([refund, dispute])('processes and deduplicates $type for a verified production order', async event => {
    await seedLink();
    mockProviderPayment('PAID');
    expect((await send(linkEvent())).status).toBe(200);
    const raw = JSON.stringify(event);
    const key = `cashfree_event:${createHash('sha256').update(raw).digest('hex')}`;
    expect((await send(raw)).status).toBe(200);
    expect(await getSubscription(tenant)).toMatchObject({plan: 'free', financialReview: true});
    const processed = await db.getObject(tenant, key);
    expect(processed).toMatchObject({type: event.type});
    expect((await send(raw)).status).toBe(200);
    expect(await db.getObject(tenant, key)).toEqual(processed);
  });

  it.each([
    {mode: 'sandbox'} as const,
    {mode: undefined, url: 'https://payments-test.cashfree.com/links/legacy'},
    {mode: undefined, legacyMode: 'sandbox'},
  ])('isolates historical sandbox invoices even when a production-signed event resolves to one (%j)', async ({legacyMode, ...record}) => {
    vi.stubEnv('CASHFREE_LEGACY_ENV', legacyMode);
    const stored = await seedLink(record);
    await db.saveObject('saas-admin', `cashfree_order:${orderId}`, {restaurantId: tenant, linkId});
    const before = await db.getObject(tenant, 'subscription_v1');
    for (const event of [linkEvent(), refund, dispute]) {
      const response = await send(event);
      expect(response.status).toBe(503);
      expect(await response.json()).toEqual({success: false, error: 'PAYMENT_ENVIRONMENT_MISMATCH'});
    }
    expect(gateway).not.toHaveBeenCalled();
    expect(await db.getObject(tenant, 'cashfree_links')).toEqual({[linkId]: stored});
    expect(await db.getObject(tenant, 'subscription_v1')).toEqual(before);
  });
});
