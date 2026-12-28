import React from "react";
import { ArrowRight, Coffee, Check, ChefHat, BellRing, ClipboardList } from "lucide-react";
import { LANDINGS } from "../../../../shared/marketing-landings";
import { PLAN_LIMITS } from "../../../../shared/planCatalog";
import type { MarketingRoute } from "../types";
import SiteLink from "../components/SiteLink";

type Navigate = (route: MarketingRoute) => void;
type Landing = (typeof LANDINGS)[number];

export function LandingLinks({ route, go }: { route: MarketingRoute; go: Navigate }) {
  const pages = LANDINGS.filter(page => page.path !== route);
  return <nav aria-label="Restaurant billing and kitchen tools" className="max-w-6xl mx-auto px-6 py-12 border-t border-black/10">
    <h2 className="font-serif text-3xl mb-6">Explore billing and kitchen tools</h2>
    <div className="grid gap-3 sm:grid-cols-2">
      {pages.map(page => <SiteLink key={page.path} href={page.path} onNavigate={() => go(page.path)}
        className="flex justify-between items-center rounded-xl border border-[#D9DFD1] p-5 font-semibold text-[#425C2B] hover:bg-[#EFF3E8]">
        {page.label}<ArrowRight size={18} aria-hidden />
      </SiteLink>)}
    </div>
  </nav>;
}

type Props = { page: Landing; go: Navigate };
const heading = "font-serif text-4xl sm:text-5xl lg:text-6xl leading-[1.1] tracking-tight";
const body = "text-[#50564E] leading-relaxed";
const eyebrow = "text-xs font-bold uppercase tracking-widest text-[#526C37]";

function Walkthrough({ go, children }: { go: Navigate; children: string }) {
  return <SiteLink href="/contact" onNavigate={() => go("/contact")}
    className="inline-flex items-center gap-3 rounded-full bg-[#425C2B] hover:bg-[#304521] px-6 py-3 font-semibold text-white">
    {children}<ArrowRight size={17} aria-hidden />
  </SiteLink>;
}

function FreeCounter({ page, go }: Props) {
  return <>
    <div className="grid items-center gap-10 lg:grid-cols-2">
      <header>
        <p className={eyebrow}>Free Starter · ₹0 subscription fee</p>
        <h1 className={heading + " my-6"}>{page.heading}</h1>
        <p className={body + " text-lg mb-7"}>Two teas and a sandwich, all on one bill. Give your cashier a login of their own and keep yours for the menu and prices.</p>
        <Walkthrough go={go}>Try a counter order</Walkthrough>
      </header>
      <figure className="rounded-[2rem] bg-[#E6EDDA] px-5 py-10 sm:py-14">
        <div className="bg-white max-w-xs mx-auto p-7 shadow-lg rotate-2 text-sm tabular-nums">
          <Coffee className="mx-auto text-[#526C37]" aria-hidden />
          <figcaption className="text-center font-serif text-2xl mt-2">Sample café bill</figcaption>
          <p className="text-center text-xs mt-1">Counter 01 · Takeaway</p>
          <dl className="my-5 py-5 border-y border-dashed border-stone-400 space-y-3">
            <div className="flex justify-between"><dt>2 × tea at ₹30</dt><dd>₹60</dd></div>
            <div className="flex justify-between"><dt>1 × vegetable sandwich</dt><dd>₹90</dd></div>
          </dl>
          <p className="flex justify-between text-lg font-bold">Total <span>₹150</span></p>
          <p className="mt-2 text-xs">Prices include tax</p>
        </div>
      </figure>
    </div>
    <section className="my-14 grid md:grid-cols-2 gap-8">
      <h2 className="font-serif text-4xl">Before your first guest arrives</h2>
      <div className={body + " space-y-4"}>
        <p>Add three favourites from your menu. Send a test order to the kitchen display and print the receipt on your own printer. Can the cook read the quantities and the guest see the total?</p>
        <p>For UPI, check the credit in your payment app before marking the bill paid. For cash, practise giving ₹50 back on a ₹200 note.</p>
        <p>Free Starter covers unlimited orders with one owner and one staff login. You can stay on it after opening day. Consider Growth Pro when you need offline billing or more staff logins.</p>
      </div>
    </section>
  </>;
}

function PlanComparison({ page, go }: Props) {
  const { free, pro } = PLAN_LIMITS;
  const [cycles, setCycles] = React.useState(1);
  return <>
    <header className="text-center max-w-3xl mx-auto">
      <p className={eyebrow}>One outlet · Two budgets</p>
      <h1 className={heading + " my-5"}>{page.heading}</h1>
      <p className={body}>Both plans include unlimited orders. Start with who needs to sign in and what you want to count at closing.</p>
    </header>
    <table className="w-full table-fixed text-left text-sm sm:text-lg mt-10">
      <caption className="sr-only">Subscription comparison for one restaurant</caption>
      <thead><tr>
        <th className="p-2 sm:p-5">Per 30 days</th>
        {[free, pro].map(plan => <th key={plan.label} scope="col" className="rounded-t-2xl p-3 sm:p-5 bg-[#E6EDDA] last:bg-[#233022] last:text-white">
          {plan.label}<span className="block font-serif text-3xl sm:text-5xl mt-2">₹{plan.price}</span>
        </th>)}
      </tr></thead>
      <tbody>{[
        ["Staff besides owner", free.staffCount, pro.staffCount],
        ["GST and kitchen tickets", "Included", "Included"],
        ["Offline billing", "Online only", "Included"],
        ["Stock and recipes", "Manual tracking", "Recipe deductions"],
      ].map(([name,a,b]) => <tr key={name} className="border-b border-stone-200">
        <th scope="row" className="p-2 sm:p-5 font-semibold">{name}</th>
        <td className="p-3 sm:p-5">{a}</td><td className="p-3 sm:p-5 bg-[#EFF3E8]">{b}</td>
      </tr>)}</tbody>
    </table>
    <section className="grid md:grid-cols-2 gap-8 my-12 items-center">
      <div><h2 className="font-serif text-3xl mb-3">Plan your first 90 days</h2>
        <p className={body}>If you run the counter with one cashier, Free Starter may cover the whole quarter. For a larger team, budget for Growth Pro in 30-day cycles. Allow separately for a printer, paper and internet.</p>
      </div>
      <div className="bg-white rounded-2xl p-6 border border-[#EAE5DA]">
        <label className="font-sans font-semibold" htmlFor="cycles">Growth Pro subscription length</label>
        <input id="cycles" className="w-full my-4 accent-[#526C37]" type="range" min="1" max="3" value={cycles} onChange={e => setCycles(Number(e.target.value))} />
        <output htmlFor="cycles" className="block text-2xl font-serif">{cycles * 30} days · ₹{cycles * pro.price} total</output>
      </div>
    </section>
    <Walkthrough go={go}>Discuss your setup</Walkthrough>
  </>;
}

function TaxCheck({ page, go }: Props) {
  const [amount, setAmount] = React.useState("400");
  const [inclusive, setInclusive] = React.useState(false);
  const value = Number(amount);
  const valid = amount !== "" && value > 0 && value <= 1000000;
  const paise = Math.round(value * 100);
  const tax = Math.round(paise * 5 / (inclusive ? 105 : 100));
  const total = inclusive ? paise : paise + tax;
  const money = (n: number) => (n / 100).toLocaleString("en-IN", {style: "currency", currency: "INR"});
  return <div className="grid gap-10 lg:grid-cols-[2fr_3fr]">
    <header>
      <p className={eyebrow}>Free Starter · GST billing at ₹0</p>
      <h1 className={heading + " my-5"}>{page.heading}</h1>
      <p className={body + " mb-7"}>When your menu says ₹400, will the guest pay ₹400 or ₹420? At an example rate of 5%, that depends on whether the price already includes tax.</p>
      <Walkthrough go={go}>Review a sample bill</Walkthrough>
    </header>
    <div>
      <section className="bg-white rounded-3xl border border-[#EAE5DA] p-6 sm:p-9 shadow-sm">
        <h2 className="font-serif text-3xl">Check a menu price</h2>
        <label className="block mt-6 font-sans font-semibold" htmlFor="amount">Menu amount (₹)</label>
        <input id="amount" type="number" inputMode="decimal" min="0.01" max="1000000" step="0.01" value={amount}
          onChange={e => setAmount(e.target.value)} className="w-full border border-stone-300 rounded-xl p-3 text-xl my-3" />
        <label className="flex gap-3 items-center font-sans font-medium">
          <input type="checkbox" checked={inclusive} onChange={e => setInclusive(e.target.checked)} className="size-5 accent-[#526C37]" />
          Price already includes GST
        </label>
        <div aria-live="polite" className="mt-6 bg-[#EFF3E8] rounded-2xl p-5 tabular-nums">
          {valid ? <dl className="space-y-3">
            <div className="flex justify-between"><dt>Before tax</dt><dd>{money(total-tax)}</dd></div>
            <div className="flex justify-between"><dt>GST at 5%</dt><dd>{money(tax)}</dd></div>
            <div className="flex justify-between flex-wrap gap-1 border-t border-black/15 pt-4 text-xl font-bold"><dt>Guest pays</dt><dd>{money(total)}</dd></div>
          </dl> : "Enter an amount between ₹0.01 and ₹10,00,000."}
        </div>
        <p className="mt-4 text-sm text-stone-600">This example uses 5% for illustration. Confirm your rate and invoice requirements with your accountant.</p>
      </section>
      <h2 className="font-serif text-3xl mt-10 mb-4">Before you print</h2>
      <ul className="space-y-4">{[
        "If registered, match the GSTIN in your outlet settings to your certificate.",
        "Compare a test receipt with your menu. Check quantities, tax and rounding before collecting payment.",
        "Keep a copy for your accountant. Printing the bill does not file a GST return.",
      ].map(line => <li className="flex gap-3" key={line}><Check className="shrink-0 text-[#526C37]" aria-hidden />{line}</li>)}</ul>
    </div>
  </div>;
}

function KitchenBoard({ page, go }: Props) {
  const stages = [
    { name: "Pending", time: "12:42", Icon: ClipboardList, text: "Read back two vegetable rolls and one lime soda. Send the kitchen order ticket (KOT) once." },
    { name: "Preparing", time: "12:44", Icon: ChefHat, text: "The cook starts the rolls. The counter can check progress on the kitchen display system (KDS) while making the drink." },
    { name: "Ready", time: "12:49", Icon: BellRing, text: "Match both rolls and the soda to table 04 before handing the tray to the server." },
  ];
  return <>
    <section className="bg-[#1C261F] rounded-3xl p-6 sm:p-12 text-white">
      <h1 className={heading + " max-w-3xl"}>{page.heading}</h1>
      <h2 className="text-[#D4E8AE] font-semibold mt-10 mb-5">Lunch service · Sample ticket 027 · Table 04</h2>
      <ol className="grid md:grid-cols-3 gap-4">{stages.map(({ name, time, Icon, text }) =>
        <li key={name} className="bg-[#FBF9F5] text-[#1C1E1B] rounded-xl p-5 last:bg-[#E5F1D4]">
          <div className="flex justify-between text-[#526C37]"><Icon aria-hidden /><time>{time}</time></div>
          <h3 className="font-serif text-2xl my-3">{name}</h3>
          <p className={body}>{text}</p>
        </li>)}</ol>
    </section>
    <section className="my-12 max-w-3xl mx-auto">
      <h2 className="font-serif text-4xl mb-5">What stays at the counter?</h2>
      <p className={body}>The kitchen needs the items and quantities. The cashier needs prices, tax and the payment record. A ticket marked ready means the food can leave the kitchen. Check the guest’s payment separately.</p>
      <p className={body + " my-6"}>Free Starter includes tickets and the kitchen display for ₹0. Bring your counter device to a walkthrough and try two similar orders back to back. Can the team tell which tray goes where?</p>
      <Walkthrough go={go}>Rehearse a lunch order</Walkthrough>
    </section>
  </>;
}

const layouts = {
  "/free-restaurant-billing-software": FreeCounter,
  "/restaurant-pos-under-500": PlanComparison,
  "/gst-restaurant-billing": TaxCheck,
  "/kot-software": KitchenBoard,
};

export default function LandingPage({ page, go }: Props) {
  const Layout = layouts[page.path];
  return <article className="max-w-6xl mx-auto px-6 pt-28 md:pt-36 pb-12">
    <nav aria-label="Breadcrumb" className="text-sm text-[#50633F] mb-8">
      <SiteLink href="/" onNavigate={() => go("/")} className="underline">Home</SiteLink> / {page.label}
    </nav>
    <Layout page={page} go={go} />
    <div className="mt-10 pt-6 border-t border-stone-200 flex flex-wrap gap-6 text-[#425C2B] underline underline-offset-4">
      <SiteLink href={page.guide} onNavigate={() => go(page.guide)}>{page.guideLabel}</SiteLink>
      <SiteLink href="/pricing" onNavigate={() => go("/pricing")}>Compare all plans</SiteLink>
    </div>
  </article>;
}
