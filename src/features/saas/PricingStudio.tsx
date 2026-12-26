import React, { useState, useEffect } from "react";
import {
  defaults,
  dependencies,
  featureNames,
  normalizePlan,
  ids,
  PlanId,
  Config,
  PLAN_LIMITS,
} from "../../../shared/planCatalog";

import { Check, Lock, History, Plus, Trash2 } from "lucide-react";
export const Offers = React.createContext(PLAN_LIMITS);
const tabs = [
  "Subscriptions",
  "Plans & Pricing",
  "Trials",
  "Coupons",
  "Change History",
];
const btn =
  "px-4 py-2 rounded-xl border border-slate-200 font-semibold bg-white hover:bg-slate-50 disabled:opacity-50";
const primary =
  "px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-semibold disabled:opacity-50";
const panel =
  "rounded-2xl border border-slate-200 p-5 bg-white space-y-4 shadow-sm";
const field =
  "mt-1 block w-full min-w-0 rounded-lg border border-slate-300 bg-white text-slate-900 px-3 py-2 text-sm";
function Toggle({ label, on, change, disabled = false }: any) {
  return (
    <div className="flex justify-between items-center gap-3 border-b border-slate-100 py-2">
      <span>{label}</span>
      <button
        type="button"
        aria-label={label}
        role="switch"
        aria-checked={on}
        disabled={disabled}
        onClick={() => change(!on)}
        className={
          "rounded-full w-11 h-6 p-1 shrink-0 transition disabled:opacity-40 " +
          (on ? "bg-emerald-600" : "bg-slate-300")
        }
      >
        <span
          className={
            "block w-4 h-4 rounded-full bg-white shadow transition " +
            (on ? "translate-x-5" : "")
          }
        />
      </button>
    </div>
  );
}
const stamp = (n: number) =>
  n
    ? new Date(n).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" }) + " IST"
    : "Original";
const describe = (c: Config) =>
  ids.map((i) => c.plans[i].label + " ₹" + c.plans[i].price).join(" · ");
function normalize(c: Config) {
  const next = structuredClone(c);
  for (const i of ids) next.plans[i] = normalizePlan(i, c.plans[i]);
  return next;
}
export function PricingStudio({ session, tenants, refresh, children }: any) {
  const [tab, select] = useState(0),
    [store, set] = useState<any>(),
    [draft, edit] = useState<Config>(defaults),
    [id, pick] = useState<PlanId>("pro"),
    [view, show] = useState(""),
    [mode, apply] = useState("renewal"),
    [date, schedule] = useState(""),
    [notice, tell] = useState(""),
    [busy, wait] = useState(false);

  const [, tick] = useState(0);
  useEffect(() => {
    const timer = setInterval(() => tick((n) => n + 1), 15000);
    return () => clearInterval(timer);
  }, []);
  const live =
    store?.versions.filter((v) => v.at <= Date.now()).at(-1)?.config ||
    defaults;
  const pending = store?.versions.at(-1)?.at > Date.now();
  async function load(action = "") {
    if (!session) return;
    wait(true);
    tell("");
    try {
      const r = await fetch("/api/admin/pricing", {
        method: action ? "POST" : "GET",
        headers: {
          "Content-Type": "application/json",
          "x-session-id": session,
          "x-tenant-id": "saas-admin",
        },
        cache: "no-store",
        body: action
          ? JSON.stringify({
              revision: store.revision,
              action,
              mode,
              at: date ? new Date(date).toISOString() : null,
              config: draft,
            })
          : undefined,
      });
      const result = await r.json();
      if (!r.ok) throw Error(result.message || "Could not save changes");
      const current = result.versions
        .filter((v) => v.at <= Date.now())
        .at(-1).config;
      set({ ...result, usage: result.usage || store?.usage || [] });
      edit(normalize(result.draft || current));
      show("");
      if (action) {
        tell(
          action === "draft"
            ? "Draft saved. Public pricing is unchanged."
            : action === "cancel"
              ? "Schedule cancelled."
              : date
                ? "Publication scheduled."
                : "Published successfully.",
        );
        if (action !== "draft") {
          schedule("");
          apply("renewal");
          void refresh();
        }
      }
    } catch (e: any) {
      tell(e.message);
    } finally {
      wait(false);
    }
  }
  useEffect(() => {
    if (session) void load();
  }, [session]);
  const p = draft.plans[id],
    trial = draft.trial;
  function update(fn: (c: Config) => void) {
    const c = structuredClone(draft);
    fn(c);
    edit(normalize(c));
    show("");
    tell("");
  }
  function plan(k: string, v: any) {
    update((c) => (c.plans[id][k] = v));
  }
  const changes = ids.flatMap((i) => {
    const a = live.plans[i],
      b = draft.plans[i];
    return Object.entries({
      ...a.features,
      price: a.price,
      staffCount: a.staffCount,
      deviceLimit: a.deviceLimit,
    }).flatMap(([key, value]) => {
      const next = key in b.features ? b.features[key] : b[key];
      return next === value
        ? []
        : [
            {
              i,
              key:
                featureNames[key] ||
                {
                  staffCount: "Staff",
                  deviceLimit: "Devices (0 = unlimited)",
                  price: "Price ₹",
                }[key],
              value,
              next,
            },
          ];
    });
  });
  const affected = tenants.filter(
    (t) =>
      changes.some((x) => x.i === t.plan) ||
      [...draft.overrides, ...live.overrides].some(
        (o) =>
          o.tenant === t.tenantId &&
          JSON.stringify(draft.overrides) !== JSON.stringify(live.overrides),
      ),
  );
  const options = (
    obj: any,
    k: string,
    label: string,
    values: string[],
    fn: any,
  ) => (
    <label>
      {label}
      <select
        className={field}
        value={obj[k]}
        onChange={(e) => fn(e.target.value)}
      >
        {values.map((v) => (
          <option key={v} value={v}>
            {PLAN_LIMITS[v]?.label || v}
          </option>
        ))}
      </select>
    </label>
  );
  const numeric = (label: string, n: number, fn: any, min = 0) => (
    <label>
      {label}
      <input
        type="number"
        min={min}
        className={field}
        value={n}
        onChange={(e) => fn(Number(e.target.value))}
      />
    </label>
  );
  return (
    <section className="space-y-5 text-sm text-slate-800 pb-8">
      <nav
        aria-label="Billing sections"
        className="flex gap-4 border-b overflow-x-auto"
      >
        {tabs.map((s, i) => (
          <button
            key={s}
            onClick={() => {
              select(i);
              show("");
            }}
            className={
              "whitespace-nowrap font-semibold p-3 border-b-2 " +
              (i === tab
                ? "text-emerald-700 border-emerald-600"
                : "border-transparent text-slate-600")
            }
          >
            {s}
          </button>
        ))}
      </nav>
      {tab === 0 ? (
        <Offers.Provider value={store ? live.plans : PLAN_LIMITS}>
          {children}
        </Offers.Provider>
      ) : (
        <>
          <div className="flex gap-2 items-center flex-wrap">
            <h2 className="font-bold text-2xl mr-auto">{tabs[tab]}</h2>
            <button className={btn} disabled={busy} onClick={() => load()}>
              Reload saved
            </button>
            {store && tab !== 4 && (
              <button
                className={btn}
                disabled={busy}
                onClick={() => {
                  edit(normalize(live));
                  apply("renewal");
                  schedule("");
                  show("");
                  tell("Draft reset locally. Save as Draft to keep it.");
                }}
              >
                Reset to live
              </button>
            )}
            {store && tab !== 4 && (
              <>
                <button
                  className={btn}
                  disabled={busy}
                  onClick={() => load("draft")}
                >
                  Save as Draft
                </button>
                <button className={btn} onClick={() => show("preview")}>
                  Preview Pricing Page
                </button>
                <button className={primary} onClick={() => show("review")}>
                  Review Changes
                </button>
              </>
            )}
          </div>
          {notice && (
            <p role="status" className="rounded-lg bg-slate-100 p-3">
              {notice}
            </p>
          )}
          {pending && (
            <p>
              Scheduled for {stamp(store.versions.at(-1).at)}{" "}
              <button
                disabled={busy}
                className={btn}
                onClick={() =>
                  confirm("Cancel scheduled publication?") && load("cancel")
                }
              >
                Cancel schedule
              </button>
            </p>
          )}
          {store && view === "preview" && (
            <div className={panel}>
              <h3 className="text-xl font-bold">
                Public cards · Draft preview
              </h3>
              <div className="grid md:grid-cols-3 gap-4">
                {ids.map((i) => {
                  const a = draft.plans[i];
                  return (
                    <article key={i} className="rounded-xl p-5 bg-stone-50">
                      <b>{a.label}</b>
                      <h3 className="font-bold text-2xl my-3">
                        ₹{a.price}{" "}
                        <small>{a.price ? "/ 30 days" : "Forever"}</small>
                      </h3>
                      {a.highlights.map((h) => (
                        <div key={h} className="py-1 flex gap-2">
                          <Check size={16} className="text-emerald-700" />
                          {h}
                        </div>
                      ))}
                    </article>
                  );
                })}
              </div>
              <button className={btn} onClick={() => show("")}>
                Close preview
              </button>
            </div>
          )}
          {store && view === "review" && (
            <section className={panel}>
              <h3 className="font-bold text-lg">
                Review publication · {affected.length} restaurants on affected
                plans
              </h3>
              {changes.map((x) => (
                <p key={x.i + x.key}>
                  {draft.plans[x.i].label} · {x.key}{" "}
                  <b>
                    {String(x.value)} → {String(x.next)}
                  </b>
                </p>
              ))}
              {["trial", "coupons", "overrides"]
                .filter(
                  (k) => JSON.stringify(live[k]) !== JSON.stringify(draft[k]),
                )
                .map((k) => (
                  <details key={k}>
                    <summary>Changed {k} · compare</summary>
                    <pre className="whitespace-pre-wrap break-all">
                      {JSON.stringify(live[k], null, 2)} →{" "}
                      {JSON.stringify(draft[k], null, 2)}
                    </pre>
                  </details>
                ))}
              <div className="grid md:grid-cols-2 gap-4">
                <label>
                  Apply paid plan changes
                  <select
                    className={field}
                    value={mode}
                    onChange={(e) => apply(e.target.value)}
                  >
                    <option value="renewal">Next Renewal</option>
                    <option value="new">New subscriptions only</option>
                    <option value="immediate">
                      Features & limits immediately
                    </option>
                  </select>
                </label>
                <label>
                  Publish at (local time, blank for now)
                  <input
                    type="datetime-local"
                    className={field}
                    value={date}
                    onChange={(e) => schedule(e.target.value)}
                  />
                </label>
              </div>
              <p className="bg-amber-50 rounded-xl p-3">
                Free plans and restaurant overrides change at publication.
                Trials and coupons apply to new requests. Issued links and paid
                validity stay unchanged.{" "}
                {mode === "immediate"
                  ? "Lower staff limits can block active staff access. Existing devices remain until sign-out."
                  : "Existing paid access is protected."}
              </p>
              <button
                className={primary}
                disabled={busy || pending}
                onClick={() => load("publish")}
              >
                {date ? "Schedule publication" : "Publish changes"}
              </button>{" "}
              <button className={btn} onClick={() => show("")}>
                Back to draft
              </button>
            </section>
          )}
          {store && tab === 1 && (
            <>
              <div className="grid md:grid-cols-3 gap-4">
                {ids.map((i) => {
                  const a = draft.plans[i];
                  return (
                    <button
                      key={i}
                      onClick={() => pick(i)}
                      className={
                        "text-left border rounded-2xl p-5 " +
                        (id === i
                          ? "bg-emerald-50 border-emerald-600 ring-1 ring-emerald-600"
                          : "bg-white border-slate-200")
                      }
                    >
                      <b>{a.label}</b>
                      {i === id && (
                        <Check className="float-right text-emerald-700" />
                      )}
                      <div className="my-2 text-3xl font-bold">
                        ₹{a.price}{" "}
                        <span className="text-sm font-normal">
                          {a.price ? "/ 30 days" : "forever"}
                        </span>
                      </div>
                      Owner + {a.staffCount} staff ·{" "}
                      {a.deviceLimit || "Unlimited"} devices
                    </button>
                  );
                })}
              </div>
              <div className="grid lg:grid-cols-2 gap-5 items-start">
                <section className={panel}>
                  <h3 className="text-lg font-bold">Edit {p.label}</h3>
                  <div className="grid grid-cols-2 gap-4">
                    {id === "free" ? (
                      <b>₹0 forever</b>
                    ) : (
                      numeric(
                        "Price (INR)",
                        p.price,
                        (v) => plan("price", v),
                        1,
                      )
                    )}
                    <span>
                      Billing cycle <Lock size={14} className="inline" />
                      <span className={field}>
                        {id === "free" ? "Forever" : "30 days"}
                      </span>
                    </span>
                    {numeric("Staff logins", p.staffCount, (v) =>
                      plan("staffCount", v),
                    )}
                    {numeric("Device limit", p.deviceLimit, (v) =>
                      plan("deviceLimit", v),
                    )}
                  </div>
                  <p>
                    Owner is separate. Device limit 0 means unlimited active
                    browsers. Orders are unlimited.
                  </p>
                  <hr />
                  <h3 className="font-bold">Restaurant feature overrides</h3>
                  <p>Applies across plans. Dependencies still apply.</p>
                  {draft.overrides.map((o, j) => (
                    <div key={j} className="space-y-2 border-t py-2">
                      <select
                        aria-label="Restaurant"
                        className={field}
                        value={o.tenant}
                        onChange={(e) =>
                          update(
                            (c) => (c.overrides[j].tenant = e.target.value),
                          )
                        }
                      >
                        {tenants.map((t) => (
                          <option value={t.tenantId} key={t.tenantId}>
                            {t.name || t.tenantId}
                          </option>
                        ))}
                      </select>
                      <select
                        aria-label="Feature"
                        className={field}
                        value={o.key}
                        onChange={(e) =>
                          update((c) => (c.overrides[j].key = e.target.value))
                        }
                      >
                        {Object.entries(featureNames).map(([k, v]) => (
                          <option key={k} value={k}>
                            {v}
                          </option>
                        ))}
                      </select>
                      <Toggle
                        label="Enabled"
                        on={o.enabled}
                        change={(v) =>
                          update((c) => (c.overrides[j].enabled = v))
                        }
                      />
                      <button
                        className={btn}
                        onClick={() => update((c) => c.overrides.splice(j, 1))}
                      >
                        Remove override
                      </button>
                    </div>
                  ))}
                  <button
                    className={btn}
                    disabled={!tenants.length}
                    onClick={() =>
                      update((c) =>
                        c.overrides.push({
                          tenant: tenants[0].tenantId,
                          key: "basicReports",
                          enabled: true,
                        }),
                      )
                    }
                  >
                    + Add override
                  </button>
                </section>
                <section className={panel}>
                  <h3 className="text-lg font-bold">Feature access</h3>
                  <div>
                    <p className="flex justify-between py-2">
                      POS billing & KOT <span>🔒 Included</span>
                    </p>
                    {Object.entries(featureNames).map(([k, label]) => (
                      <Toggle
                        key={k}
                        label={label}
                        disabled={
                          dependencies[k] && !p.features[dependencies[k]]
                        }
                        on={p.features[k]}
                        change={(v) =>
                          update((c) => (c.plans[id].features[k] = v))
                        }
                      />
                    ))}
                  </div>
                  <p className="text-xs">
                    Inventory enables recipe mapping, which enables auto
                    deduction. Loyalty requires customers. Attendance requires
                    staff management. Analytics and AI require reports.
                  </p>
                </section>
              </div>
            </>
          )}
          {store && tab === 2 && (
            <section className={panel}>
              <Toggle
                label="Offer one trial per eligible restaurant"
                on={trial.enabled}
                change={(v) => update((c) => (c.trial.enabled = v))}
              />
              {options(
                trial,
                "plan",
                "Trial plan",
                ["pro", "enterprise"],
                (v) => update((c) => (c.trial.plan = v)),
              )}
              {numeric(
                "Duration in days (1–365)",
                trial.days,
                (v) => update((c) => (c.trial.days = v)),
                1,
              )}
              <p>
                Returns to Free Starter on expiry. Extend an active trial in
                Subscriptions.
              </p>
            </section>
          )}
          {store && tab === 3 && (
            <>
              <button
                className={btn}
                onClick={() =>
                  update((c) =>
                    c.coupons.push({
                      code: "",
                      kind: "percent",
                      value: 10,
                      max: 0,
                      limit: 100,
                      perStore: 1,
                      from: new Date(Date.now() + 19800000)
                        .toISOString()
                        .slice(0, 10),
                      until: "",
                      plan: "both",
                      enabled: true,
                      newOnly: false,
                    }),
                  )
                }
              >
                <Plus className="inline" size={16} /> Create coupon
              </button>
              {draft.coupons.map((a, j) => {
                const put = (k: string, v: any) =>
                    update((c) => (c.coupons[j][k] = v)),
                  rows = store.usage.filter((r) => r.code === a.code),
                  paid = rows.filter((r) => r.paid);
                return (
                  <article className={panel} key={j}>
                    <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
                      <label>
                        Coupon code
                        <input
                          className={field}
                          value={a.code}
                          onChange={(e) =>
                            put("code", e.target.value.toUpperCase())
                          }
                        />
                      </label>
                      {options(
                        a,
                        "kind",
                        "Discount",
                        ["percent", "fixed"],
                        (v) => put("kind", v),
                      )}
                      {numeric(
                        a.kind === "percent" ? "Percentage" : "Amount ₹",
                        a.value,
                        (v) => put("value", v),
                        1,
                      )}
                      {numeric("Max ₹ (0 = uncapped)", a.max, (v) =>
                        put("max", v),
                      )}
                      {options(
                        a,
                        "plan",
                        "Plan",
                        ["both", "pro", "enterprise"],
                        (v) => put("plan", v),
                      )}
                      {["from", "until"].map((k) => (
                        <label key={k}>
                          {k} (IST)
                          <input
                            className={field}
                            type="date"
                            value={a[k]}
                            onChange={(e) => put(k, e.target.value)}
                          />
                        </label>
                      ))}
                      {numeric(
                        "Total uses",
                        a.limit,
                        (v) => put("limit", v),
                        1,
                      )}
                      {numeric(
                        "Per restaurant",
                        a.perStore,
                        (v) => put("perStore", v),
                        1,
                      )}
                    </div>
                    <Toggle
                      label="New customers only"
                      on={a.newOnly}
                      change={(v) => put("newOnly", v)}
                    />
                    <Toggle
                      label="Active"
                      on={a.enabled}
                      change={(v) => put("enabled", v)}
                    />
                    <p>
                      Paid {paid.length} · Reserved {rows.length - paid.length}{" "}
                      · Gross sales ₹
                      {paid.reduce((n, r) => n + r.amount, 0).toFixed(2)} ·
                      Discounts ₹
                      {paid
                        .reduce((n, r) => n + r.price - r.amount, 0)
                        .toFixed(2)}
                    </p>
                    <details>
                      <summary>Usage history</summary>
                      {rows.map((r, i) => (
                        <p key={i} className="py-2 break-all">
                          {stamp(r.at)} ·{" "}
                          {tenants.find((t) => t.tenantId === r.tenant)?.name ||
                            r.tenant}{" "}
                          · ₹{r.amount} · {r.paid ? "Paid" : "Reserved"}
                        </p>
                      ))}
                    </details>
                    <button
                      className={btn}
                      onClick={() => update((c) => c.coupons.splice(j, 1))}
                    >
                      <Trash2 size={14} className="inline" /> Remove
                    </button>
                  </article>
                );
              })}
            </>
          )}
          {store &&
            tab === 4 &&
            store.versions
              .slice()
              .reverse()
              .map((v, i) => (
                <article key={i} className={panel}>
                  <b>
                    <History size={16} className="inline" /> {stamp(v.at)} ·{" "}
                    {v.actor} · {v.mode}
                  </b>
                  <p>{describe(v.config)}</p>
                  <details>
                    <summary>View settings</summary>
                    <pre className="overflow-auto max-h-64">
                      {JSON.stringify(v.config, null, 2)}
                    </pre>
                  </details>
                  <button
                    className={btn}
                    onClick={() => {
                      edit(normalize(v.config));
                      select(1);
                      show("review");
                      apply("renewal");
                      schedule("");
                    }}
                  >
                    Restore previous version as draft
                  </button>
                </article>
              ))}
        </>
      )}
    </section>
  );
}
