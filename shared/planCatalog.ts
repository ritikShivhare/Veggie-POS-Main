export type PlanId = "free" | "pro" | "enterprise";

function plan(
  id: PlanId,
  label: string,
  price: number,
  staffCount: number,
  highlights: string[],
) {
  const paid = id !== "free";
  const elite = id === "enterprise";
  return {
    label,
    price,
    staffCount,
    deviceLimit: 0,
    currency: "INR",
    monthlyOrders: -1,
    priceId: id === "enterprise" ? "price_ent" : "price_" + id,
    highlights: [
      "Unlimited orders",
      "Owner + " +
        staffCount +
        " staff " +
        (staffCount === 1 ? "login" : "logins"),
      ...highlights,
    ],
    features: {
      posTerminal: true,
      offlineBilling: paid,
      menu: true,
      basicReports: paid,
      advancedInventory: paid,
      recipes: paid,
      autoStock: paid,
      crm: paid,
      discounts: paid,
      floorMap: paid,
      loyalty: elite,
      staffManagement: elite,
      shifts: elite,
      comparativeAnalytics: elite,
      aiCopilot: elite,
      dedicatedSupport: elite,
    },
  };
}
export const PLAN_LIMITS = {
  free: plan("free", "Free Starter", 0, 1, [
    "POS billing & GST",
    "KOT & kitchen display",
    "Menu management",
    "Cash & UPI",
    "Thermal printing",
  ]),
  pro: plan("pro", "Growth Pro", 499, 3, [
    "Everything in Free",
    "Offline Billing",
    "Dashboard & sales reports",
    "Inventory & recipes",
    "Auto stock deduction",
    "Customer database & history",
    "Floor map & discounts",
  ]),
  enterprise: plan("enterprise", "Business Elite", 999, 15, [
    "Everything in Pro",
    "Offline Billing",
    "Staff management & permissions",
    "Attendance & shifts",
    "Cashier closing",
    "Loyalty rewards & redemption",
    "Comparative analytics",
  ]),
};
export function planFor(id?: string) {
  return PLAN_LIMITS[id === "enterprise" || id === "pro" ? id : "free"];
}
export const loginRoles = ["Cashier", "Waiter", "Chef", "Manager"];
export function fixedPermissions(role: string, paid: boolean) {
  return role === "Manager" && paid
    ? ["billing", "inventory", "reports"]
    : ["billing"];
}

export const featureNames = {
  offlineBilling: "Offline Billing",
  menu: "Menu management",
  basicReports: "Dashboard & sales reports",
  advancedInventory: "Inventory",
  recipes: "Recipe & BOM mapping",
  autoStock: "Auto stock deduction",
  crm: "Customer database & history",
  discounts: "Discounts",
  floorMap: "Floor map",
  loyalty: "Loyalty rewards & redemption",
  staffManagement: "Staff management & permissions",
  shifts: "Attendance & shifts",
  comparativeAnalytics: "Comparative analytics",
  aiCopilot: "AI business reports",
};
export const dependencies = {
  recipes: "advancedInventory",
  autoStock: "recipes",
  loyalty: "crm",
  shifts: "staffManagement",
  comparativeAnalytics: "basicReports",
  aiCopilot: "basicReports",
};
export type Plan = typeof PLAN_LIMITS.free & { offlineUntil?: string };
export const ids = Object.keys(PLAN_LIMITS) as PlanId[];
export function normalizePlan(id: PlanId, input: Plan): Plan {
  const base = PLAN_LIMITS[id],
    features = { ...base.features };
  for (const k of Object.keys(featureNames))
    (features as any)[k] = (input.features[k] ?? base.features[k]) === true;
  for (const [k, parent] of Object.entries(dependencies))
    if (!features[parent]) features[k] = false;
  const { staffCount, deviceLimit } = input;
  const highlights = [
    "Unlimited orders",
    "Owner + " +
      staffCount +
      " staff " +
      (staffCount === 1 ? "login" : "logins"),
    ...(deviceLimit
      ? [deviceLimit + " active device" + (deviceLimit === 1 ? "" : "s")]
      : []),
    "POS billing & GST",
    "KOT & kitchen display",
  ];
  for (const [k, v] of Object.entries(featureNames)) {
    if (!features[k] || ["recipes", "aiCopilot"].includes(k)) continue;
    highlights.push(
      k === "advancedInventory" && features.recipes ? "Inventory & recipes" : v,
    );
  }
  return {
    ...base,
    price: input.price,
    staffCount,
    deviceLimit,
    features,
    highlights,
  };
}
export const trialDefaults = {
  plan: "pro" as "pro" | "enterprise",
  days: 14,
  enabled: true,
};
export type Coupon = {
  code: string;
  kind: "percent" | "fixed";
  value: number;
  max: number;
  limit: number;
  perStore: number;
  from: string;
  until: string;
  plan: "pro" | "enterprise" | "both";
  newOnly: boolean;
  enabled: boolean;
};
export type Config = {
  plans: typeof PLAN_LIMITS;
  trial: typeof trialDefaults;
  coupons: Coupon[];
  overrides: { tenant: string; key: string; enabled: boolean }[];
};
export const defaults: Config = {
  plans: PLAN_LIMITS,
  trial: trialDefaults,
  coupons: [],
  overrides: [],
};
