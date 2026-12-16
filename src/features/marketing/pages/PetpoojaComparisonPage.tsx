import React from "react";
import { PLAN_LIMITS } from "../../../../shared/planCatalog";
import SiteLink from "../components/SiteLink";
import type { MarketingRoute } from "../types";

type Comparison = {
  competitor: string;
  summary: string;
  rows: { topic: string; aatmyam: string; other: string }[];
  sources: { label: string; href: string }[];
};

const rupees = (amount: number) => "₹" + amount.toLocaleString("en-IN");
const petpooja: Comparison = {
  competitor: "Petpooja",
  summary: "Compare two restaurant POS options using the needs of one outlet. Start with billing, kitchen handoffs and the devices you already have, then check what the plan actually includes.",
  rows: [
    {
      topic: "Transparent pricing",
      aatmyam: `Published prices per outlet for 30 days. ${PLAN_LIMITS.pro.label} is ${rupees(PLAN_LIMITS.pro.price)} with ${PLAN_LIMITS.pro.monthlyOrders} orders and Owner + ${PLAN_LIMITS.pro.staffCount} active staff. Check the allowance before deciding which plan fits.`,
      other: "Use Petpooja’s published plans as a starting point. Ask for a written quote that lists renewal terms, the exact package, taxes, equipment and any extras you need.",
    },
    {
      topic: "Counter order to kitchen",
      aatmyam: "Review the counter-to-KOT workflow and kitchen status screen in one demo. Time a repeat order on your own counter device and see how the kitchen handles an edit and a completed ticket.",
      other: "Petpooja lists billing and KOT management and offers a Kitchen Display System. Ask to see the package that includes the kitchen setup you plan to use.",
    },
    {
      topic: "During an internet outage",
      aatmyam: "Some order-taking tasks can continue briefly on a device that is already set up and signed in. Sign-in and plan activation need internet. Reconnect and check recent orders and payments.",
      other: "Petpooja publishes an Offline POS offering. Confirm which devices and features can continue in your chosen setup, and test how they catch up after reconnecting.",
    },
    {
      topic: "Scope for one outlet",
      aatmyam: "Start with billing, staff access and kitchen tickets. Select recipe-linked stock only if your workflow needs it and the plan supports it. Use the published order and staff limits to choose a plan that fits.",
      other: "Petpooja lists a broader range of integrations and add-ons. The extra options can suit outlets that depend on delivery integrations or need specialised workflows. Check what is included in the quote.",
    },
  ],
  sources: [
    { label: "Petpooja POS pricing", href: "https://www.petpooja.com/poss/pricing" },
    { label: "Petpooja Kitchen Display System", href: "https://www.petpooja.com/poss/kitchen-display-system" },
    { label: "Petpooja Offline POS", href: "https://www.petpooja.com/offline-pos" },
  ],
};

function ComparisonPage({ comparison, onNavigate }: { comparison: Comparison; onNavigate: (route: MarketingRoute) => void }) {
  return (
    <div className="mx-auto max-w-6xl space-y-9 px-4 pb-20 pt-28 sm:px-6 md:pt-36">
      <header className="max-w-3xl space-y-4">
        <h1 className="font-serif text-4xl leading-tight sm:text-5xl">Aatmyam Pos vs {comparison.competitor} for cafés and small restaurants</h1>
        <p className="leading-relaxed text-[#50564E]">{comparison.summary}</p>
      </header>

      <div className="space-y-4">
        {comparison.rows.map(row => (
          <section key={row.topic} className="rounded-3xl border border-[#E5E1D7] bg-white p-5 sm:p-7">
            <h2 className="mb-4 font-serif text-2xl">{row.topic}</h2>
            <dl className="grid gap-5 text-sm leading-relaxed text-[#50564E] sm:grid-cols-2">
              <div>
                <dt className="mb-1.5 font-bold text-[#181A18]">Aatmyam Pos</dt>
                <dd>{row.aatmyam}</dd>
              </div>
              <div>
                <dt className="mb-1.5 font-bold text-[#181A18]">{comparison.competitor}</dt>
                <dd>{row.other}</dd>
              </div>
            </dl>
          </section>
        ))}
      </div>

      <section className="space-y-4 rounded-3xl bg-[#EBF2E4] p-5 sm:p-7">
        <h2 className="font-serif text-2xl">Bring one real order to your demo</h2>
        <ol className="list-decimal space-y-2 pl-5 text-sm leading-relaxed text-[#3D4739]">
          <li>Take a bill from your busiest service. Re-enter it, edit an item and hand it to the kitchen.</li>
          <li>Check order changes on the kitchen screen and print a ticket if your team uses paper.</li>
          <li>Try a short loss of internet on a signed-in device and verify the order after reconnecting.</li>
          <li>Compare the total price for your staff count, order volume and devices.</li>
        </ol>
        <div className="flex flex-wrap items-center gap-x-5 gap-y-3 text-sm font-bold">
          <SiteLink href="/contact" onNavigate={() => onNavigate("/contact")} className="rounded-xl bg-[#181A18] px-4 py-3 text-white hover:bg-[#3D4739]">Book a 15-minute demo</SiteLink>
          <SiteLink href="/pricing" onNavigate={() => onNavigate("/pricing")} className="text-[#375125] underline underline-offset-4">See Aatmyam Pos pricing</SiteLink>
        </div>
      </section>

      <section className="space-y-2 text-sm text-[#50564E]">
        <h2 className="font-serif text-xl text-[#181A18]">Sources</h2>
        <ul className="flex flex-wrap gap-x-5 gap-y-2">
          {comparison.sources.map(source => <li key={source.href}><a href={source.href} className="underline underline-offset-4">{source.label}</a></li>)}
        </ul>
      </section>
    </div>
  );
}

export default function PetpoojaComparisonPage({ onNavigate }: { onNavigate: (route: MarketingRoute) => void }) {
  return <ComparisonPage comparison={petpooja} onNavigate={onNavigate} />;
}
