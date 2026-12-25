import {describe,expect,it} from "vitest";
import {readFileSync} from "node:fs";
import {fileURLToPath} from "node:url";
const path=fileURLToPath(new URL("../src/features/saas/SaasAdminDashboard.tsx",import.meta.url));
const source=readFileSync(path,"utf8");
const billing=readFileSync(fileURLToPath(new URL("../src/features/saas/SubscriptionDesk.tsx",import.meta.url)),"utf8");
describe("SaaS Control Center billing and analytics",()=>{
  it("uses backend-provided tenants for subscription and analytics views",()=>{
    expect(source).toContain('activeAdminTab === "billing"');
    expect(source).toContain('activeAdminTab === "analytics"');
    expect(source).toContain("tenants={localTenants}");
    expect(billing).toContain("t.usage?.monthlyOrders");
  });
  it("does not display owner PINs or fabricated contact placeholders",()=>{
    expect(source).not.toContain("Owner PIN: {t.ownerPin}");
    expect(source).not.toContain("demo@veggiepos.com");
    expect(source).not.toContain('{t.ownerPhone || "9876543210"}');
  });
  it("keeps manual receipts separate from payment collection",()=>{
    expect(billing).toContain("This change will not collect payment or create an invoice.");
    expect(source).toContain("There is no support ticket inbox connected yet");
  });
});
