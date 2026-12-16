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
type CashfreeValidation = {field?: string; code?: string; format: 'json' | 'unreadable'};

const checkoutFields = [
 'customer_phone', 'customer_email', 'customer_name', 'customer_details', 'link_expiry_time',
 'link_minimum_partial_amount', 'link_partial_payments', 'link_amount', 'link_currency', 'link_purpose', 'link_id',
 'return_url', 'notify_url', 'link_meta', 'link_notes', 'link_notify', 'link_auto_reminders',
];
const checkoutFieldPattern = new RegExp(`(?:^|[^a-z0-9])(?:(?:customer_details|link_meta)[.\\[])?(${checkoutFields.join('|')})(?=$|[^a-z0-9])`, 'i');
const safeProviderCodes = new Set([
 'request_failed', 'invalid_request', 'invalid_request_error', 'validation_error',
 'link_already_exists', 'link_id_already_exists', 'order_already_exists',
 'Paymentlink_create_failed', 'version_invalid', 'customer_phone_invalid', 'customer_email_invalid',
 'domain_name_refererString', 'payment_gateway_inactive', 'payment_gateway_inactive_request_failed',
 'merchant_get_not_found', 'authentication_error', 'checkout_config_not_found',
]);

function checkoutValidation(body: unknown): CashfreeValidation {
 if (body === undefined) return {format:'unreadable'};
 if (!body || typeof body !== 'object') return {format:'json'};
 const {code, error_code, field, param, message, error_description} = body as Record<string, unknown>;
 // The upstream response can repeat contact details. Keep only recognized field and code names.
 const descriptions = [message, error_description].map(value => typeof value === 'string'
  ? value.split(/\b(?:value received|received value|provided value)\b/i, 1)[0] : undefined);
 const matchedField = [field, param, code, error_code, ...descriptions]
  .map(value => typeof value === 'string' ? checkoutFieldPattern.exec(value)?.[1]?.toLowerCase() : undefined)
  .find(Boolean);
 const safeCode = [code, error_code].find((value): value is string => typeof value === 'string' && safeProviderCodes.has(value));
 return {format:'json',field:matchedField,code:safeCode};
}

export class CashfreeRequestError extends Error {
 constructor(
  message: string,
  readonly code: CashfreeErrorCode,
  readonly status: 404 | 503,
  readonly reference?: string,
  readonly providerStatus?: number,
  readonly validation?: CashfreeValidation,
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
  const rejected = providerStatus === 400 || providerStatus === 422;
  let validation: CashfreeValidation | undefined;
  if (response && !response.ok) {
   if (operation === 'create-link' && rejected) validation = checkoutValidation(await response.json().catch(() => undefined));
   else void response.body?.cancel().catch(() => {});
  }
  if (operation === 'get-link' && providerStatus === 404) {
   throw new CashfreeRequestError('Cashfree payment link was not found.', 'CASHFREE_NOT_FOUND', 404);
  }

  console.warn('[CASHFREE_REQUEST_FAILED]', {
   mode, operation, providerStatus, reference,
   ...(validation ? {providerResponseFormat:validation.format} : {}),
   ...(validation?.field ? {providerField:validation.field} : {}),
   ...(validation?.code ? {providerCode:validation.code} : {}),
  });
  if (providerStatus === 401 || providerStatus === 403) {
   throw new CashfreeRequestError('Cashfree denied API access. Ask the service owner to verify the Payment Gateway credentials and API permissions.', 'CASHFREE_ACCESS_DENIED', 503, reference, providerStatus);
  }
  if (rejected) {
   const rejection = validation?.field ? `Cashfree rejected checkout field ${validation.field}.` : 'Cashfree rejected the request.';
   const codeMessage = validation?.code ? ` Cashfree error code ${validation.code}.` : '';
   const message = `${rejection}${codeMessage} Use the reference to review the failed request in Cashfree API Logs.`;
   throw new CashfreeRequestError(message, 'CASHFREE_REQUEST_REJECTED', 503, reference, providerStatus, validation);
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
