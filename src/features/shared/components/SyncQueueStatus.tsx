import React,{useEffect,useState} from 'react';
import {LEGACY_HOST} from '../../../posRouting';
import {offlineRepository,OutboxProcessor,PAID_REVIEW} from '../services/offline';
import {ApiClient} from '../services/api';
export default function SyncQueueStatus({tenantId}:{tenantId:string}) {
  const [items,setItems]=useState<any[]>([]),[error,setError]=useState('');
  const [waiting,setWaiting]=useState(false);
  const [last,setLast]=useState<string>();
  const [busy,setBusy]=useState(false);
  const [online,setOnline]=useState(navigator.onLine);
  const refresh=async()=>{
    const [queue,metadata]=await Promise.all([
      offlineRepository.getAllOutbox(tenantId),offlineRepository.getSyncMetadata(tenantId,"all")
    ]);
    setOnline(navigator.onLine);
    setLast(metadata?.lastSyncedAt);
    if(metadata?.lastSyncedAt && Date.now()-Date.parse(metadata.lastSyncedAt)<30000) setWaiting(false);
    const pending=queue.filter(i=>!["SYNCED","completed"].includes(i.status));
    ApiClient.queueReading={tenantId,count:pending.length,at:Date.now()};
    setItems(pending);
  };
  useEffect(()=>{
    const read=()=>refresh().catch(()=>setError("Cannot read local sync data. Keep this tab open."));
    void read();
    const timer=setInterval(read,3000);
    window.addEventListener("offline",read);
    window.addEventListener("online",read);
    return()=>{clearInterval(timer);window.removeEventListener("offline",read);window.removeEventListener("online",read);};
  },[tenantId]);
  const retrySafe=async()=>{
    setBusy(true);
    setWaiting(false);
    setError("");
    try {
      const sync=await ApiClient.getTenantSync(tenantId,undefined,"orders");
      if(sync.error==="SYNC_UNREACHABLE"){setWaiting(true);return;}
      if(!sync.success || !sync.initialized || !Array.isArray(sync.data?.orders)) throw new Error(sync.error==="UNAUTHORIZED"?"Session expired. Sign in again.":"Could not verify orders. Keep saved changes and retry.");
      await offlineRepository.saveOrders(tenantId,sync.data.orders,true);
      await offlineRepository.resumeAuthOperations(tenantId);
      window.dispatchEvent(new CustomEvent("veggiepos_realtime_event",{detail:{tenantId,entityType:"order"}}));
      await OutboxProcessor.triggerDrain(tenantId);
      window.dispatchEvent(new Event("veggiepos_retry_sync"));
      await refresh();
    } catch(e:any) {setError(e.message);}
    finally {setBusy(false);}
  };
  const retry=async(item:any)=>{
    setError('');try {
      let payload:any;
      const rejectedKitchenClear=item.entityType==='order' && item.method==='PUT' &&
        item.status==='validation_error' && item.payload?.status==='Completed' &&
        !item.payload?.paymentMethod && item.lastError?.includes('BUSINESS_COMMAND_REQUIRED');
      if(rejectedKitchenClear) {
        const response=await ApiClient.authenticatedFetch(item.endpoint);const result=await response.json();
        if(!response.ok || !result.success) throw new Error(result.message || 'Refresh failed.');
        if(result.data.status!=='Ready' || result.data.paidAt) throw new Error('This order is no longer unpaid and Ready. Review it in billing before retrying.');
        if(!window.confirm('The kitchen clear was rejected. Keep this order Ready and retry its queued cashier payment? No payment is discarded.')) return;
        payload={status:'Ready',version:result.data.version};
      } else if(item.method==='PUT' && item.payload?.version!==undefined) {
        const response=await ApiClient.authenticatedFetch(item.endpoint);const result=await response.json();
        if(!response.ok || !result.success) throw new Error(result.message || 'Refresh failed.');
        if(!window.confirm(`The server has version ${result.data.version}. Apply your saved change after reviewing this conflict?`)) return;
        payload={...item.payload,version:result.data.version};
      }
      await offlineRepository.retryOperation(tenantId,item.id,payload);await OutboxProcessor.triggerDrain(tenantId);await refresh();
    }catch(e:any){setError(e.message);}
  };
  const stale=!last || Date.now()-Date.parse(last)>30000;
  const retrying=(item:any)=>item.status==='failed' && /network timeout|network unreachable|failed to fetch|networkerror|load failed/i.test(item.lastError || '');
  const failed=error || items.some(i=>!retrying(i) && ['failed','conflict','validation_error','auth_error'].includes(i.status));
  const label=failed?'Failed':items.length || !online || stale || waiting?'Pending':'Synced';
  return <aside aria-label="Sync status" className="relative z-20 shrink-0 border-b border-slate-200 bg-white text-xs text-slate-700">
    <div className="flex flex-wrap items-center gap-x-3 px-4 py-1">
      <span role="status" className={failed?'font-bold text-red-700':label==='Synced'?'font-bold text-teal-700':'font-bold text-amber-800'}>
        {label}{items.length ? ' · '+items.length : ''}{!online && ' · Offline'}
      </span>
      <span>Last sync {last?new Date(last).toLocaleTimeString():'—'}</span>
      <button type="button" disabled={!online || busy} onClick={retrySafe}
        className="ml-auto rounded-lg bg-slate-100 px-3 py-2 font-semibold hover:bg-teal-50 disabled:opacity-50">{busy?'Checking…':'Retry sync'}</button>
    </div>
    {location.hostname===LEGACY_HOST && <p className="px-4 pb-1 text-amber-800">
      Recovery mode · Keep this site’s data. After all devices and stores sync, reopen the app at app.aatmyampos.in.
    </p>}
    {items.length>0 && <details>
      <summary className="cursor-pointer px-4 pb-2 font-semibold">Review saved changes</summary>
      <div className="absolute inset-x-0 max-h-[45vh] overflow-auto border-y bg-white p-4 shadow-xl">
        <p>Keep this device’s data until all changes sync. Never collect payment twice.</p>
        {items.map(item=><div key={item.id} className="flex items-center justify-between gap-3 border-b py-2">
          <div className="min-w-0 break-words"><b>{item.operationType} · {item.entityId?.slice(-12)}</b>
            <p>{retrying(item)?'Retrying automatically':item.status} · {item.lastError || 'Waiting to sync'}</p></div>
          {item.lastError!==PAID_REVIEW && item.entityType!=='payment' && item.operationType!=='KOT_STATUS' &&
            ['conflict','validation_error'].includes(item.status) &&
            <button type="button" onClick={()=>retry(item)} className="shrink-0 rounded border p-2">Review / retry</button>}
        </div>)}
      </div>
    </details>}
    {online && (waiting || (last && stale)) && <p className="px-4 pb-2 text-amber-800">Waiting for server updates. Retrying automatically. Keep saved changes on this device.</p>}
    {error && <p role="alert" className="px-4 pb-2 text-red-700">{error}</p>}
  </aside>;
}
