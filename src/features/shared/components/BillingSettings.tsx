import React,{useEffect,useState} from 'react';
import {ApiClient} from '../services/api';
import {PLAN_LIMITS} from '../../../../shared/planCatalog';
interface BillingSettingsProps {tenantId:string}
const checkoutStatusMessages = new Map([
 ['CREATING','Cashfree has no payment link for this checkout yet. Select Recover checkout to retry.'],
 ['ACTIVE','The payment link is ready and awaiting payment.'],
 ['PAID','Payment confirmed. Your subscription details have been refreshed.'],
 ['PARTIALLY_PAID','Cashfree reports a partial payment. The plan requires full payment to activate.'],
 ['CANCEL_PENDING','Cashfree is still confirming cancellation. Check the payment status again shortly.'],
 ['CANCELLED','This checkout was cancelled. Select a plan to create a new payment link.'],
 ['EXPIRED','This checkout has expired. Select a plan to create a new payment link.'],
 ['FINANCIAL_REVIEW','This payment is under Financial Review. Contact support.'],
]);

export function BillingSettings({tenantId}:BillingSettingsProps){
 const [data,setData]=useState<any>(null),[error,setError]=useState(''),[busy,setBusy]=useState(''),[notice,setNotice]=useState('');
 const [reasons,setReasons]=useState<Record<string,string>>({});
 const [customer,setCustomer]=useState({name:'',email:'',phone:''}),[selected,setSelected]=useState<string[]>([]);
 const headers=()=>({'Content-Type':'application/json','x-session-id':ApiClient.getSessionId() || ''});
 async function api(path:string,body?:any,key?:string){
  const response=await fetch('/api/billing/'+path+(body===undefined?'?tenantId='+encodeURIComponent(tenantId):''),{method:body===undefined?'GET':'POST',credentials:'include',headers:{...headers(),...(key?{'Idempotency-Key':key}:{})},body:body===undefined?undefined:JSON.stringify(body)});
  const json=await response.json();
  if(!response.ok || !json.success){
   const message = json.message || json.error || 'Request failed. Please retry.';
   const providerStatus = Number.isInteger(json.providerStatus) ? ` (Cashfree HTTP ${json.providerStatus})` : '';
   throw new Error(json.reference ? `${message} Reference ${json.reference}${providerStatus}.` : message);
  }
  return json;
 }
 async function refresh(){try{const json=await api('subscription');setData(json);setSelected((json.staffOptions || []).filter((s:any)=>s.status==null || String(s.status).toLowerCase()==='active').map((s:any)=>s.id));}catch(e:any){setError(e.message);}}
 useEffect(()=>{setData(null);setError('');setNotice('');void refresh();},[tenantId]);
 async function action(name:string,work:()=>Promise<void>){setBusy(name);setError('');setNotice('');try{await work();await refresh();}catch(e:any){setError(e.message);await refresh();}finally{setBusy('');}}
 const sub=data?.subscription,usage=data?.usage,limits=data?.limits;
 const pending=data?.links?.find((l:any)=>['ACTIVE','CREATING','CANCEL_PENDING'].includes(l.status));
 const startCheckout=(plan:string)=>action(plan,async()=>{
  const key=pending?.status==='CREATING'?pending.requestId:ApiClient.generateIdempotencyKey('cashfree');
  const result=await api('create-checkout-session',{plan,customer},key);
  if(result.link?.status==='ACTIVE' && result.url) window.location.assign(result.url);
  else setNotice(checkoutStatusMessages.get(result.link?.status) ?? 'Checkout status updated.');
 });
 return <section className="bg-white rounded-xl border border-slate-200 p-4 sm:p-6 space-y-5 text-sm text-slate-700">
  <h2 className="text-base font-bold text-slate-800 border-b border-slate-100 pb-3">Subscription & Billing</h2>
  {error && <p role="alert" className="bg-rose-50 text-rose-700 p-3 rounded">{error}</p>}
  {notice && <p role="status" className="rounded bg-slate-50 p-3">{notice}</p>}
  {!data ? <button onClick={refresh}>Load subscription</button> : <>
   <div className="bg-slate-50 border border-slate-200 p-4 rounded-xl space-y-2">
    <strong className="text-sm font-bold text-slate-800">{sub.trialEndsAt?'14-day trial':PLAN_LIMITS[sub.plan as keyof typeof PLAN_LIMITS]?.label}</strong>
    <p>Owner + {usage.staffCount} / {limits.staffCount} active staff</p>
    <p>{usage.monthlyOrders} / {limits.monthlyOrders<0?'Unlimited (fair use)':limits.monthlyOrders} orders · {usage.openKots} open KOTs{sub.plan==='free'?' / 5':''}</p>
    {sub.plan!=='free' && <p>5 successful AI reports/day · resets at midnight IST</p>}
    <p>Cycle: {new Date(sub.cycleStart).toLocaleDateString()} – {new Date(sub.cycleEnd).toLocaleDateString()}</p>
    {sub.trialEndsAt && <p>Trial ends: {new Date(sub.trialEndsAt).toLocaleString()}</p>}
    {sub.paidUntil && <p>Paid access until: {new Date(sub.paidUntil).toLocaleString()}</p>}
    {sub.inventoryFrozen && <p>Inventory is read-only. Automatic stock deduction is paused.</p>}
    {sub.financialReview && <p role="status" className="text-rose-700">Financial Review: contact support. Your records remain available on Free Starter.</p>}
    {sub.reviewRequired && <p>Trial eligibility needs review. Free Starter is available while support reviews it.</p>}
    {Object.keys(sub.frozenKots || {}).length>0 && <p>Trial KOT items/totals are frozen. Each bill has a 12-hour settlement window from trial expiry.</p>}
   </div>
   {!sub.trialUsed && sub.plan==='free' && <button disabled={!!busy} onClick={()=>action('trial',async()=>{await api('start-trial',{});})} className="border rounded px-4 py-2">Start eligible 14-day trial</button>}
   {sub.plan==='free' && data.staffOptions?.length>0 && <fieldset className="border border-slate-200 bg-slate-50/50 rounded-xl p-4 space-y-3"><legend className="text-sm font-semibold text-slate-800 px-1">Choose up to 3 active staff · Owner remains active</legend>
    {data.staffOptions.map((s:any)=><label key={s.id} className="flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2.5"><input className="h-4 w-4 accent-blue-600" type="checkbox" checked={selected.includes(s.id)} onChange={e=>setSelected(e.target.checked?[...selected,s.id]:selected.filter(id=>id!==s.id))} disabled={!selected.includes(s.id) && selected.length>=3}/> {s.name}</label>)}
    <p className="text-sm text-slate-600">Cashier/Manager priority keeps up to 3 active staff running after expiry. You can change these selections at any time.</p>
    <button className="w-full sm:w-auto rounded-lg bg-blue-600 hover:bg-blue-700 px-4 py-2.5 font-semibold text-white disabled:opacity-50" disabled={!!busy} onClick={()=>action('staff',async()=>{await api('select-staff',{staffIds:selected});})}>Save staff selection</button>
   </fieldset>}
   {!!data.expiredFrozenKots?.length && <fieldset className="border rounded p-3 space-y-3"><legend className="font-semibold">Resolve expired trial KOTs · Owner only</legend>
    <p className="text-sm text-slate-600">Settle the original frozen amount after receiving Cash/UPI, or close an unpaid bill with an audit reason. Closing records no payment and makes no stock adjustment.</p>
    {data.expiredFrozenKots.map((kot:any)=><div key={kot.id} className="border rounded p-3 space-y-2">
     <p>{kot.orderNumber} · ₹{kot.total}</p>
     <label className="block text-sm">Audit reason<input aria-label={`Recovery reason for ${kot.orderNumber}`} className="block border rounded p-2 w-full" value={reasons[kot.id] || ''} onChange={e=>setReasons({...reasons,[kot.id]:e.target.value})} minLength={10} maxLength={1000}/></label>
     <div className="flex flex-wrap gap-3">{(['Cash','UPI','close'] as const).map(method=><button key={method} disabled={!!busy || (reasons[kot.id] || '').trim().length<10} className="border rounded px-3 py-2 disabled:opacity-50" onClick={()=>action('kot',async()=>{await api(`frozen-kots/${encodeURIComponent(kot.id)}/recover`,{action:method==='close'?'close':'settle',reason:reasons[kot.id],...(method==='close'?{}:{paymentMethod:method})},ApiClient.generateIdempotencyKey('kot-recovery'));})}>{method==='close'?'Close unpaid':`Received ${method} · settle ₹${kot.total}`}</button>)}</div>
    </div>)}
   </fieldset>}
   {!sub.financialReview && <>
    <fieldset className="rounded-xl border border-slate-200 p-4 space-y-3"><legend className="text-sm font-bold text-slate-800 px-1">Payment contact</legend>
     {(['name','email','phone'] as const).map(key=><label key={key} className="block text-sm">{key==='phone'?'Indian mobile':key==='name'?'Name':'Email'}<input className="mt-1.5 block border border-slate-300 bg-white rounded-lg px-3 py-2.5 w-full focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500" type={key==='email'?'email':key==='phone'?'tel':'text'} autoComplete={key==='phone'?'tel':key} value={customer[key]} onChange={e=>setCustomer({...customer,[key]:e.target.value})}/></label>)}
    </fieldset>
    <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">{Object.entries(PLAN_LIMITS).map(([id,plan])=><div className="border border-slate-200 bg-white rounded-xl p-4 sm:p-5 space-y-3 shadow-sm min-w-0" key={id}>
     <h3 className="text-sm font-bold text-slate-800">{plan.label}</h3><p className="text-xl font-bold text-slate-900">₹{plan.price}{plan.price>0?' / 30 days':''}</p>
     <p>Owner + {plan.staffCount} staff</p><p>{plan.monthlyOrders<0?'Unlimited orders (fair use)':`${plan.monthlyOrders} orders per 30-day cycle`}</p>
     {id==='enterprise' && sub.plan==='pro' && <p id="elite-upgrade-note" className="text-sm font-medium text-amber-800">Elite upgrade: verified payment starts a fresh 30-day cycle immediately. No proration or credit for unused Pro days.</p>}
     {id!=='free' && <button aria-describedby={id==='enterprise' && sub.plan==='pro'?'elite-upgrade-note':undefined} className="w-full bg-emerald-700 hover:bg-emerald-800 text-white font-semibold rounded-lg px-3 py-2.5 disabled:opacity-50 transition-colors" disabled={!!busy || (pending?.status==='CREATING' && pending.plan!==id)} onClick={()=>startCheckout(id)}>{busy===id?'Creating…':pending?.status==='CREATING'?'Recover checkout':'Pay with Cashfree'}</button>}
    </div>)}</div>
   </>}
   {!!pending && <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-2" role="status">
    <p className="font-medium text-slate-800">Payment in progress</p>
    <div className="flex flex-wrap gap-4">
     {!sub.financialReview && pending.url && pending.status==='ACTIVE' && Date.parse(pending.expiresAt)>Date.now() && <a href={pending.url} target="_blank" rel="noreferrer" className="text-blue-700 underline">Continue payment</a>}
     <button disabled={!!busy} className="text-blue-700 underline disabled:opacity-50" onClick={()=>action('check',async()=>{
      const result=await api('check-payment-status',{linkId:pending.id});
      setNotice(checkoutStatusMessages.get(result.link?.status) ?? 'Payment status checked.');
     })}>{busy==='check'?'Checking…':'Check Payment Status'}</button>
    </div>
   </div>}
  </>}
 </section>;
}
