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
  const mode = cashfreeMode();
  const app = process.env.CASHFREE_APP_ID?.trim();
  const secret = process.env.CASHFREE_SECRET_KEY?.trim();
  if (!mode || !app || !secret) {
   throw Object.assign(new Error('Cashfree is not configured. Contact the service owner.'), {status:503, code:'PAYMENT_GATEWAY_UNAVAILABLE'});
  }
  return {mode, app, secret};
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
