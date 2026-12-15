// @vitest-environment jsdom
import React,{act} from 'react';
import {createRoot,Root} from 'react-dom/client';
import {beforeEach,afterEach,it,expect,vi} from 'vitest';
vi.mock('../src/features/shared/services/api',()=>({ApiClient:{getSessionId:()=> 'backend-session',generateIdempotencyKey:()=> 'checkout-ui-test'}}));
import {BillingSettings} from '../src/features/shared/components/BillingSettings';
let host:HTMLDivElement,root:Root;const network=vi.fn();
const data={success:true,subscription:{plan:'free',cycleStart:'2026-01-01',cycleEnd:'2026-01-31',inventoryFrozen:true,trialUsed:true},usage:{staffCount:0,monthlyOrders:1,openKots:1},limits:{staffCount:3,monthlyOrders:30},links:[{id:'invoice-1',plan:'pro',amount:999,status:'ACTIVE',expiresAt:'2026-12-01'}]};
beforeEach(()=>{(globalThis as any).IS_REACT_ACT_ENVIRONMENT=true;network.mockReset();vi.stubGlobal('fetch',network);host=document.createElement('div');document.body.append(host);root=createRoot(host);});
afterEach(async()=>{await act(async()=>root.unmount());host.remove();vi.unstubAllGlobals();});
const reply=(body:any,ok=true)=>({ok,json:async()=>body});
it('shows matching Owner-plus-staff limits and checks payment on backend before changing access',async()=>{
 network.mockResolvedValue(reply(data));await act(async()=>root.render(<BillingSettings tenantId="restaurant"/>));
 expect(host.textContent).toContain('Owner + 25 staff');expect(host.textContent).toContain('₹1999 / 30 days');expect(host.textContent).toContain('read-only');
 const check=Array.from(host.querySelectorAll('button')).find(b=>b.textContent==='Check Payment Status')!;
 network.mockResolvedValueOnce(reply({success:true,link:{status:'PAID'}})).mockResolvedValue(reply({...data,subscription:{...data.subscription,plan:'pro',inventoryFrozen:false}}));
 await act(async()=>check.click());
 expect(network).toHaveBeenCalledWith('/api/billing/check-payment-status',expect.objectContaining({method:'POST',credentials:'include',body:JSON.stringify({linkId:'invoice-1'})}));
 expect(host.textContent).not.toContain('Inventory is read-only');
 expect(host.textContent).toContain('Payment confirmed.');
});
it.each([
 ['CREATING','Cashfree has no payment link for this checkout yet.'],
 ['ACTIVE','The payment link is ready and awaiting payment.'],
 ['PARTIALLY_PAID','Cashfree reports a partial payment.'],
])('shows the result of Check Payment Status when Cashfree returns %s',async(status,message)=>{
 const link={...data.links[0],status};
 network.mockResolvedValueOnce(reply(data));
 await act(async()=>root.render(<BillingSettings tenantId="restaurant"/>));
 const check=Array.from(host.querySelectorAll('button')).find(b=>b.textContent==='Check Payment Status')!;
 network.mockResolvedValueOnce(reply({success:true,link})).mockResolvedValue(reply({...data,links:[link]}));
 await act(async()=>check.click());
 expect(host.textContent).toContain(message);
});
it('displays the provider status and support reference when checkout fails',async()=>{
 network.mockResolvedValueOnce(reply({...data,links:[]}));
 await act(async()=>root.render(<BillingSettings tenantId="restaurant"/>));
 const pay=Array.from(host.querySelectorAll('button')).find(b=>b.textContent==='Pay with Cashfree')!;
 network.mockResolvedValueOnce(reply({success:false,message:'Cashfree denied API access.',providerStatus:403,reference:'test-reference'},false))
  .mockResolvedValue(reply({...data,links:[]}));
 await act(async()=>pay.click());
 expect(host.querySelector('[role="alert"]')?.textContent).toContain('Cashfree denied API access. Reference test-reference (Cashfree HTTP 403).');
});
it.each(['Recover checkout','Check Payment Status'])('offers a fresh payment link after %s expires the pending checkout',async action=>{
 const pending = {...data.links[0],status:'CREATING',requestId:'old-checkout'};
 network.mockResolvedValueOnce(reply({...data,links:[pending]}));
 await act(async()=>root.render(<BillingSettings tenantId="restaurant"/>));
 const button = (label:string) => Array.from(host.querySelectorAll('button')).find(b=>b.textContent===label);
 network.mockResolvedValueOnce(reply({success:true,link:{...pending,status:'EXPIRED'}}))
  .mockResolvedValue(reply({...data,links:[{...pending,status:'EXPIRED'}]}));
 await act(async()=>button(action)!.click());
 expect(host.textContent).toContain('This checkout has expired. Select a plan to create a new payment link.');
 expect(button('Recover checkout')).toBeUndefined();
 expect(button('Check Payment Status')).toBeUndefined();
 network.mockClear();
 network.mockResolvedValueOnce(reply({success:true,link:{status:'CREATING'}}));
 await act(async()=>button('Pay with Cashfree')!.click());
 expect(network).toHaveBeenCalledWith('/api/billing/create-checkout-session',expect.objectContaining({
  headers:expect.objectContaining({'Idempotency-Key':'checkout-ui-test'}),
 }));
});
it('shows fetch errors and never invents an active/free subscription on failure',async()=>{
 network.mockResolvedValue(reply({success:false,message:'Database temporarily unavailable'},false));await act(async()=>root.render(<BillingSettings tenantId="restaurant"/>));
 expect(host.querySelector('[role="alert"]')?.textContent).toContain('Database temporarily unavailable');expect(host.textContent).not.toContain('Free Starter');
});
it('hides purchase buttons during Financial Review while retaining status reconciliation',async()=>{
 network.mockResolvedValue(reply({...data,subscription:{...data.subscription,financialReview:true}}));await act(async()=>root.render(<BillingSettings tenantId="restaurant"/>));
 expect(host.textContent).toContain('Financial Review');expect(host.textContent).not.toContain('Pay with Cashfree');expect(host.textContent).toContain('Check Payment Status');
});
it('places the no-proration Elite note beside the upgrade button',async()=>{
 network.mockResolvedValue(reply({...data,subscription:{...data.subscription,plan:'pro'}}));await act(async()=>root.render(<BillingSettings tenantId="restaurant"/>));
 const eliteHeading=Array.from(host.querySelectorAll('h3')).find(h=>h.textContent==='Enterprise Elite')!;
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
