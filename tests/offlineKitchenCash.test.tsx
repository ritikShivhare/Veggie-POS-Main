// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import {PlanContext} from '../src/features/shared/context/PlanContext';
import {PLAN_LIMITS} from '../shared/planCatalog';
import React,{act} from 'react';
import {createRoot} from 'react-dom/client';
import {expect,it,vi} from 'vitest';
import {offlineRepository as repo,OfflineSyncEngine} from '../src/features/shared/services/offline';
import KitchenKDS from '../src/features/kitchen/KitchenKDS';
import POSBilling from '../src/features/pos/POSBilling';
import {printReceipt} from '../src/features/shared/utils/printReceipt';
vi.mock('../src/features/shared/utils/printReceipt',()=>({printReceipt:vi.fn()}));
const item={menuItem:{id:'meal',name:'Meal',price:100,category:'Main',isAvailable:true,isVegetarian:true},quantity:2};
const order:any={id:'bill',orderNumber:'2026-11-20/001',date:new Date().toISOString(),type:'Dine-In',tableNo:'T-01',items:[item],subtotal:200,tax:10,total:210,status:'Pending',version:1,cashierId:'owner',cashierName:'Owner',running:{gstRate:5,operations:{},batches:[{id:'kot-1',number:1,items:[item],status:'Pending',createdAt:new Date().toISOString(),createdBy:'owner',version:1}]}};
const settings:any={gstPercentage:5,standardDiscountPercentage:5,maxDiscountPercentage:30};

it('takes an offline KOT through service, prints cash once and replays on reconnect',async()=>{
 (globalThis as any).IS_REACT_ACT_ENVIRONMENT=true;
 Object.defineProperty(HTMLDialogElement.prototype,'showModal',{configurable:true,value:function(){this.setAttribute('open','');}});
 Object.defineProperty(HTMLDialogElement.prototype,'close',{configurable:true,value:function(){this.removeAttribute('open');}});
 const tenantId='cash-test';
 localStorage.setItem('veggiepos_active_tenant_id',tenantId);
 const online=vi.spyOn(navigator,'onLine','get').mockReturnValue(false);
 const replay:string[]=[];
 const request=vi.fn(async(url:string,init:RequestInit)=>{
   const body=JSON.parse(String(init.body));
   if(url.endsWith('/pay')){
     replay.push(body.paymentMethod);
     return Response.json({success:true,order:{...order,status:'Completed',paidAt:new Date().toISOString(),paymentMethod:'Cash'}});
   }
   replay.push(body.status);
   return Response.json({success:true,data:{...order,running:{...order.running,batches:[{...order.running.batches[0],status:body.status,version:body.version+1}]}}});
 });
 vi.stubGlobal('fetch',request);
 const host=document.createElement('div');document.body.append(host);
 const root=createRoot(host);
 const get=async()=> (await repo.getOrders(tenantId))[0] as any;
 const click=async(el:Element|null)=>act(async()=>{(el as HTMLElement).click();});
 try {
   await repo.putOrder(tenantId,order);
   for(const [label,status] of [['Start Preparing','Preparing'],['Mark Ready','Ready'],['Mark Served to Customer','Served']]){
     const current=await get();
     await act(async()=>root.render(<KitchenKDS tenantId={tenantId} orders={[current]} onUpdateOrderStatus={vi.fn()} kdsSoundAlerts={false}/>));
     await click([...host.querySelectorAll('button')].find(b=>b.textContent?.trim()===label)!);
     await vi.waitFor(async()=>expect((await get()).running.batches[0].status).toBe(status));
   }
   const bill=await get();
   await act(async()=>root.render(<PlanContext.Provider value={PLAN_LIMITS.pro}><POSBilling activeTenant={{tenantId,name:'Test'}} menuItems={[item.menuItem]} ingredients={[]} recipes={[]} settings={settings} currentStaff={{id:'owner',role:'Owner',name:'Owner',pin:'',permissions:['billing']}} orders={[bill]} onOrderCreated={vi.fn()} onUpdateIngredients={vi.fn()} onUpdateOrderStatus={vi.fn()} customers={[]} setCustomers={vi.fn()}/></PlanContext.Provider>));
   await click(host.querySelector('#pos-subtab-billing'));
   await click(host.querySelector('#pos-settle-btn-bill'));
   const cash=document.querySelector('#settlement-cash')!;
   await act(async()=>{
     Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value')!.set!.call(cash,'250');
     cash.dispatchEvent(new Event('input',{bubbles:true}));
   });
   await act(async()=>{
     document.querySelector('#running-settlement-form')!.dispatchEvent(new Event('submit',{bubbles:true,cancelable:true}));
     await vi.waitFor(async()=>expect((await repo.getAllOutbox(tenantId)).some(q=>q.entityType==='payment')).toBe(true));
   });
   expect(host.querySelector('#pos-receipt-print-body')?.textContent).toContain('Cash Received – Sync Pending');
   expect(printReceipt).toHaveBeenCalledExactlyOnceWith('#pos-receipt-print-body');
   expect((await get()).paidAt).toBeUndefined();
   await expect(repo.recordPaymentOffline(tenantId,order.id,{status:'Completed',paymentMethod:'Cash'})).rejects.toThrow(/already recorded/);
   expect(request).not.toHaveBeenCalled();
   online.mockReturnValue(true);
   window.dispatchEvent(new Event('online'));
   await vi.waitFor(async()=>expect((await get()).paidAt).toBeTruthy(),{timeout:3000});
   expect(replay).toEqual(['Preparing','Ready','Served','Cash']);
   expect(request.mock.calls.map(([,init])=>JSON.parse(String(init.body)).version)).toEqual([1,2,3,undefined]);
   await OfflineSyncEngine.syncNow(tenantId);
   expect(request).toHaveBeenCalledTimes(4);
 } finally {
   await act(async()=>root.unmount());host.remove();vi.restoreAllMocks();vi.unstubAllGlobals();
   await repo.db.delete();
 }
},10000);
