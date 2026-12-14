import {beforeEach,afterEach,describe,it,expect,vi} from 'vitest';
import crypto from 'node:crypto';
import {Database} from '../server/features/shared/database';
import {getSubscription} from '../server/features/shared/subscription';
import * as billing from '../server/features/billing/CashfreeBilling';
import {CashfreeClient,validateCashfreeStartup,verifyCashfreeSignature} from '../server/features/billing/CashfreeClient';
const tenant='test-cashfree',db=Database.getInstance();
let gateway: any;
const customer={name:'Test owner',email:'owner@example.com',phone:'9876543210'};
beforeEach(()=>{vi.stubEnv('CASHFREE_ENV','sandbox');(db as any).tablesByTenant[tenant]={};(db as any).objectsByTenant[tenant]={};(db as any).objectsByTenant['saas-admin']={};
 gateway={payments:vi.fn(async()=>[{payment_status:'SUCCESS',payment_amount:999,payment_currency:'INR',payment_time:new Date().toISOString()}]),refunds:vi.fn(async()=>[]),create:vi.fn(async (p:any)=>({...p,link_status:'ACTIVE',link_url:'https://payments-test.cashfree.com/links/test',link_amount_paid:0})),get:vi.fn(),cancel:vi.fn(async(id:string)=>({link_id:id,link_status:'CANCELLED'})),orders:vi.fn(async()=>({orders:[{order_id:'cashfree-order',order_status:'PAID',order_amount:999,order_currency:'INR'}]}))};});
afterEach(()=>{
 vi.unstubAllEnvs();
 vi.unstubAllGlobals();
 vi.restoreAllMocks();
});
const create=(key='request-1',plan:'pro'|'enterprise'='pro')=>billing.createPaymentLink(tenant,plan,key,customer,gateway);
function paid(link:any,extra={}){gateway.get.mockResolvedValue({link_id:link.id,link_status:'PAID',link_currency:'INR',link_amount:999,link_amount_paid:999,...extra});}
describe('Cashfree billing boundary',()=>{
 it('verifies exact raw bytes with constant-time HMAC comparison',()=>{
  const raw=Buffer.from('{"price":999.00}'),ts=String(Date.now()),sig=crypto.createHmac('sha256','secret').update(ts).update(raw).digest('base64');
  expect(verifyCashfreeSignature(raw,sig,ts,'secret')).toBe(true);expect(verifyCashfreeSignature(Buffer.from('{"price":999}'),sig,ts,'secret')).toBe(false);expect(verifyCashfreeSignature(raw,'bad',ts,'secret')).toBe(false);
 });
 it('does not make any network request without configured Cashfree mode and credentials',async()=>{
  vi.stubEnv('CASHFREE_SANDBOX_APP_ID','');await expect(new CashfreeClient().get('anything')).rejects.toMatchObject({status:503});
 });
 it('rejects production credentials configured in sandbox before contacting Cashfree',async()=>{
  vi.stubEnv('CASHFREE_PRODUCTION_APP_ID','production-app');
  vi.stubEnv('CASHFREE_PRODUCTION_SECRET_KEY','production-secret');
  const fetchMock=vi.fn();
  vi.stubGlobal('fetch',fetchMock);
  await expect(validateCashfreeStartup()).rejects.toThrow('other Cashfree environment');
  expect(fetchMock).not.toHaveBeenCalled();
 });
 it('rejects credentials placed in the sandbox slots when Cashfree denies the read-only startup check',async()=>{
  vi.stubEnv('CASHFREE_SANDBOX_APP_ID','wrong-mode-app');
  vi.stubEnv('CASHFREE_SANDBOX_SECRET_KEY','wrong-mode-secret');
  vi.stubEnv('CASHFREE_VALIDATION_LINK_ID','startup-link');
  const fetchMock=vi.fn(async (_url:string,_init:RequestInit)=>new Response(null,{status:401}));
  vi.stubGlobal('fetch',fetchMock);
  vi.spyOn(console,'warn').mockImplementation(()=>{});
  await expect(validateCashfreeStartup()).rejects.toMatchObject({code:'CASHFREE_ACCESS_DENIED'});
  expect(fetchMock).toHaveBeenCalledExactlyOnceWith('https://sandbox.cashfree.com/pg/links/startup-link',expect.objectContaining({method:'GET'}));
 });
 it('accepts a sandbox validation link only from the configured host',async()=>{
  vi.stubEnv('CASHFREE_SANDBOX_APP_ID','sandbox-app');
  vi.stubEnv('CASHFREE_SANDBOX_SECRET_KEY','sandbox-secret');
  vi.stubEnv('CASHFREE_VALIDATION_LINK_ID','startup-link');
  vi.stubGlobal('fetch',vi.fn()
   .mockResolvedValueOnce(Response.json({link_id:'startup-link',link_url:'https://payments-test.cashfree.com/links/test'}))
   .mockResolvedValueOnce(Response.json({link_id:'startup-link',link_url:'https://payments.cashfree.com/links/live'})));
  await expect(validateCashfreeStartup()).resolves.toBeUndefined();
  await expect(validateCashfreeStartup()).rejects.toThrow('mismatched link or checkout environment');
 });
 it('rejects a production checkout URL during sandbox link creation',async()=>{
  gateway.create.mockImplementationOnce(async (input:any)=>({...input,link_status:'ACTIVE',link_url:'https://payments.cashfree.com/links/live'}));
  await expect(create()).rejects.toMatchObject({code:'INVALID_CHECKOUT_URL'});
  expect(await billing.listPaymentLinks(tenant)).toMatchObject([{status:'CREATING'}]);
  expect((await billing.listPaymentLinks(tenant))[0].url).toBeUndefined();
 });
 it('withholds a stored production URL from sandbox and rejects it during recovery',async()=>{
  const link=await create();
  const links=await db.getObject<Record<string,billing.PaymentLink>>(tenant,'cashfree_links');
  links![link.id].url='https://payments.cashfree.com/links/live';
  await db.saveObject(tenant,'cashfree_links',links);
  expect((await billing.listPaymentLinks(tenant))[0].url).toBeUndefined();
  gateway.get.mockResolvedValue({link_id:link.id,link_status:'ACTIVE',link_amount:999,link_currency:'INR',link_url:links![link.id].url});
  await expect(create()).rejects.toMatchObject({code:'INVALID_CHECKOUT_URL'});
 });
 it('correlates a denied live creation request without exposing credentials or the response body', async () => {
  vi.stubEnv('CASHFREE_ENV', 'production');
  vi.stubEnv('CASHFREE_PRODUCTION_APP_ID', 'test-app-id');
  vi.stubEnv('CASHFREE_PRODUCTION_SECRET_KEY', 'test-secret');
  const fetchMock = vi.fn(async (_url: string, _init: RequestInit) =>
   Response.json({message:'private provider message'}, {status:403}));
  vi.stubGlobal('fetch', fetchMock);
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});

  const request = new CashfreeClient().create({link_id:'test-id'});
  const [url, init] = fetchMock.mock.calls[0];
  const reference = new Headers(init.headers).get('x-request-id');
  expect(url).toBe('https://api.cashfree.com/pg/links');
  expect(reference).toMatch(/^[a-f0-9-]{36}$/);
  await expect(request).rejects.toMatchObject({
   code:'CASHFREE_ACCESS_DENIED',
   message:expect.stringContaining(`Reference: ${reference}`),
  });
  expect(warn).toHaveBeenCalledExactlyOnceWith('[CASHFREE_REQUEST_FAILED]', {
   mode:'production', operation:'create-link', providerStatus:403, reference,
  });
 });
 it('uses link-not-found only for an exact link lookup', async () => {
  vi.stubEnv('CASHFREE_ENV', 'production');
  vi.stubEnv('CASHFREE_PRODUCTION_APP_ID', 'test-app-id');
  vi.stubEnv('CASHFREE_PRODUCTION_SECRET_KEY', 'test-secret');
  vi.stubGlobal('fetch', vi.fn(async () => new Response(null, {status:404})));
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  const client = new CashfreeClient();

  await expect(client.create({link_id:'test-id'})).rejects.toMatchObject({code:'CASHFREE_UNAVAILABLE', status:503});
  await expect(client.get('test-id')).rejects.toMatchObject({code:'CASHFREE_NOT_FOUND', status:404});
 });
 it('creates a server-priced 60 minute link, with no partial payment or outbound notifications',async()=>{
  const before=Date.now(),link=await create();const input=gateway.create.mock.calls[0][0];
  expect(input.link_amount).toBe(999);expect(input.link_partial_payments).toBe(false);expect(input.link_notify).toEqual({send_email:false,send_sms:false});expect(Date.parse(input.link_expiry_time)-before).toBeGreaterThanOrEqual(3599000);expect(link.status).toBe('ACTIVE');
 });
 it('retries the same intent after provider timeout and cancels a prior link before replacement',async()=>{
  gateway.create.mockRejectedValueOnce(new Error('timeout'));await expect(create()).rejects.toThrow('timeout');
  const recovered=await create();expect(gateway.create.mock.calls[0][0].link_id).toBe(gateway.create.mock.calls[1][0].link_id);
  gateway.get.mockResolvedValue({link_id:recovered.id,link_status:'ACTIVE',link_currency:'INR',link_amount:999,link_amount_paid:0});
  await create('request-2');expect(gateway.cancel).toHaveBeenCalledWith(recovered.id);
 });
 it('uses backend status verification and activates once across repeated reconciliation',async()=>{
  const link=await create();paid(link);await billing.reconcilePayment(tenant,link.id,gateway);const first=await getSubscription(tenant);expect(first.plan).toBe('pro');
  await billing.reconcilePayment(tenant,link.id,gateway);expect((await getSubscription(tenant)).paidUntil).toBe(first.paidUntil);
 });
 it.each([{link_amount_paid:1},{link_currency:'USD'},{link_amount:1999}])('rejects short or mismatched payment %j',async extra=>{
  const link=await create();paid(link,extra);await expect(billing.reconcilePayment(tenant,link.id,gateway)).rejects.toMatchObject({code:'PAYMENT_MISMATCH'});expect((await getSubscription(tenant)).plan).toBe('free');
 });
 it('does not accept another tenant link or browser-supplied payment success',async()=>{
  const link=await create();await expect(billing.reconcilePayment('other-tenant',link.id,gateway)).rejects.toMatchObject({status:404});expect(gateway.get).not.toHaveBeenCalled();
 });
 it('a signed refund or dispute downgrades and payment replays cannot restore access',async()=>{
  const link=await create();paid(link);await billing.reconcilePayment(tenant,link.id,gateway);
  const event={type:'REFUND_STATUS_WEBHOOK',data:{refund:{order_id:'cashfree-order',refund_status:'SUCCESS',refund_amount:1,refund_currency:'INR'}}};
  await billing.processCashfreeEvent(event,'refund-event',gateway);expect((await getSubscription(tenant)).financialReview).toBe(true);expect((await getSubscription(tenant)).plan).toBe('free');
  await billing.reconcilePayment(tenant,link.id,gateway);expect((await getSubscription(tenant)).plan).toBe('free');
 });
 it('will not generate more payable links while financial review is unresolved',async()=>{
  await db.saveObject(tenant,'subscription_v1',{plan:'free',status:'active',isReadOnly:false,financialReview:true});await expect(create()).rejects.toMatchObject({code:'FINANCIAL_REVIEW'});expect(gateway.create).not.toHaveBeenCalled();
 });
});
it('releases an expired intent that Cashfree confirms was never created',async()=>{
 const link=await create();const all=await db.getObject<any>(tenant,'cashfree_links');all[link.id].status='CREATING';all[link.id].expiresAt=new Date(Date.now()-1000).toISOString();await db.saveObject(tenant,'cashfree_links',all);
 gateway.get.mockRejectedValueOnce(Object.assign(new Error('not found'),{code:'CASHFREE_NOT_FOUND'}));
 expect((await billing.reconcilePayment(tenant,link.id,gateway)).status).toBe('EXPIRED');
});
it('reconciles a missed refund webhook from authoritative refund status',async()=>{
 const link=await create();paid(link);await billing.reconcilePayment(tenant,link.id,gateway);
 gateway.refunds.mockResolvedValue([{refund_status:'SUCCESS',refund_amount:999}]);await billing.reconcilePayment(tenant,link.id,gateway);
 expect((await getSubscription(tenant)).financialReview).toBe(true);expect((await getSubscription(tenant)).plan).toBe('free');
});
it('routes chargebacks by server-owned Cashfree order mapping',async()=>{
 const link=await create();paid(link);await billing.reconcilePayment(tenant,link.id,gateway);
 await billing.processCashfreeEvent({type:'DISPUTE_CREATED',data:{order_details:{order_id:'cashfree-order'},dispute:{dispute_type:'CHARGEBACK'}}},'dispute-1',gateway);
 expect((await getSubscription(tenant)).financialReview).toBe(true);expect((await getSubscription(tenant)).plan).toBe('free');
});

// Test #7.10: delayed and replayed Cashfree webhooks.
// These tests use an in-memory database and an injected fake Cashfree gateway:
// no outbound payment requests, production data, or subscriptions are modified.
describe('Cashfree delayed/replayed webhook regression',()=>{
 it('checks Cashfree before honoring a delayed, validly signed PAID claim',async()=>{
  const link=await create('delayed-event-01');
  const event={type:'PAYMENT_LINK_EVENT',data:{link_id:link.id,link_status:'PAID',tenant_id:'spoofed-tenant'}};
  const raw=Buffer.from(JSON.stringify(event));
  const oldTimestamp=String(Date.now()-2*60*60*1000);
  const signature=crypto.createHmac('sha256','test-secret').update(oldTimestamp).update(raw).digest('base64');
  expect(verifyCashfreeSignature(raw,signature,oldTimestamp,'test-secret')).toBe(true);
  expect(verifyCashfreeSignature(Buffer.concat([raw,Buffer.from(' ')]),signature,oldTimestamp,'test-secret')).toBe(false);
  gateway.get.mockResolvedValue({link_id:link.id,link_status:'ACTIVE',link_currency:'INR',link_amount:999,link_amount_paid:0});
  await billing.processCashfreeEvent(event,'delayed-event-01',gateway);
  expect((await getSubscription(tenant)).plan).toBe('free');
  // The same webhook body is safe to retry only after Cashfree itself confirms payment.
  paid(link);
  await billing.processCashfreeEvent(event,'delayed-event-01',gateway);
  expect((await getSubscription(tenant)).plan).toBe('pro');
  expect((await getSubscription('spoofed-tenant')).plan).toBe('free');
 });

 it('does not extend the paid plan twice when a successful link event is replayed',async()=>{
  const link=await create('replayed-event-01');paid(link);
  const event={type:'PAYMENT_LINK_EVENT',data:{link_id:link.id}};
  await billing.processCashfreeEvent(event,'same-signed-body',gateway);
  const first=(await getSubscription(tenant)).paidUntil;
  expect(first).toBeTruthy();
  await billing.processCashfreeEvent(event,'same-signed-body',gateway);
  const again=await getSubscription(tenant);
  expect(again.plan).toBe('pro');
  expect(again.paidUntil).toBe(first);
  const links=await billing.listPaymentLinks(tenant);
  expect(links.filter(l=>l.activated)).toHaveLength(1);
 });

 it('deduplicates a refund webhook and blocks an old PAID event after reversal',async()=>{
  const link=await create('reversed-event-01');paid(link);
  const paidEvent={type:'PAYMENT_LINK_EVENT',data:{link_id:link.id}};
  await billing.processCashfreeEvent(paidEvent,'paid-event',gateway);
  const refund={type:'REFUND_STATUS_WEBHOOK',data:{refund:{order_id:'cashfree-order',refund_status:'SUCCESS',refund_amount:999,refund_currency:'INR'}}};
  await billing.processCashfreeEvent(refund,'same-refund-payload',gateway);
  const first=await db.getObject<any>(tenant,'cashfree_event:same-refund-payload');
  expect(first?.processedAt).toBeTruthy();
  await billing.processCashfreeEvent(refund,'same-refund-payload',gateway);
  expect(await db.getObject<any>(tenant,'cashfree_event:same-refund-payload')).toEqual(first);
  await billing.processCashfreeEvent(paidEvent,'late-paid-event',gateway);
  const sub=await getSubscription(tenant);
  expect(sub.financialReview).toBe(true);
  expect(sub.plan).toBe('free');
  expect((await billing.listPaymentLinks(tenant))[0].reversed).toBe(true);
 });
});

describe('7.10 delayed and replayed Cashfree events',()=>{
 it('reconciles a delayed payment notification using Cashfree authority and does not extend the plan twice',async()=>{
  const link=await create('delayed-link-1');
  paid(link);
  const event={type:'PAYMENT_LINK_EVENT',data:{link_id:link.id}};
  await billing.processCashfreeEvent(event,'delayed-event-1',gateway);
  const once=await getSubscription(tenant);
  expect(once.plan).toBe('pro');
  expect((await db.getObject<any>(tenant,'cashfree_links'))[link.id].activated).toBe(true);
  await billing.processCashfreeEvent(event,'delayed-event-1',gateway);
  const twice=await getSubscription(tenant);
  expect(twice.paidUntil).toBe(once.paidUntil);
  expect((await db.getObject<any>(tenant,'cashfree_links'))[link.id].activated).toBe(true);
 });
 it('does not extend access when a successful payment event is replayed after an authoritative refund',async()=>{
  const link=await create('refund-replay-1');
  paid(link);
  const event={type:'PAYMENT_LINK_EVENT',data:{link_id:link.id}};
  await billing.processCashfreeEvent(event,'paid-event-1',gateway);
  expect((await getSubscription(tenant)).plan).toBe('pro');
  gateway.refunds.mockResolvedValue([{refund_status:'SUCCESS',refund_amount:999}]);
  await billing.processCashfreeEvent(event,'paid-event-1',gateway);
  const afterRefund=await getSubscription(tenant);
  expect(afterRefund.plan).toBe('free');
  expect(afterRefund.financialReview).toBe(true);
  await billing.processCashfreeEvent(event,'paid-event-1',gateway);
  expect((await getSubscription(tenant)).plan).toBe('free');
 });
 it('deduplicates repeated signed refund event processing and keeps financial review active',async()=>{
  const link=await create('duplicate-refund-1');
  paid(link);
  await billing.reconcilePayment(tenant,link.id,gateway);
  const event={type:'REFUND_STATUS_WEBHOOK',data:{refund:{order_id:'cashfree-order',refund_status:'SUCCESS'}}};
  await billing.processCashfreeEvent(event,'same-refund-raw-body',gateway);
  await billing.processCashfreeEvent(event,'same-refund-raw-body',gateway);
  const subscription=await getSubscription(tenant);
  expect(subscription.financialReview).toBe(true);
  expect(subscription.plan).toBe('free');
  expect(await db.getObject(tenant,'cashfree_event:same-refund-raw-body')).toBeTruthy();
 });
});

describe('Cashfree production cutover', () => {
 it.each(['sandbox', undefined])('recognizes a legacy sandbox URL with legacy mode %s', async legacyMode => {
  vi.stubEnv('CASHFREE_ENV', 'sandbox');
  const sandboxLink = await create();
  const links = await db.getObject<Record<string, billing.PaymentLink>>(tenant, 'cashfree_links');
  delete links![sandboxLink.id].mode;
  await db.saveObject(tenant, 'cashfree_links', links);

  vi.stubEnv('CASHFREE_ENV', 'production');
  vi.stubEnv('CASHFREE_LEGACY_ENV', legacyMode);
  vi.stubEnv('APP_URL', 'https://pos.example.com/');
  gateway.create.mockImplementationOnce(async (input: object) => ({
   ...input,
   link_status: 'ACTIVE',
   link_url: 'https://payments.cashfree.com/links/live',
  }));

  const liveLink = await create();
  expect(liveLink.mode).toBe('production');
  expect(liveLink.id).not.toBe(sandboxLink.id);
  expect(await billing.listPaymentLinks(tenant)).toEqual([liveLink]);
  expect(gateway.create.mock.lastCall[0].link_meta).toEqual({
   return_url: 'https://pos.example.com/login?checkout=return',
   notify_url: 'https://pos.example.com/api/webhooks/cashfree',
  });
  await expect(billing.reconcilePayment(tenant, sandboxLink.id, gateway)).rejects.toMatchObject({status:404});
  await billing.processCashfreeEvent({type:'PAYMENT_LINK_EVENT', data:{link_id:sandboxLink.id}}, 'sandbox-event', gateway);
  expect(gateway.get).not.toHaveBeenCalled();
  expect(gateway.cancel).not.toHaveBeenCalled();
 });

 it('leaves no pending intent when the production origin is invalid', async () => {
  vi.stubEnv('CASHFREE_ENV', 'production');
  vi.stubEnv('APP_URL', 'https://pos.example.com/settings');
  await expect(create()).rejects.toMatchObject({code:'APP_URL_INVALID'});
  expect(await billing.listPaymentLinks(tenant)).toEqual([]);
  expect(gateway.create).not.toHaveBeenCalled();
 });

 it('recovers the checkout URL when reconciliation sees a link created before a timeout', async () => {
  gateway.create.mockRejectedValueOnce(new Error('timeout'));
  await expect(create()).rejects.toThrow('timeout');
  const [pending] = await billing.listPaymentLinks(tenant);
  const url = 'https://payments-test.cashfree.com/links/recovered';
  gateway.get.mockResolvedValue({
   link_id: pending.id, link_status: 'ACTIVE', link_currency: 'INR', link_amount: 999, link_url: url,
  });
  await expect(billing.reconcilePayment(tenant, pending.id, gateway)).resolves.toMatchObject({status:'ACTIVE', url});
 });

 it('keeps a missing intent pending before expiry, then resolves it during recovery without creating another link', async () => {
  gateway.create.mockRejectedValueOnce(new Error('timeout'));
  gateway.get.mockRejectedValue(Object.assign(new Error('not found'), {code:'CASHFREE_NOT_FOUND'}));
  await expect(create()).rejects.toThrow('timeout');
  const [pending] = await billing.listPaymentLinks(tenant);
  await expect(billing.reconcilePayment(tenant, pending.id, gateway)).rejects.toMatchObject({code:'CHECKOUT_NOT_READY'});
  await expect(create('request-2')).rejects.toMatchObject({code:'CHECKOUT_IN_PROGRESS'});
  expect(gateway.create).toHaveBeenCalledTimes(1);

  const links = await db.getObject<Record<string, billing.PaymentLink>>(tenant, 'cashfree_links');
  links![pending.id].expiresAt = new Date(Date.now() - 1000).toISOString();
  await db.saveObject(tenant, 'cashfree_links', links);
  await expect(create()).resolves.toMatchObject({id:pending.id, status:'EXPIRED'});
  expect(gateway.create).toHaveBeenCalledTimes(1);
  await expect(create('request-2')).resolves.toMatchObject({status:'ACTIVE'});
 });
});
