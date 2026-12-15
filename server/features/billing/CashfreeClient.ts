import crypto from 'node:crypto';
export function verifyCashfreeSignature(raw:Buffer,signature:string,timestamp:string,secret:string):boolean {
 if(!secret || !/^\d{10,16}$/.test(timestamp || '') || !signature || !Buffer.isBuffer(raw)) return false;
 const expected=crypto.createHmac('sha256',secret).update(timestamp).update(raw).digest();
 const actual=Buffer.from(signature,'base64');return actual.length===expected.length && crypto.timingSafeEqual(actual,expected);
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
type CashfreeErrorCode = 'PAYMENT_GATEWAY_UNAVAILABLE' | 'CASHFREE_NOT_FOUND' | 'CASHFREE_ACCESS_DENIED' | 'CASHFREE_REQUEST_REJECTED' | 'CASHFREE_UNAVAILABLE';

export class CashfreeRequestError extends Error {
 constructor(
  message: string,
  readonly code: CashfreeErrorCode,
  readonly status: 404 | 503,
  readonly reference?: string,
  readonly providerStatus?: number,
 ) {
  super(message);
 }
}

export class CashfreeClient implements CashfreeGateway {
 private async request(operation: CashfreeOperation, path: string, method = 'GET', body?: unknown) {
  const mode = process.env.CASHFREE_ENV;
  const app = process.env.CASHFREE_APP_ID?.trim();
  const secret = process.env.CASHFREE_SECRET_KEY?.trim();
  if ((mode !== 'sandbox' && mode !== 'production') || !app || !secret) {
   throw new CashfreeRequestError('Cashfree is not configured. Contact the service owner.', 'PAYMENT_GATEWAY_UNAVAILABLE', 503);
  }

  const base = mode === 'production' ? 'https://api.cashfree.com/pg' : 'https://sandbox.cashfree.com/pg';
  const reference = crypto.randomUUID();
  let response: Response | undefined;
  try {
   response = await fetch(base + path, {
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
   if (response.ok) return await response.json();
  } catch {
   // Transport and response parsing errors use the same safe diagnostic fields.
  }

  const providerStatus = response?.status;
  if (response && !response.ok) void response.body?.cancel().catch(() => {});
  if (operation === 'get-link' && providerStatus === 404) {
   throw new CashfreeRequestError('Cashfree payment link was not found.', 'CASHFREE_NOT_FOUND', 404);
  }

  console.warn('[CASHFREE_REQUEST_FAILED]', { mode, operation, providerStatus, reference });
  if (providerStatus === 401 || providerStatus === 403) {
   throw new CashfreeRequestError('Cashfree denied API access. Ask the service owner to verify the Payment Gateway credentials and API permissions.', 'CASHFREE_ACCESS_DENIED', 503, reference, providerStatus);
  }
  if (providerStatus === 400 || providerStatus === 422) {
   throw new CashfreeRequestError('Cashfree rejected the request. Use the reference to review the failed request in Cashfree API Logs.', 'CASHFREE_REQUEST_REJECTED', 503, reference, providerStatus);
  }
  throw new CashfreeRequestError('Cashfree could not complete the request. Try again or check the payment status.', 'CASHFREE_UNAVAILABLE', 503, reference, providerStatus);
 }
 create(input:any){return this.request('create-link','/links','POST',input);}
 get(id:string){return this.request('get-link',`/links/${encodeURIComponent(id)}`);}
 cancel(id:string){return this.request('cancel-link',`/links/${encodeURIComponent(id)}/cancel`,'POST');}
 orders(id:string){return this.request('get-orders',`/links/${encodeURIComponent(id)}/orders`);}
 payments(id:string){return this.request('get-payments',`/orders/${encodeURIComponent(id)}/payments`);}
 refunds(id:string){return this.request('get-refunds',`/orders/${encodeURIComponent(id)}/refunds`);}
}
