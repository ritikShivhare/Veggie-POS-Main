import {afterEach,beforeEach,expect,it,vi} from 'vitest';
import 'fake-indexeddb/auto';
import {VeggiePOSLocalDatabase} from '../src/features/shared/services/offline/database';
import {OfflineRepository} from '../src/features/shared/services/offline/OfflineRepository';
import {OfflineSyncEngine} from '../src/features/shared/services/offline/OfflineSyncEngine';
import {projectAddon} from '../shared/runningOrder';
let db:VeggiePOSLocalDatabase,repo:OfflineRepository;
const item={menuItem:{id:'meal',name:'Meal',price:100,category:'Main',isVegetarian:true,isAvailable:true},quantity:1};
const order:any={id:'order',orderNumber:'001',date:new Date().toISOString(),type:'Dine-In',tableNo:'T-01',status:'Pending',subtotal:100,tax:5,total:105,items:[item],cashierId:'owner',cashierName:'Owner',version:1,running:{gstRate:5,operations:{},batches:[{id:'initial',number:1,status:'Pending',createdAt:new Date().toISOString(),createdBy:'owner',version:1,items:[item]}]}};
beforeEach(async()=>{db=new VeggiePOSLocalDatabase('running-offline-'+crypto.randomUUID());await db.open();repo=new OfflineRepository(db);await repo.putOrder('a',order);});
afterEach(async()=>{vi.restoreAllMocks();await db.delete();});
it('keeps queued add-ons visible across stale snapshots without rewriting canonical items',async()=>{
 await repo.recordAddonOffline('a',order.id,'operation-1',[item],1);
 await repo.saveOrders('a',[order]);
 expect((await repo.getOrders('a'))[0]).toMatchObject({total:210,version:2});
 expect((await db.orders.get(['a','order']))?.items).toHaveLength(1);
 const restored=new OfflineRepository(db);expect((await restored.getOrders('a'))[0].items).toHaveLength(2);
 expect(await restored.getOrders('b')).toEqual([]);
});
it('preserves FIFO operation IDs and prices across multiple queued add-ons',async()=>{
 const one=await repo.recordAddonOffline('a',order.id,'operation-1',[item],1);
 const two=await repo.recordAddonOffline('a',order.id,'operation-2',[item],2);
 expect(two.clientTimestamp).toBeGreaterThan(one.clientTimestamp);
 expect((await repo.getOrders('a'))[0]).toMatchObject({total:315,version:3});
 expect((await repo.getPendingOutbox('a')).map(q=>q.payload.expectedVersion)).toEqual([1,2]);
});
it('does not double-project an acknowledged batch while a later batch is still pending',async()=>{
 const one=await repo.recordAddonOffline('a',order.id,'operation-1',[item],1);
 await repo.recordAddonOffline('a',order.id,'operation-2',[item],2);
 const canonical=projectAddon(order,{operationId:'operation-1',items:[item]});canonical.running!.operations['operation-1']='hash';
 await repo.updateEntityWithCanonical('a','order',order.id,canonical);
 expect((await repo.getOrders('a'))[0].total).toBe(315);
 await repo.updateOutboxStatus(one.id,'SYNCED');
 expect((await repo.getOrders('a'))[0].items).toHaveLength(3);
});
it('retains failed add-ons for attention and prevents a later payment from bypassing them',async()=>{
 const addon=await repo.recordAddonOffline('a',order.id,'operation-1',[item],1);
 await repo.recordOutboxFailure(addon.id,'Conflict','conflict');
 await repo.recordPaymentOffline('a',order.id,{status:'Completed',paymentMethod:'Cash'});
 const fetchFn=vi.fn();await OfflineSyncEngine.syncNow('a',{repository:repo,fetchFn} as any);
 expect(fetchFn).not.toHaveBeenCalled();expect((await repo.getOrders('a'))[0].paidAt).toBeUndefined();
});
it('does not persist a Manager PIN in any new add-on or zero-discount payment payload',async()=>{
 await repo.recordAddonOffline('a',order.id,'operation-1',[item],1);
 await repo.recordPaymentOffline('a',order.id,{status:'Completed',paymentMethod:'Cash'});
 expect(JSON.stringify(await repo.getAllOutbox('a'))).not.toMatch(/managerPin|password/);
});
it('keeps separate KOT versions across stale snapshots and prices the queued add-on before payment',async()=>{
 await repo.recordAddonOffline('a',order.id,'extra',[item],1);
 const first=await repo.recordKitchen('a',order.id,'extra','Preparing',1);
 await repo.recordKitchen('a',order.id,'extra','Ready',2);
 await repo.saveOrders('a',[order]);
 const current:any=(await repo.getOrders('a'))[0];
 expect(current.running.batches.map((b:any)=>b.status)).toEqual(['Pending','Ready']);
 expect(first.endpoint).toBe('/api/orders/order/kot/extra/status');
 await expect(repo.recordPaymentOffline('a',order.id,{paymentMethod:'Cash',status:'Completed',expectedTotal:105,cashReceived:300})).rejects.toThrow(/Bill changed/);
 const payment=await repo.recordPaymentOffline('a',order.id,{paymentMethod:'Cash',status:'Completed',expectedTotal:210,cashReceived:300});
 expect(payment.payload).toMatchObject({expectedVersion:2,amount:210,cashReceived:300});
 await expect(repo.recordAddonOffline('a',order.id,'late',[item],2)).rejects.toThrow(/already recorded/);
});
it('serializes simultaneous payment attempts and refuses a second payment after confirmation',async()=>{
 const pay=()=>repo.recordPaymentOffline('a',order.id,{paymentMethod:'Cash',status:'Completed',cashReceived:105});
 const attempts=await Promise.allSettled([pay(),pay()]);
 expect(attempts.filter(a=>a.status==='fulfilled')).toHaveLength(1);
 const [command]=await repo.getAllOutbox('a');
 await repo.updateEntityWithCanonical('a','payment',order.id,{...order,paidAt:new Date().toISOString(),status:'Completed',paymentMethod:'Cash'});
 await repo.updateOutboxStatus(command.id,'SYNCED');
 await expect(pay()).rejects.toThrow(/closed/);
});
it('queues legacy service at the version after both kitchen transitions and never marks it paid',async()=>{
 await repo.putOrder('a',{...order,running:undefined});
 await repo.recordKitchen('a',order.id,undefined,'Preparing',1);
 await repo.recordKitchen('a',order.id,undefined,'Ready',2);
 const served=await repo.recordKitchen('a',order.id,undefined,'Served',3);
 expect(served).toMatchObject({method:'POST',endpoint:'/api/orders/order/serve',payload:{version:3}});
 const bill:any=(await repo.getOrders('a'))[0];
 expect(bill.servedAt).toBeTruthy();
 expect(bill.paidAt).toBeUndefined();
});

import {ApiClient} from '../src/features/shared/services/api';
import {posDestination,LEGACY_HOST} from '../src/posRouting';

const readySnapshot=()=>({...order,version:3,status:'Ready',running:{...order.running,
 batches:[{...order.running.batches[0],status:'Ready',version:3}]}});
const paidSnapshot=()=>({...readySnapshot(),status:'Completed',paidAt:new Date().toISOString(),paymentMethod:'Cash',version:4});

it('repairs an old mobile queue after another terminal prepared and paid',async()=>{
 const first=await repo.recordKitchen('a','order','initial','Preparing',1);
 await repo.recordKitchen('a','order','initial','Ready',2);
 await repo.recordOutboxFailure(first.id,'stale','conflict');
 await repo.saveOrders('a',[paidSnapshot()]);
 expect((await repo.getAllOutbox('a')).map(q=>q.status)).toEqual(['SYNCED','SYNCED']);
 await repo.saveOrders('a',[order]);
 expect((await repo.getOrders('a'))[0]).toMatchObject({status:'Completed',paymentMethod:'Cash'});
});

it('resolves a 409 only from the matching server KOT and preserves unrelated orders',async()=>{
 await repo.putOrder('a',{...order,id:'other'});
 await repo.recordKitchen('a','order','initial','Preparing',1);
 const fetchFn=vi.fn().mockResolvedValueOnce(Response.json({success:false},{status:409}))
   .mockResolvedValueOnce(Response.json({success:true,data:readySnapshot()}));
 const result=await OfflineSyncEngine.syncNow('a',{repository:repo,fetchFn});
 expect(result.synced).toBe(1);
 expect(fetchFn.mock.calls[1][0]).toBe('/api/orders/order');
 expect(await repo.getOrders('a')).toHaveLength(2);
 expect((await repo.getOrders('a')).find(o=>o.id==='order')?.status).toBe('Ready');
});

it('never treats a paid order as proof of kitchen work or a second cash receipt',async()=>{
 const kot=await repo.recordKitchen('a','order','initial','Preparing',1);
 await repo.recordOutboxFailure(kot.id,'stale','conflict');
 const payment=await repo.recordPaymentOffline('a','order',{status:'Completed',paymentMethod:'Cash'});
 await repo.saveOrders('a',[{...paidSnapshot(),running:order.running}]);
 expect((await repo.getOrders('a'))[0].status).toBe('Completed');
 expect((await repo.getAllOutbox('a')).find(q=>q.id===kot.id)?.status).toBe('conflict');
 await repo.saveOrders('a',[paidSnapshot()]);
 const request=vi.fn();
 await OfflineSyncEngine.syncNow('a',{repository:repo,fetchFn:request});
 expect(request).not.toHaveBeenCalled();
 expect((await repo.getAllOutbox('a')).find(q=>q.id===payment.id)).toMatchObject({status:'conflict',payload:payment.payload});
 await expect(repo.retryOperation('a',payment.id)).rejects.toThrow('already paid');
});

it('retains a new offline order and add-on while showing the verified paid total',async()=>{
 const addon=await repo.recordAddonOffline('a',order.id,'extra',[item],1);
 await repo.recordOrderOffline('a',{...order,id:'local-only'});
 await repo.saveOrders('a',[paidSnapshot()]);
 const rows=await repo.getOrders('a');
 expect(rows.find(o=>o.id==='order')).toMatchObject({status:'Completed',total:105});
 expect(rows.some(o=>o.id==='local-only')).toBe(true);
 expect((await repo.getAllOutbox('a')).find(q=>q.id===addon.id)).toMatchObject({status:'conflict',payload:addon.payload});
});

it.each(['a','b'])('401 retries once with the same key only for the same session and store %s',async tenantId=>{
 ApiClient.setSessionId('active');
 try {
  await repo.recordKitchen('a','order','initial','Preparing',1);
  const fetchFn=vi.fn().mockResolvedValueOnce(Response.json({success:false},{status:401}))
   .mockResolvedValueOnce(Response.json({success:true,session:{tenantId,sessionId:'active'}}))
   .mockResolvedValueOnce(Response.json({success:true,data:readySnapshot()}));
  const result=await OfflineSyncEngine.syncNow('a',{repository:repo,fetchFn});
  expect(fetchFn.mock.calls[1][0]).toBe('/api/auth/session/current');
  if(tenantId==='a'){
   expect(result.synced).toBe(1);
   expect(fetchFn.mock.calls[2][1].headers['Idempotency-Key']).toBe(fetchFn.mock.calls[0][1].headers['Idempotency-Key']);
  } else {
   expect(fetchFn).toHaveBeenCalledTimes(2);
   expect((await repo.getAllOutbox('a'))[0].status).toBe('auth_error');
  }
 } finally {ApiClient.setSessionId(null);}
});

it('only switches a legacy device after a successful empty queue check',async()=>{
 const url=new URL('https://'+LEGACY_HOST+'/login?tenant=demo');
 expect(await posDestination(url,true,async()=>true)).toBeUndefined();
 expect(await posDestination(url,false,async()=>false)).toBeUndefined();
 expect(await posDestination(url,true,async()=>{throw Error('unavailable')})).toBeUndefined();
 expect(await posDestination(url,true,async()=>false)).toBe('https://app.aatmyampos.in/login?tenant=demo');
 expect(await posDestination(new URL('/login?token=private',url),true,async()=>false)).toBeUndefined();
});
