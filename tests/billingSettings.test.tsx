// @vitest-environment jsdom
import React,{act} from 'react';
import {createRoot,Root} from 'react-dom/client';
import {beforeEach,afterEach,it,expect,vi} from 'vitest';
vi.mock('../src/features/shared/services/api',()=>({ApiClient:{getSessionId:()=> 'backend-session',generateIdempotencyKey:()=> 'checkout-ui-test'}}));
import {BillingSettings} from '../src/features/shared/components/BillingSettings';
let host:HTMLDivElement,root:Root;const network=vi.fn();
import {PLAN_LIMITS} from '../shared/planCatalog';
const data={success:true,subscription:{plan:'free',cycleStart:'2026-01-01',cycleEnd:'2026-01-31',inventoryFrozen:true,trialUsed:true},usage:{staffCount:0,monthlyOrders:1,openKots:1},limits:PLAN_LIMITS.free,links:[{id:'invoice-1',plan:'pro',amount:PLAN_LIMITS.pro.price,status:'ACTIVE',expiresAt:'2026-12-01'}]};
beforeEach(()=>{(globalThis as any).IS_REACT_ACT_ENVIRONMENT=true;network.mockReset();vi.stubGlobal('fetch',network);host=document.createElement('div');document.body.append(host);root=createRoot(host);});
afterEach(async()=>{await act(async()=>root.unmount());host.remove();vi.unstubAllGlobals();});
const reply=(body:any,ok=true)=>({ok,json:async()=>body});
it('shows matching Owner-plus-staff limits and checks payment on backend before changing access',async()=>{
 network.mockResolvedValue(reply(data));await act(async()=>root.render(<BillingSettings tenantId="restaurant"/>));
 expect(host.textContent).toContain('Owner + 15 staff');expect(host.textContent).toContain('₹999 / 30 days');expect(host.textContent).toContain('read-only');
 const check=Array.from(host.querySelectorAll('button')).find(b=>b.textContent==='Check Payment Status')!;
 network.mockResolvedValueOnce(reply({success:true,link:{status:'PAID'}})).mockResolvedValue(reply({...data,subscription:{...data.subscription,plan:'pro',inventoryFrozen:false}}));
 await act(async()=>check.click());
 expect(network).toHaveBeenCalledWith('/api/billing/check-payment-status',expect.objectContaining({method:'POST',credentials:'include',body:JSON.stringify({linkId:'invoice-1'})}));
 expect(host.textContent).not.toContain('Inventory is read-only');
});
it('shows fetch errors and never invents an active/free subscription on failure',async()=>{
 network.mockResolvedValue(reply({success:false,message:'Database temporarily unavailable'},false));await act(async()=>root.render(<BillingSettings tenantId="restaurant"/>));
 expect(host.querySelector('[role="alert"]')?.textContent).toContain('Database temporarily unavailable');expect(host.textContent).not.toContain('Free Starter');
});
it('checks an expired recovery without resubmitting checkout or requiring contact details', async () => {
 const pending = {...data.links[0], status:'CREATING', expiresAt:'2000-01-01'};
 const expired = {...pending, status:'EXPIRED'};
 network.mockResolvedValueOnce(reply({...data, links:[pending]}))
  .mockResolvedValueOnce(reply({success:true, link:expired}))
  .mockResolvedValue(reply({...data, links:[expired]}));
 await act(async()=>root.render(<BillingSettings tenantId="restaurant"/>));
 const recover = Array.from(host.querySelectorAll('button')).find(button =>
  button.textContent==='Recover checkout' && !button.disabled)!;
 await act(async()=>recover.click());

 expect(network.mock.calls.map(([url])=>url)).toEqual([
  '/api/billing/subscription?tenantId=restaurant',
  '/api/billing/check-payment-status',
  '/api/billing/subscription?tenantId=restaurant',
 ]);
 expect(host.querySelector('[role="status"]')?.textContent).toContain('The previous checkout expired');
 expect(host.textContent).toContain('Pay with Cashfree');
});
it('hides purchase buttons during Financial Review while retaining status reconciliation',async()=>{
 network.mockResolvedValue(reply({...data,subscription:{...data.subscription,financialReview:true}}));await act(async()=>root.render(<BillingSettings tenantId="restaurant"/>));
 expect(host.textContent).toContain('Financial Review');expect(host.textContent).not.toContain('Pay with Cashfree');expect(host.textContent).toContain('Check Payment Status');
});
it('places the no-proration Elite note beside the upgrade button',async()=>{
 network.mockResolvedValue(reply({...data,subscription:{...data.subscription,plan:'pro'}}));await act(async()=>root.render(<BillingSettings tenantId="restaurant"/>));
 const eliteHeading=Array.from(host.querySelectorAll('h3')).find(h=>h.textContent==='Business Elite')!;
 expect(eliteHeading.parentElement?.textContent).toMatch(/fresh 30.day cycle.*no proration/i);
});
it('shows the Owner expired KOT recovery controls and sends the audit reason',async()=>{
 network.mockResolvedValue(reply({...data,expiredFrozenKots:[{id:'old-kot',orderNumber:'#OLD',total:125,settleUntil:'2026-01-01'}]}));await act(async()=>root.render(<BillingSettings tenantId="restaurant"/>));
 expect(host.textContent).toContain('Resolve expired trial KOTs');
 const reason=host.querySelector('input[aria-label="Recovery reason for #OLD"]') as HTMLInputElement;
 expect(reason).toBeTruthy();
 await act(async()=>{Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value')!.set!.call(reason,'Customer left without payment');reason.dispatchEvent(new Event('input',{bubbles:true}));});
 const close=Array.from(host.querySelectorAll('button')).find(b=>b.textContent==='Close unpaid')!;await act(async()=>close.click());
 expect(network).toHaveBeenCalledWith('/api/billing/frozen-kots/old-kot/recover',expect.objectContaining({method:'POST',body:JSON.stringify({action:'close',reason:'Customer left without payment'})}));
});

it('limits Free staff selection while letting the owner switch the active login',async()=>{
 const staffOptions = [
  {id:'cashier',name:'Cashier',status:'active'},
  {id:'manager',name:'Manager',status:'inactive'},
 ];
 network.mockResolvedValue(reply({...data,staffOptions}));
 await act(async()=>root.render(<BillingSettings tenantId="restaurant"/>));
 const [cashier,manager]=host.querySelectorAll<HTMLInputElement>('fieldset input[type="checkbox"]');
 expect(cashier.checked).toBe(true);
 expect(manager.disabled).toBe(true);
 await act(async()=>cashier.click());
 expect(manager.disabled).toBe(false);
 await act(async()=>manager.click());
 expect(cashier.disabled).toBe(true);
 await act(async()=>host.querySelector<HTMLButtonElement>('fieldset button')!.click());
 expect(network).toHaveBeenCalledWith('/api/billing/select-staff',expect.objectContaining({body:JSON.stringify({staffIds:['manager']})}));
});

it('requires an over-limit legacy selection to fit the current staff allowance before saving',async()=>{
 const staffOptions = ['cashier','manager'].map(id=>({id,name:id,status:'active'}));
 network.mockResolvedValue(reply({...data,staffOptions}));
 await act(async()=>root.render(<BillingSettings tenantId="restaurant"/>));
 const save=host.querySelector<HTMLButtonElement>('fieldset button')!;
 expect(save.disabled).toBe(true);
 await act(async()=>host.querySelector<HTMLInputElement>('fieldset input')!.click());
 expect(save.disabled).toBe(false);
});
