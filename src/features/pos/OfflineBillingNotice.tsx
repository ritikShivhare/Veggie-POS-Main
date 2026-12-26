import React, {useSyncExternalStore} from 'react';
import {usePlan} from '../shared/context/PlanContext';
import {canBillOffline} from '../shared/services/billingAccess';

function subscribe(refresh:()=>void) {
  window.addEventListener('online',refresh);
  window.addEventListener('offline',refresh);
  return ()=>{window.removeEventListener('online',refresh); window.removeEventListener('offline',refresh);};
}
export function OfflineBillingNotice(){
  const plan=usePlan();
  const online=useSyncExternalStore(subscribe,()=>navigator.onLine,()=>true);
  if(online)return null;
  const allowed=canBillOffline(plan);
  return <p role="status" className={'mb-3 rounded-xl px-3 py-2 text-sm '+(allowed?'bg-amber-50 text-amber-900':'bg-rose-50 text-rose-800')}>
    {allowed?'Offline Billing · Orders and cash payments will sync when reconnected. Verify UPI separately.':'Internet required · Reconnect before taking new orders or collecting payment. Saved changes will still sync.'}
  </p>;
}
