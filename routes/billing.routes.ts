import express from 'express';
import crypto from 'node:crypto';
import {authMiddleware,requireRole,staffRepo,orderRepo,idempotencyMiddleware,financialTransactionService} from '../server/context';
import {handleApiError} from '../server/features/shared/database';
import {getSubscription,getPlanLimits,subscriptionUsage,startTrial,selectFreeStaff} from '../server/features/billing/SubscriptionLifecycle';
import {checkPaymentStatus,createPaymentLink,listPaymentLinks,processCashfreeEvent} from '../server/features/billing/CashfreeBilling';
import {CashfreeRequestError,verifyCashfreeSignature} from '../server/features/billing/CashfreeClient';
const router=express.Router();
function handleCheckoutError(res: express.Response, error: unknown) {
 if (!(error instanceof CashfreeRequestError)) return handleApiError(res,error);
 return res.status(error.status).json({
  success:false,error:error.code,message:error.message,reference:error.reference,providerStatus:error.providerStatus,
  providerField:error.validation?.field,providerCode:error.validation?.code,
 });
}
router.get('/billing/subscription',authMiddleware,requireRole('Owner','Manager'),async(req,res)=>{
 try{const tenant=(req as any).tenantId,sub=await getSubscription(tenant);
  const owner=(req as any).session.role==='Owner';
  const expiredFrozenKots=owner?(await orderRepo.getAll(tenant) || []).filter(o=>sub.frozenKots?.[o.id] && Date.now()>=Date.parse(sub.frozenKots[o.id].settleUntil) && !o.paidAt && !['Completed','Cancelled'].includes(o.status)).map(o=>({id:o.id,orderNumber:o.orderNumber,total:sub.frozenKots[o.id].total,settleUntil:sub.frozenKots[o.id].settleUntil})):[];
  res.json({success:true,subscription:sub,limits:getPlanLimits(sub),usage:await subscriptionUsage(tenant,sub),links:await listPaymentLinks(tenant),expiredFrozenKots,
   staffOptions:owner && sub.plan==='free'?(await staffRepo.getAll(tenant) || []).filter(s=>s.role!=='Owner').map(s=>({id:s.id,name:s.name,status:s.status})):[]});
 }catch(error){handleApiError(res,error);}
});
router.post('/billing/start-trial',authMiddleware,requireRole('Owner'),async(req,res)=>{
 try{res.json({success:true,subscription:await startTrial((req as any).tenantId)});}catch(error){handleApiError(res,error);}
});
router.post('/billing/select-staff',authMiddleware,requireRole('Owner'),async(req,res)=>{
 try{await selectFreeStaff((req as any).tenantId,req.body.staffIds);res.json({success:true});}catch(error){handleApiError(res,error);}
});
router.post('/billing/frozen-kots/:id/recover',authMiddleware,requireRole('Owner'),idempotencyMiddleware,async(req,res)=>{
 try{const session=(req as any).session;const result=await financialTransactionService.recoverExpiredTrialKot((req as any).tenantId,req.params.id,req.body.action,req.body.reason,session.userId,req.body.paymentMethod);res.json({success:true,...result});}catch(error){handleApiError(res,error);}
});
// Keep the established URL for existing clients; checkout now always uses Cashfree.
router.post('/billing/create-checkout-session',authMiddleware,requireRole('Owner'),async(req,res)=>{
 try{const key=req.headers['idempotency-key'];if(typeof key!=='string') return res.status(400).json({success:false,error:'IDEMPOTENCY_KEY_REQUIRED'});
  const link=await createPaymentLink((req as any).tenantId,req.body.plan,key,req.body.customer);res.json({success:true,url:link.url,link});}catch(error){handleCheckoutError(res,error);}
});
router.post('/billing/check-payment-status',authMiddleware,requireRole('Owner'),async(req,res)=>{
 try{if(typeof req.body.linkId!=='string') return res.status(400).json({success:false,error:'LINK_ID_REQUIRED'});
  const tenant=(req as any).tenantId;res.json({success:true,link:await checkPaymentStatus(tenant,req.body.linkId),subscription:await getSubscription(tenant)});}catch(error){handleCheckoutError(res,error);}
});
router.post('/billing/create-portal-session',authMiddleware,requireRole('Owner'),(_req,res)=>res.status(410).json({success:false,error:'STRIPE_RETIRED',message:'Use Check Payment Status or select a Cashfree plan.'}));
function cashfreeFailureCategory(error: unknown) {
 const code = error && typeof error === 'object' && 'code' in error ? error.code : undefined;
 switch (code) {
  case 'UNKNOWN_PAYMENT':
  case 'NOT_FOUND':
   return 'PAYMENT_MAPPING_PENDING';
  case 'DATABASE_UNAVAILABLE':
  case 'PAYMENT_ENVIRONMENT_MISMATCH':
   return code;
  case 'PAYMENT_GATEWAY_UNAVAILABLE':
  case 'CASHFREE_ACCESS_DENIED':
  case 'CASHFREE_REQUEST_REJECTED':
   return 'PAYMENT_GATEWAY_UNAVAILABLE';
  case 'CASHFREE_UNAVAILABLE':
   return error instanceof CashfreeRequestError && (error.providerStatus ?? 0) < 400
    ? 'PROCESSING_ERROR'
    : 'PAYMENT_GATEWAY_UNAVAILABLE';
  case 'CASHFREE_NOT_FOUND':
  case 'PAYMENT_MISMATCH':
  case 'RECONCILIATION_FAILED':
   return 'PAYMENT_VERIFICATION_FAILED';
  default:
   return 'PROCESSING_ERROR';
 }
}

function rejectCashfreeWebhook(res: express.Response, status: 400 | 503, category: string) {
 // Every caller supplies a fixed category; exception messages and request data stay private.
 console.warn('[CASHFREE_WEBHOOK_REJECTED]', category);
 return res.status(status).json({success:false,error:category});
}

router.post('/webhooks/cashfree',async(req,res)=>{
 const sig = req.headers['x-webhook-signature'], ts = req.headers['x-webhook-timestamp'];
 const secret = process.env.CASHFREE_SECRET_KEY;
 if (!secret) return rejectCashfreeWebhook(res, 503, 'WEBHOOK_NOT_CONFIGURED');
 if (typeof sig !== 'string' || typeof ts !== 'string' || !verifyCashfreeSignature(req.body,sig,ts,secret)) {
  return rejectCashfreeWebhook(res, 400, 'INVALID_SIGNATURE');
 }

 let event;
 try {
  event = JSON.parse(req.body.toString('utf8'));
 } catch {
  return rejectCashfreeWebhook(res, 400, 'INVALID_JSON');
 }
 if (typeof event?.type !== 'string' || !event.type) {
  return rejectCashfreeWebhook(res, 400, 'INVALID_EVENT');
 }

 try {
  const hash = crypto.createHash('sha256').update(req.body).digest('hex');
  await processCashfreeEvent(event, hash);
  return res.json({received:true});
 } catch (error) {
  return rejectCashfreeWebhook(res, 503, cashfreeFailureCategory(error));
 }
});
router.post('/webhooks/stripe',(_req,res)=>res.status(410).json({success:false,error:'STRIPE_RETIRED'}));
// Old mock paths are intentionally not registered in any environment.
export default router;
