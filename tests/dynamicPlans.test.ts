import { beforeEach, afterEach, it, expect, vi } from "vitest";
import { defaults, normalizePlan } from "../shared/planCatalog";
import {
  catalog,
  change,
  published,
  quote,
  settleClaim,
  offer,
} from "../server/features/billing/Catalog";
import {
  getSubscription,
  activatePaidPlan,
  saveSubscription,
} from "../server/features/billing/SubscriptionLifecycle";
import { SessionService } from "../server/features/auth/SessionService";
import { Database } from "../server/features/shared/database";
import { requiredUpgrade } from "../server/features/billing/PlanAccess";
const db = Database.getInstance() as any,
  t = "test-policies";
let config = structuredClone(defaults);
beforeEach(() => {
  for (const key of [t, "saas-admin"]) {
    db.tablesByTenant[key] = {};
    db.objectsByTenant[key] = {};
  }
  config = structuredClone(defaults);
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-01-01"));
});
afterEach(() => vi.useRealTimers());
async function publish(options = {}) {
  return change(
    {
      revision: (await catalog()).revision,
      config,
      mode: "renewal",
      action: "publish",
      ...options,
    },
    "admin",
  );
}
it("isolates drafts and scheduled prices, rejects stale edits and restores an older configuration", async () => {
  config.plans.pro.price = 600;
  await publish({ action: "draft" });
  expect((await published()).plans.pro.price).toBe(499);
  await expect(publish({ revision: 0 })).rejects.toThrow(/Reload/);
  await publish({ at: "2026-01-02" });
  expect((await published()).plans.pro.price).toBe(499);
  vi.setSystemTime(new Date("2026-01-03"));
  expect((await published()).plans.pro.price).toBe(600);
  await publish({ config: (await catalog()).versions[0].config });
  expect((await published()).plans.pro.price).toBe(499);
});
it("preserves terms through early renewal then applies the paid snapshot at the boundary", async () => {
  await activatePaidPlan(t, "pro", new Date().toISOString(), "first");
  vi.setSystemTime(new Date("2026-01-04"));
  config.plans.pro.features.advancedInventory = false;
  config.plans.pro.price = 599;
  await publish();
  const old = await getSubscription(t);
  expect(old.limits.price).toBe(499);
  expect(old.limits.features.recipes).toBe(true);
  await activatePaidPlan(t, "pro", new Date().toISOString(), "second");
  expect((await getSubscription(t)).limits.features.autoStock).toBe(true);
  vi.setSystemTime(new Date("2026-02-01"));
  const next = await getSubscription(t);
  expect(next.limits.price).toBe(599);
  expect(next.limits.features.autoStock).toBe(false);
  expect(requiredUpgrade("/recipes", next)).toBeTruthy();
});
it("applies restaurant overrides and protects existing prices for new-only changes", async () => {
  await activatePaidPlan(t, "pro", new Date().toISOString(), "first");
  vi.setSystemTime(new Date("2026-01-02"));
  config.plans.pro.price = 700;
  config.overrides.push({ tenant: t, key: "loyalty", enabled: true });
  await publish({ mode: "new" });
  const sub = await getSubscription(t);
  expect(offer(await catalog(), "pro", sub).price).toBe(499);
  expect(sub.limits.features.loyalty).toBe(true);
  expect((await published()).plans.pro.features.loyalty).toBe(false);
});
it("reserves coupon capacity atomically and keeps verified claims", async () => {
  config.coupons.push({
    code: "HALF",
    kind: "percent",
    value: 50,
    max: 0,
    limit: 1,
    perStore: 1,
    from: "2026-01-01",
    until: "2026-01-02",
    plan: "pro",
    enabled: true,
    newOnly: true,
  });
  await publish();
  const sub = { plan: "free" };
  const r = await Promise.allSettled(
    ["a", "b"].map((id) => quote(id, sub, "pro", "checkout", "half")),
  );
  expect(r.filter((x) => x.status === "fulfilled")).toHaveLength(1);
  const winner = (r.find((x) => x.status === "fulfilled") as any).value;
  expect(winner.amount).toBe(249.5);
  await settleClaim(winner.tenant, "checkout", "PAID");
  await expect(quote(t, sub, "pro", "new", "HALF")).rejects.toThrow();
});
it("counts browsers separately from staff logins and never evicts existing sessions", async () => {
  config.plans.free.deviceLimit = 1;
  await publish();
  const service = SessionService.getInstance();
  const open = (key: string) =>
    service.createSession(
      t,
      "owner",
      "Owner",
      "Owner",
      "",
      "",
      [],
      undefined,
      key,
    );
  await open("one");
  await open("one");
  await expect(open("two")).rejects.toMatchObject({ status: 403 });
  expect(await service.getActiveSessions(t)).toHaveLength(2);
});
it("uses only approved public highlights with dependencies enforced", () => {
  for (const plan of Object.values(defaults.plans)) {
    const list = normalizePlan("enterprise", plan).highlights;
    expect(new Set(list).size).toBe(list.length);
    expect(list.join(" ")).not.toMatch(
      /Start Billing|Purchase Management|Running Bills|Multi-device Sync|AI Business Reports|Overtime Calculation/i,
    );
  }
});

it("upgrades legacy catalog, draft and paid terms without overriding a published opt-out",async()=>{
  for(const id of ['free','pro','enterprise']) delete config.plans[id].features.offlineBilling
  db.objectsByTenant['saas-admin'].pricing_versions_v1={revision:4,versions:[{config,at:0,mode:'renewal'}],draft:config}
  const store=await catalog()
  expect(store.draft?.plans.pro.features.offlineBilling).toBe(true)
  expect((await published()).plans.free.features.offlineBilling).toBe(false)
  await activatePaidPlan(t,'pro',new Date().toISOString(),'old',{id:'pro',start:0,issued:0,plan:config.plans.pro})
  expect((await getSubscription(t)).limits.features.offlineBilling).toBe(true)
  config=structuredClone(store.draft!)
  config.plans.pro.features.offlineBilling=false
  vi.advanceTimersByTime(1000)
  await publish()
  expect((await published()).plans.pro.highlights).not.toContain('Offline Billing')
  expect((await published()).plans.enterprise.highlights.filter(h=>h==='Offline Billing')).toHaveLength(1)
  expect((await getSubscription(t)).limits.features.offlineBilling).toBe(true)
  await publish({mode:'immediate'})
  expect((await getSubscription(t)).limits.features.offlineBilling).toBe(false)
})
