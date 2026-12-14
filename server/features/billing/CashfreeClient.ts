import crypto from 'node:crypto';
export function verifyCashfreeSignature(raw:Buffer,signature:string,timestamp:string,secret:string):boolean {
 if(!secret || !/^\d{10,16}$/.test(timestamp || '') || !signature || !Buffer.isBuffer(raw)) return false;
 const expected=crypto.createHmac('sha256',secret).update(timestamp).update(raw).digest();
 const actual=Buffer.from(signature,'base64');return actual.length===expected.length && crypto.timingSafeEqual(actual,expected);
}
export type CashfreeMode = 'sandbox' | 'production';

export function cashfreeMode(value = process.env.CASHFREE_ENV): CashfreeMode | undefined {
 return value === 'sandbox' || value === 'production' ? value : undefined;
}

const credentialVariables = {
 sandbox: ['CASHFREE_SANDBOX_APP_ID', 'CASHFREE_SANDBOX_SECRET_KEY'],
 production: ['CASHFREE_PRODUCTION_APP_ID', 'CASHFREE_PRODUCTION_SECRET_KEY'],
} as const;

export function cashfreeConfiguration() {
 const mode = cashfreeMode();
 const legacyConfigured = ['CASHFREE_APP_ID', 'CASHFREE_SECRET_KEY'].some(name => process.env[name]?.trim());
 if (legacyConfigured) throw new Error('Replace the legacy Cashfree credentials with mode-specific credentials.');
 if (!mode) throw new Error('CASHFREE_ENV must be sandbox or production.');
 const otherMode = mode === 'sandbox' ? 'production' : 'sandbox';
 if (credentialVariables[otherMode].some(name => process.env[name]?.trim())) {
  throw new Error('Remove credentials for the other Cashfree environment.');
 }
 const [appName, secretName] = credentialVariables[mode];
 const app = process.env[appName]?.trim();
 const secret = process.env[secretName]?.trim();
 if (!app || !secret) throw new Error(`Configure ${appName} and ${secretName} for Cashfree.`);
 return {mode, app, secret};
}

export function isCashfreeCheckoutUrl(value: unknown, mode = cashfreeMode()): value is string {
 if (typeof value !== 'string' || !mode) return false;
 const url = URL.canParse(value) ? new URL(value) : undefined;
 if (!url || url.protocol !== 'https:' || url.username || url.password || url.port) return false;
 return mode === 'production'
  ? url.hostname === 'payments.cashfree.com'
  : ['payments-test.cashfree.com', 'sandbox.cashfree.com'].includes(url.hostname);
}

/** Confirm access to a known link without creating a link or initiating payment. */
export async function validateCashfreeStartup(): Promise<void> {
 const configured = [
  'CASHFREE_ENV', 'CASHFREE_VALIDATION_LINK_ID', 'CASHFREE_APP_ID', 'CASHFREE_SECRET_KEY',
  ...credentialVariables.sandbox, ...credentialVariables.production,
 ].some(name => process.env[name]?.trim());
 if (!configured) return;

 const {mode} = cashfreeConfiguration();
 const linkId = process.env.CASHFREE_VALIDATION_LINK_ID?.trim();
 if (!linkId) throw new Error('Set CASHFREE_VALIDATION_LINK_ID to an existing link ID in the configured Cashfree environment.');
 const link = await new CashfreeClient().get(linkId);
 if (link?.link_id !== linkId || !isCashfreeCheckoutUrl(link.link_url, mode)) {
  throw new Error('Cashfree startup validation returned a mismatched link or checkout environment.');
 }
}

export interface CashfreeGateway {
 create(input:any):Promise<any>;
 get(id:string):Promise<any>;
 cancel(id:string):Promise<any>;
 orders(id:string):Promise<any>;
 payments(orderId:string):Promise<any>;
 refunds(orderId:string):Promise<any>;
}

type CashfreeOperation = 'create-link' | 'get-link' | 'cancel-link' | 'get-orders' | 'get-payments' | 'get-refunds';

export class CashfreeClient implements CashfreeGateway {
 configuration() {
  try {
   return cashfreeConfiguration();
  } catch {
   throw Object.assign(new Error('Cashfree is not configured. Contact the service owner.'), {status:503, code:'PAYMENT_GATEWAY_UNAVAILABLE'});
  }
 }

 private async request(operation: CashfreeOperation, path: string, method = 'GET', body?: unknown) {
  const {mode, app, secret} = this.configuration();
  const base=mode==='production'?'https://api.cashfree.com/pg':'https://sandbox.cashfree.com/pg';
  const reference = crypto.randomUUID();
  let providerStatus: number | undefined;
  try {
   const response = await fetch(base + path, {
    method,
    redirect: 'error',
    headers: {
     'Content-Type': 'application/json',
     'x-client-id': app,
     'x-client-secret': secret,
     'x-api-version': '2025-01-01',
     'x-request-id': reference,
    },
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(20000),
   });
   providerStatus = response.status;
   if (response.ok) return await response.json();
  } catch {
   // Keep transport errors and any provider response data out of the client and logs.
  }
  if (providerStatus === 404 && operation === 'get-link') {
   throw Object.assign(new Error('Cashfree payment link was not found.'), {status:404, code:'CASHFREE_NOT_FOUND'});
  }
  const accessDenied = providerStatus === 401 || providerStatus === 403;
  const rejected = providerStatus === 400 || providerStatus === 422;
  console.warn('[CASHFREE_REQUEST_FAILED]', {mode, operation, providerStatus, reference});
  const message = accessDenied
   ? 'Cashfree denied access. Ask the service owner to check the Payment Gateway credentials and account API permissions.'
   : rejected
    ? 'Cashfree rejected the request. Check the payment contact details or share the reference with support.'
    : 'Cashfree could not complete the request. Please retry or check payment status.';
  throw Object.assign(new Error(`${message} Reference: ${reference}`), {
   status: 503,
   code: accessDenied ? 'CASHFREE_ACCESS_DENIED' : rejected ? 'CASHFREE_REQUEST_REJECTED' : 'CASHFREE_UNAVAILABLE',
  });
 }
 create(input:any){return this.request('create-link','/links','POST',input);}
 get(id:string){return this.request('get-link',`/links/${encodeURIComponent(id)}`);}
 cancel(id:string){return this.request('cancel-link',`/links/${encodeURIComponent(id)}/cancel`,'POST');}
 orders(id:string){return this.request('get-orders',`/links/${encodeURIComponent(id)}/orders`);}
 payments(id:string){return this.request('get-payments',`/orders/${encodeURIComponent(id)}/payments`);}
 refunds(id:string){return this.request('get-refunds',`/orders/${encodeURIComponent(id)}/refunds`);}
}
