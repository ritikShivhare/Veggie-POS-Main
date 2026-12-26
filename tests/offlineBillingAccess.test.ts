import {afterEach, expect, it, vi} from 'vitest';
import {PLAN_LIMITS} from '../shared/planCatalog';
import {requireBillingAccess} from '../src/features/shared/services/billingAccess';
import {ApiClient} from '../src/features/shared/services/api';
afterEach(()=>{vi.unstubAllGlobals();vi.restoreAllMocks()});
it('allows paid offline sales but blocks expired and Free sessions',async()=>{
 vi.stubGlobal('navigator',{onLine:false});
 for(const plan of [PLAN_LIMITS.pro,PLAN_LIMITS.enterprise])await requireBillingAccess('a',plan);
 for(const plan of [PLAN_LIMITS.free,undefined,{...PLAN_LIMITS.pro,offlineUntil:'2020-01-01'}])
  await expect(requireBillingAccess('a',plan)).rejects.toThrow(/Internet required/);
});
it('requires a fresh response for the right tenant on online-only plans',async()=>{
 vi.stubGlobal('navigator',{onLine:true});
 const check=vi.spyOn(ApiClient,'authenticatedFetch').mockResolvedValueOnce(Response.json({tenantId:'a'})).mockResolvedValueOnce(Response.json({tenantId:'b'})).mockRejectedValueOnce(new Error('offline'));
 await requireBillingAccess('a',PLAN_LIMITS.free)
 for(let i=0;i<2;i++)await expect(requireBillingAccess('a',PLAN_LIMITS.free)).rejects.toThrow(/Cannot verify/);
 expect(check).toHaveBeenCalledTimes(3)
})
