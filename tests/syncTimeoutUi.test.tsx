// @vitest-environment jsdom
import React,{act} from 'react';
import {createRoot} from 'react-dom/client';
import {vi,it,expect} from 'vitest';
import SyncQueueStatus from '../src/features/shared/components/SyncQueueStatus';
const mocks=vi.hoisted(()=>({queue:vi.fn(),read:vi.fn(),save:vi.fn(),drain:vi.fn()}));
vi.mock('../src/features/shared/services/api',()=>({ApiClient:{getTenantSync:mocks.read}}));
vi.mock('../src/features/shared/services/offline',()=>({
  offlineRepository:{getAllOutbox:mocks.queue,getSyncMetadata:async()=>({lastSyncedAt:new Date(Date.now()-60000).toISOString()}),saveOrders:mocks.save,resumeAuthOperations:vi.fn()},
  OutboxProcessor:{triggerDrain:mocks.drain},PAID_REVIEW:'payment review'
}));
it('keeps timeouts pending without replaying unverified changes and exposes genuine conflicts',async()=>{
 vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT',true);
 const host=document.createElement('div'),root=createRoot(host);
 const item={id:'bill',status:'failed',lastError:'Network timeout (15s exceeded)'};
 mocks.queue.mockResolvedValue([item]);
 mocks.read.mockResolvedValueOnce({success:false,error:'SYNC_UNREACHABLE'}).mockResolvedValueOnce({success:true,initialized:true,data:{orders:[]}});
 try{
  await act(async()=>root.render(<SyncQueueStatus tenantId="shop"/>));
  await act(async()=>host.querySelector('button')!.click());
  expect(host.querySelector('[role=status]')?.textContent).toContain('Pending');
  expect(host.textContent).not.toContain('sign in');
  expect(mocks.save).not.toHaveBeenCalled();
  expect(mocks.drain).not.toHaveBeenCalled();
  mocks.queue.mockResolvedValue([{...item,status:'conflict',lastError:'version mismatch'}]);
  await act(async()=>host.querySelector('button')!.click());
  expect(mocks.save).toHaveBeenCalledWith('shop',[],true);
  expect(mocks.drain).toHaveBeenCalledWith('shop');
  expect(host.querySelector('[role=status]')?.textContent).toContain('Failed');
 }finally{await act(async()=>root.unmount());vi.unstubAllGlobals()}
});
