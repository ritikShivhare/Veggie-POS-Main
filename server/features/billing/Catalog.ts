import { Database } from "../shared/database";
import {
  defaults,
  featureNames,
  ids,
  normalizePlan,
  type Config,
  type PlanId,
  type Plan,
} from "../../../shared/planCatalog";
const db = () => Database.getInstance();
const root = "saas-admin",
  key = "pricing_versions_v1";
type Version = {
  config: Config;
  at: number;
  mode: "renewal" | "new" | "immediate";
  actor: string;
  created: number;
};
type Store = { revision: number; versions: Version[]; draft?: Config };
export async function catalog(): Promise<Store> {
  const stored = await db().readPricingPolicy<Store>();
  if (stored) {
    // Read old drafts, scheduled plans and rollback snapshots without rewriting history.
    for (const config of [...stored.versions.map(v => v.config), stored.draft]) {
      if (!config) continue;
      for (const id of ids) {
        if (config.plans[id].features.offlineBilling === undefined)
          config.plans[id] = normalizePlan(id, config.plans[id]);
      }
    }
    return stored;
  }
  return (
    {
      revision: 0,
      versions: [
        {
          config: defaults,
          at: 0,
          mode: "renewal",
          actor: "Original plans",
          created: 0,
        },
      ],
    }
  );
}
export function active(s: Store, now = Date.now()) {
  return s.versions.filter((v) => v.at <= now).at(-1)!;
}
export async function published() {
  return active(await catalog()).config;
}
function check(ok: any, msg = "Invalid pricing settings") {
  if (!ok) throw Object.assign(new Error(msg), { status: 400 });
}
function int(n: any, min = 0, max = 100000) {
  check(Number.isInteger(n) && n >= min && n <= max);
  return n;
}
export function validate(c: Config) {
  check(
    c?.plans &&
      c.trial &&
      Array.isArray(c.coupons) &&
      Array.isArray(c.overrides),
  );
  for (const id of ids) {
    const p = c.plans[id];
    check(p?.features);
    int(p.price, id === "free" ? 0 : 1, id === "free" ? 0 : 100000);
    int(p.staffCount, 0, 1000);
    int(p.deviceLimit, 0, 1000);
    for (const k of Object.keys(featureNames))
      check(typeof p.features[k] === "boolean");
    c.plans[id] = normalizePlan(id, p);
  }
  check(
    ["pro", "enterprise"].includes(c.trial.plan) &&
      typeof c.trial.enabled === "boolean",
  );
  int(c.trial.days, 1, 365);
  const codes = new Set();
  for (const a of c.coupons) {
    check(
      typeof a.code === "string" &&
        /^[A-Z0-9_-]{3,30}$/.test(a.code) &&
        !codes.has(a.code),
      "Use unique coupon codes (3–30 uppercase characters)",
    );
    codes.add(a.code);
    check(
      ["percent", "fixed"].includes(a.kind) &&
        ["pro", "enterprise", "both"].includes(a.plan) &&
        typeof a.enabled === "boolean" &&
        typeof a.newOnly === "boolean",
    );
    int(a.value, 1, a.kind === "percent" ? 100 : 100000);
    int(a.max);
    int(a.limit, 1);
    int(a.perStore, 1, a.limit);
    check(
      [a.from, a.until].every(
        (d) => /^\d{4}-\d\d-\d\d$/.test(d) && Number.isFinite(Date.parse(d)),
      ) && a.from <= a.until,
      "Check coupon dates",
    );
  }
  for (const o of c.overrides)
    check(
      typeof o.tenant === "string" &&
        o.tenant &&
        Object.hasOwn(featureNames, o.key) &&
        typeof o.enabled === "boolean",
    );
  return {
    plans: Object.fromEntries(
      ids.map((i) => [i, c.plans[i]]),
    ) as Config["plans"],
    trial: { enabled: c.trial.enabled, days: c.trial.days, plan: c.trial.plan },
    coupons: c.coupons,
    overrides: c.overrides,
  };
}
export async function change(body: any, actor: string) {
  return db().runTransaction(root, async () => {
    const s = await catalog();
    check(
      s.revision === body.revision,
      "Settings changed. Reload before saving.",
    );
    const now = Date.now();
    if (body.action === "draft") s.draft = validate(body.config);
    else if (body.action === "cancel") {
      check(s.versions.at(-1)!.at > now);
      s.versions.pop();
    } else {
      check(
        body.action === "publish" &&
          ["renewal", "new", "immediate"].includes(body.mode),
      );
      const at = body.at ? Date.parse(body.at) : now;
      check(
        at >= now && s.versions.at(-1)!.at <= now,
        "Choose a future date or cancel the pending publication first.",
      );
      s.versions.push({
        config: validate(body.config),
        actor,
        mode: body.mode,
        at,
        created: now,
      });
      delete s.draft;
    }
    s.revision++;
    await db().saveObject(root, key, s);
    return s;
  });
}
export function offer(s: Store, id: PlanId, sub: any) {
  const current = active(s);
  if (
    current.mode === "new" &&
    sub.plan === id &&
    id !== "free" &&
    !sub.trialEndsAt &&
    Date.parse(sub.accessStartedAt || "1970-01-01") < current.at
  )
    return normalizePlan(id, sub.limits || sub.terms?.plan || defaults.plans[id]);
  return current.config.plans[id];
}
export async function effective(tenant: string, sub: any) {
  const s = await catalog(),
    v = active(s),
    id = sub.plan as PlanId;
  const terms = [sub.terms, ...(sub.renewals || [])]
    .filter((t) => t && t.id === id && t.start <= Date.now())
    .at(-1);
  const since = terms?.issued ?? (Date.parse(sub.accessStartedAt) || 0);
  let plan = terms?.plan || defaults.plans[id];
  if (id === "free") plan = v.config.plans.free;
  else
    for (const entry of s.versions) {
      if (entry.at > Date.now()) break;
      if (!terms && entry.at <= since) plan = entry.config.plans[id];
      if (entry.mode === "immediate" && entry.at > since)
        plan = { ...entry.config.plans[id], price: plan.price };
    }
  const features = { ...plan.features };
  for (const o of v.config.overrides)
    if (o.tenant === tenant) features[o.key] = o.enabled;
  return normalizePlan(id, { ...plan, features });
}
export type Claim = {
  tenant: string;
  request: string;
  code: string;
  amount: number;
  price: number;
  at: number;
  plan: PlanId;
  terms: Plan;
  paid?: boolean;
};
export async function claims() {
  return (await db().getObject<Claim[]>(root, "coupon_claims")) || [];
}
export async function quote(
  tenant: string,
  sub: any,
  plan: PlanId,
  request: string,
  input: string,
  reserve = true,
) {
  const code = String(input || "")
    .trim()
    .toUpperCase();
  async function calculate() {
    const s = await catalog(),
      terms = offer(s, plan, sub),
      price = terms.price,
      at = Date.now();
    const row: Claim = {
      tenant,
      request,
      code,
      price,
      amount: price,
      at,
      plan,
      terms,
    };
    if (!code) return row;
    const list = await claims(),
      old = list.find((r) => r.tenant === tenant && r.request === request);
    if (old && reserve) {
      check(
        old.plan === plan && old.code === code,
        "Checkout reference already used",
      );
      return old;
    }
    const day = new Date(at + 19800000).toISOString().slice(0, 10);
    const c = active(s).config.coupons.find(
      (a) =>
        a.enabled &&
        a.code === code &&
        a.from <= day &&
        day <= a.until &&
        (a.plan === "both" || a.plan === plan),
    );
    if (
      !c ||
      (c.newOnly &&
        (sub.paidUntil ||
          sub.lastPaidPlan ||
          (sub.plan !== "free" && !sub.trialEndsAt)))
    )
      throw Object.assign(
        new Error("Coupon unavailable for this restaurant or plan"),
        { status: 400 },
      );
    const used = list.filter((a) => a.code === code);
    check(
      used.length < c.limit &&
        used.filter((a) => a.tenant === tenant).length < c.perStore,
      "Coupon limit reached or checkout pending",
    );
    row.amount =
      (price * 100 -
        Math.min(
          c.max ? c.max * 100 : Infinity,
          c.kind === "percent" ? price * c.value : c.value * 100,
        )) /
      100;
    check(row.amount >= 1, "Coupon must leave at least ₹1 payable");
    if (reserve) await db().saveObject(root, "coupon_claims", [...list, row]);
    return row;
  }
  return code && reserve ? db().runTransaction(root, calculate) : calculate();
}
export async function settleClaim(
  tenant: string,
  request: string,
  status: string,
) {
  await db().runTransaction(root, async () => {
    const rows = await claims(),
      r = rows.find((x) => x.tenant === tenant && x.request === request);
    if (!r) return;
    if (status === "PAID") r.paid = true;
    else if (!r.paid && ["CANCELLED", "EXPIRED"].includes(status))
      rows.splice(rows.indexOf(r), 1);
    else return;
    await db().saveObject(root, "coupon_claims", rows);
  });
}
