import {useLiveSubscription} from '../hooks/useLiveSubscription';
import {PlanValidity} from './PlanValidity';
import React,{useEffect,useState} from 'react';
import {ApiClient} from '../services/api';
import {PLAN_LIMITS} from '../../../../shared/planCatalog';
interface BillingSettingsProps {tenantId:string}
export function BillingSettings({tenantId}:BillingSettingsProps){
 const {data,updatedAt,refresh,loadError}=useLiveSubscription(tenantId);
 const [error,setError]=useState(''),[busy,setBusy]=useState('');
 const [reasons,setReasons]=useState<Record<string,string>>({});
 const [customer,setCustomer]=useState({name:'',email:'',phone:''}),[selected,setSelected]=useState<string[]>([]);
 const headers=()=>({'Content-Type':'application/json','x-session-id':ApiClient.getSessionId() || ''});
 async function api(path:string,body?:any,key?:string){
  const response=await fetch('/api/billing/'+path+(body===undefined?'?tenantId='+encodeURIComponent(tenantId):''),{method:body===undefined?'GET':'POST',credentials:'include',headers:{...headers(),...(key?{'Idempotency-Key':key}:{})},body:body===undefined?undefined:JSON.stringify(body)});
  const json=await response.json();if(!response.ok || !json.success) throw new Error(json.message || json.error || 'Request failed. Please retry.');return json;
 }
 const activeIds=JSON.stringify((data?.staffOptions || []).filter((s:any)=>s.status==null || String(s.status).toLowerCase()==='active').map((s:any)=>s.id));
 useEffect(()=>setSelected(JSON.parse(activeIds)),[activeIds,tenantId]);
 useEffect(()=>setError(''),[tenantId]);
 async function action(name:string,work:()=>Promise<void>){setBusy(name);setError('');try{await work();await refresh();}catch(e:any){setError(e.message);await refresh();}finally{setBusy('');}}
 const sub=data?.subscription,usage=data?.usage,limits=data?.limits;
 const [coupon,setCoupon]=useState('')
 const pending=data?.links?.find((l:any)=>['ACTIVE','CREATING','CANCEL_PENDING'].includes(l.status));
 const startCheckout=(plan:string)=>action(plan,async()=>{
  const key=pending?.status==='CREATING'?pending.requestId:ApiClient.generateIdempotencyKey('cashfree');
  const code=coupon.trim().toUpperCase()
  let expected=data?.plans?.[plan]?.price
  if(code&&pending?.status!=='CREATING'){
    const quote=await api('quote',{plan,coupon:code})
    expected=quote.amount
    if(!window.confirm('Pay ₹'+expected+' after coupon '+code+' for 30 days?'))return
  }
  const result=await api('create-checkout-session',{plan,customer,coupon:code,expected},key);
  if(result.url) window.location.assign(result.url);
 });
 return <section className="bg-white rounded-xl border border-slate-200 p-4 sm:p-6 space-y-5 text-sm text-slate-700">
  <h2 className="text-base font-bold text-slate-800 border-b border-slate-100 pb-3">Subscription & Billing</h2>
  {(error || loadError) && <p role="alert" className="bg-rose-50 text-rose-700 p-3 rounded">{error || loadError}</p>}
  {data && loadError && <button onClick={refresh}>Retry subscription sync</button>}
  {!data ? <button onClick={refresh}>Load subscription</button> : <>
   <div className="bg-slate-50 border border-slate-200 p-4 rounded-xl space-y-2">
    <PlanValidity sub={sub} now={updatedAt!}/>
    <p>Owner + {usage.staffCount} / {limits.staffCount} active staff · {limits.deviceLimit||'Unlimited'} devices</p>
    <p>Unlimited orders · {usage.openKots} open KOTs</p>
    {limits.features?.aiCopilot && <p>5 successful AI reports/day · resets at midnight IST</p>}
    {sub.inventoryFrozen && <p>Inventory is locked. Saved stock and recipes are retained.</p>}
    {sub.financialReview && <p role="status" className="text-rose-700">Financial Review: contact support. Your records remain available on Free Starter.</p>}
    {sub.reviewRequired && <p>Trial eligibility needs review. Free Starter is available while support reviews it.</p>}
    {Object.keys(sub.frozenKots || {}).length>0 && <p>Trial KOT items/totals are frozen. Each bill has a 12-hour settlement window from trial expiry.</p>}
   </div>
   {data.trial?.enabled!==false && !sub.trialUsed && sub.plan==='free' && <button disabled={!!busy} onClick={()=>action('trial',async()=>{await api('start-trial',{});})} className="border rounded px-4 py-2">Start eligible {data.trial?.days??14}-day trial · {PLAN_LIMITS[data.trial?.plan||'pro'].label}</button>}
   {sub.plan==='free' && data.staffOptions?.length>0 && <fieldset className="border border-slate-200 bg-slate-50/50 rounded-xl p-4 space-y-3"><legend className="text-sm font-semibold text-slate-800 px-1">Choose up to {limits.staffCount} staff · Owner remains active</legend>
    {data.staffOptions.map((s:any)=><label key={s.id} className="flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2.5"><input className="h-4 w-4 accent-blue-600" type="checkbox" checked={selected.includes(s.id)} onChange={e=>setSelected(e.target.checked?[...selected,s.id]:selected.filter(id=>id!==s.id))} disabled={!selected.includes(s.id) && selected.length>=limits.staffCount}/> {s.name}</label>)}
    <p>After expiry up to {limits.staffCount} staff logins stay active. Select who can sign in.</p>
    <button className="w-full sm:w-auto rounded-lg bg-blue-600 hover:bg-blue-700 px-4 py-2.5 font-semibold text-white disabled:opacity-50" disabled={!!busy || selected.length>limits.staffCount} onClick={()=>action('staff',async()=>{await api('select-staff',{staffIds:selected});})}>Save staff selection</button>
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
    <label className="block text-sm">Coupon (optional)<input value={coupon} onChange={e=>setCoupon(e.target.value.toUpperCase())} placeholder="Enter code" className="ml-3 rounded-lg border p-2"/></label>
    <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">{Object.entries((data.plans||PLAN_LIMITS) as typeof PLAN_LIMITS).map(([id,plan])=><div className="border border-slate-200 bg-white rounded-xl p-4 sm:p-5 space-y-3 shadow-sm min-w-0" key={id}>
     <h3 className="text-sm font-bold text-slate-800">{plan.label}</h3><p className="text-xl font-bold text-slate-900">₹{plan.price}{plan.price>0?' / 30 days':' Forever'}</p>
     <ul className="space-y-1">{plan.highlights.map(text=><li key={text}>{text}</li>)}</ul>
     {id==='enterprise' && sub.plan==='pro' && <p id="elite-upgrade-note" className="text-sm font-medium text-amber-800">Elite upgrade: verified payment starts a fresh 30-day cycle immediately. No proration or credit for unused Pro days.</p>}
     {id!=='free' && <button aria-describedby={id==='enterprise' && sub.plan==='pro'?'elite-upgrade-note':undefined} className="w-full bg-emerald-700 hover:bg-emerald-800 text-white font-semibold rounded-lg px-3 py-2.5 disabled:opacity-50 transition-colors" disabled={!!busy || (pending?.status==='CREATING' && pending.plan!==id)} onClick={()=>startCheckout(id)}>{busy===id?'Creating…':pending?.status==='CREATING'?'Recover checkout':'Pay with Cashfree'}</button>}
    </div>)}</div>
   </>}
   {!!pending && <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-2" role="status">
    <p className="font-medium text-slate-800">Payment in progress</p>
    {pending.amount != null && <p className="text-sm">Existing Cashfree link · ₹{pending.amount}. Verify the amount before continuing. New prices apply to new links.</p>}
    <div className="flex flex-wrap gap-4">
     {!sub.financialReview && pending.url && pending.status==='ACTIVE' && Date.parse(pending.expiresAt)>Date.now() && <a href={pending.url} target="_blank" rel="noreferrer" className="text-blue-700 underline">Continue payment</a>}
     <button disabled={!!busy} className="text-blue-700 underline disabled:opacity-50" onClick={()=>action('check',async()=>{await api('check-payment-status',{linkId:pending.id});})}>Check Payment Status</button>
    </div>
   </div>}
  </>}
 </section>;
}
