import express from 'express';
import crypto from 'node:crypto';
import {authMiddleware,requireRole,staffRepo,orderRepo,idempotencyMiddleware,financialTransactionService} from '../server/context';
import {handleApiError} from '../server/features/shared/database';
import {getSubscription,getPlanLimits,subscriptionUsage,startTrial,selectFreeStaff} from '../server/features/billing/SubscriptionLifecycle';
import {createPaymentLink,listPaymentLinks,reconcilePayment,processCashfreeEvent} from '../server/features/billing/CashfreeBilling';
import {verifyCashfreeSignature} from '../server/features/billing/CashfreeClient';
import {catalog,active,offer,quote} from '../server/features/billing/Catalog'
const router=express.Router();
router.get('/billing/online-check',authMiddleware,(req,res)=>{
  const {tenantId,subscription}=req as any;
  if(subscription.isReadOnly)return res.status(403).json({error:'READ_ONLY'});
  res.set('Cache-Control','private, no-store').json({tenantId});
});
router.post('/billing/quote',authMiddleware,requireRole('Owner'),async(req,res)=>{
 try{const {plan,coupon}=req.body
 if(!['pro','enterprise'].includes(plan))return res.status(400).json({message:'Select a paid plan'})
 const row=await quote((req as any).tenantId,(req as any).subscription,plan,'',coupon,false)
 res.json({success:true,amount:row.amount})
 }catch(e:any){res.status(400).json({message:e.status?e.message:'Cannot verify coupon'})}
})

router.get('/billing/subscription',authMiddleware,requireRole('Owner','Manager'),async(req,res)=>{
 try{const tenant=(req as any).tenantId,sub=await getSubscription(tenant);
  const store=await catalog(),{plans,trial}=active(store).config;
  const owner=(req as any).session.role==='Owner';
  const expiredFrozenKots=owner?(await orderRepo.getAll(tenant) || []).filter(o=>sub.frozenKots?.[o.id] && Date.now()>=Date.parse(sub.frozenKots[o.id].settleUntil) && !o.paidAt && !['Completed','Cancelled'].includes(o.status)).map(o=>({id:o.id,orderNumber:o.orderNumber,total:sub.frozenKots[o.id].total,settleUntil:sub.frozenKots[o.id].settleUntil})):[];
  res.set('Cache-Control','private, no-store').json({success:true,serverTime:Date.now(),subscription:sub,trial,plans:{...plans,pro:offer(store,'pro',sub),enterprise:offer(store,'enterprise',sub)},limits:getPlanLimits(sub),usage:await subscriptionUsage(tenant,sub),links:await listPaymentLinks(tenant),expiredFrozenKots,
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
  const link=await createPaymentLink((req as any).tenantId,req.body.plan,key,req.body.customer,undefined,req.body.coupon,req.body.expected);res.json({success:true,url:link.url,link});}catch(error){handleApiError(res,error);}
});
router.post('/billing/check-payment-status',authMiddleware,requireRole('Owner'),async(req,res)=>{
 try{if(typeof req.body.linkId!=='string') return res.status(400).json({success:false,error:'LINK_ID_REQUIRED'});
  const tenant=(req as any).tenantId;res.json({success:true,link:await reconcilePayment(tenant,req.body.linkId),subscription:await getSubscription(tenant)});}catch(error){handleApiError(res,error);}
});
router.post('/billing/create-portal-session',authMiddleware,requireRole('Owner'),(_req,res)=>res.status(410).json({success:false,error:'STRIPE_RETIRED',message:'Use Check Payment Status or select a Cashfree plan.'}));
// Log fixed error categories only: never log payloads, headers, signatures, IDs, or provider errors.
const logCashfreeWebhookReject=(category:'WEBHOOK_NOT_CONFIGURED'|'INVALID_SIGNATURE'|'INVALID_JSON'|'UNKNOWN_PAYMENT'|'PROCESSING_ERROR')=>{
 console.warn('[CASHFREE_WEBHOOK_REJECTED]',category);
};
router.post('/webhooks/cashfree',async(req,res)=>{
 const sig=req.headers['x-webhook-signature'],ts=req.headers['x-webhook-timestamp'];
 if(!process.env.CASHFREE_SECRET_KEY) {logCashfreeWebhookReject('WEBHOOK_NOT_CONFIGURED');return res.status(503).json({success:false,error:'WEBHOOK_NOT_CONFIGURED'});}
 if(typeof sig!=='string' || typeof ts!=='string' || !verifyCashfreeSignature(req.body,sig,ts,process.env.CASHFREE_SECRET_KEY)) {logCashfreeWebhookReject('INVALID_SIGNATURE');return res.status(400).json({success:false,error:'INVALID_SIGNATURE'});}
 try{const event=JSON.parse(req.body.toString('utf8'));const hash=crypto.createHash('sha256').update(req.body).digest('hex');await processCashfreeEvent(event,hash);res.json({received:true});}catch(error){
  const category=error instanceof SyntaxError?'INVALID_JSON':(error && typeof error==='object' && 'code' in error && error.code==='UNKNOWN_PAYMENT'?'UNKNOWN_PAYMENT':'PROCESSING_ERROR');
  logCashfreeWebhookReject(category);
  handleApiError(res,error);
 }
});
router.post('/webhooks/stripe',(_req,res)=>res.status(410).json({success:false,error:'STRIPE_RETIRED'}));
// Old mock paths are intentionally not registered in any environment.
export default router;
