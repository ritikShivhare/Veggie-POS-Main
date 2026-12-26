import type {PlanId} from '../../../shared/planCatalog';
export {PLAN_LIMITS} from '../../../shared/planCatalog';
export {getSubscription,saveSubscription} from '../billing/SubscriptionLifecycle';
export interface TenantSubscription {
  limits?:import('../../../shared/planCatalog').Plan;
  terms?:{id:PlanId,start:number,issued:number,plan:import('../../../shared/planCatalog').Plan};
  renewals?:TenantSubscription['terms'][];
  plan:PlanId;
  status:'active'|'past_due'|'unpaid'|'canceled'|'read-only';
  isReadOnly:boolean;
  accessStartedAt?:string;
  cycleStart?:string;
  cycleEnd?:string;
  paidUntil?:string;
  lastPaidPlan?:PlanId;
  trialEndsAt?:string;
  trialUsed?:boolean;
  adminRevision?:string;
  expiredAt?:string;
  scheduledPlan?:{plan:'pro'|'enterprise'; start:string; end:string; blocked?:boolean};
  reviewRequired?:boolean;
  inventoryFrozen?:boolean;
  financialReview?:boolean;
  financialReviewReason?:string;
  frozenKots?:Record<string,{total:number;items:any[];settleUntil:string}>;
  staffSelectionRequired?:boolean;
  // Read compatibility only; Stripe routes can no longer grant entitlements.
  stripeCustomerId?:string;
  stripeSubscriptionId?:string;
}
