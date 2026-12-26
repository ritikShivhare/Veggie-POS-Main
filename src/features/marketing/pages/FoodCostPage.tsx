import React, { useState } from "react";
import { ArrowRight } from "lucide-react";
import { FOOD_COST_TITLE } from "../../../../shared/marketing-growth";

const currency = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" });
const percent = new Intl.NumberFormat("en-IN", { style: "percent", maximumFractionDigits: 2 });
const fields = [
  { key: "ingredients", label: "Total ingredient cost (₹)", step: "0.01", min: "0" },
  { key: "packaging", label: "Packaging / wastage cost (₹)", step: "0.01", min: "0" },
  { key: "price", label: "Selling price (₹)", step: "0.01", min: "0.01" },
  { key: "orders", label: "Estimated daily orders", step: "1", min: "0" },
] as const;
type Amounts = Record<(typeof fields)[number]["key"], string>;
const status = [
  { name: "Low food cost", className: "bg-green-50 text-green-900" },
  { name: "Watch food cost", className: "bg-amber-50 text-amber-900" },
  { name: "High food cost", className: "bg-red-50 text-red-900" },
];

function calculate(amounts: Amounts) {
  const [ingredients, packaging, price] = [amounts.ingredients, amounts.packaging, amounts.price]
    .map(value => /^\d*(?:\.\d{0,2})?$/.test(value) && value !== "" ? Math.round(Number(value) * 100) : NaN);
  const orders = Number(amounts.orders);
  if (![ingredients, packaging, price].every(Number.isSafeInteger) || price <= 0 ||
      !/^\d+$/.test(amounts.orders) || !Number.isSafeInteger(orders)) return null;

  const cost = ingredients + packaging;
  const profit = price - cost;
  const monthly = profit * orders * 30;
  const target = Math.ceil(cost * 100 / 28);
  if (![cost * 100, monthly, target].every(Number.isSafeInteger)) return null;

  return {
    foodCost: cost / price,
    profit: profit / 100,
    margin: profit / price,
    monthly: monthly / 100,
    target: target / 100,
    band: status[cost * 100 <= price * 30 ? 0 : cost * 100 <= price * 35 ? 1 : 2],
  };
}

const inputStyle = "w-full rounded-xl border border-[#D6DACD] bg-white px-4 py-3 text-base text-[#181A18] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#567234]";

export default function FoodCostPage() {
  const [dish, setDish] = useState("Masala sandwich");
  const [amounts, setAmounts] = useState<Amounts>({ ingredients: "52", packaging: "8", price: "220", orders: "25" });
  const result = calculate(amounts);

  return (
    <div className="mx-auto max-w-6xl px-4 pb-20 pt-28 sm:px-6 md:pt-36">
      <header className="mb-8 max-w-3xl space-y-4">
        <h1 className="font-serif text-4xl leading-tight text-[#181A18] sm:text-5xl">{FOOD_COST_TITLE}</h1>
        <p className="text-base leading-relaxed text-[#50564E]">
          Price a dish for your café or restaurant. Enter the cost of one serving and see how your selling price and order volume affect what you earn.
        </p>
      </header>

      <div className="grid gap-5 lg:grid-cols-2">
        <section aria-labelledby="dish-costs" className="rounded-3xl border border-[#E5E1D7] bg-white p-5 sm:p-7">
          <h2 id="dish-costs" className="mb-5 font-serif text-2xl">Dish costs and sales</h2>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="space-y-2 text-sm font-semibold sm:col-span-2">
              <span>Dish name</span>
              <input className={inputStyle} type="text" maxLength={80} value={dish} onChange={event => setDish(event.currentTarget.value)} />
            </label>
            {fields.map(({ key, label, step, min }) => (
              <label key={key} className="space-y-2 text-sm font-semibold">
                <span>{label}</span>
                <input className={inputStyle} type="number" inputMode={key === "orders" ? "numeric" : "decimal"}
                  min={min} step={step} value={amounts[key]}
                  onChange={event => setAmounts({ ...amounts, [key]: event.currentTarget.value })} />
              </label>
            ))}
          </div>
          <p className="mt-4 text-sm text-[#50564E]">Use costs and the selling price per serving, excluding GST. Enter 0 if there is no packaging or wastage cost.</p>
        </section>

        <section aria-labelledby="dish-estimate" className="min-w-0 rounded-3xl bg-[#EBF2E4] p-5 sm:p-7">
          <h2 id="dish-estimate" className="break-words font-serif text-2xl">{dish.trim() || "Your dish"} estimate</h2>
          <div aria-live="polite" aria-atomic="true" className="mt-5">
            {result ? (
              <dl className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className={`rounded-2xl p-4 ${result.band.className}`}>
                  <dt className="text-sm font-semibold">Food cost percentage</dt>
                  <dd className="mt-1 break-words text-2xl font-bold">{percent.format(result.foodCost)}</dd>
                  <dd className="mt-1 text-xs font-semibold">{result.band.name}</dd>
                </div>
                {([
                  ["Profit per dish", result.profit],
                  ["Monthly profit potential", result.monthly],
                  ["Ideal selling price at 28%", result.target],
                ] as const).map(([label, value]) => (
                  <div key={label} className="min-w-0 rounded-2xl bg-white p-4">
                    <dt className="text-sm font-semibold">{label}</dt>
                    <dd className="mt-1 break-words text-2xl font-bold">{currency.format(value)}</dd>
                    {label === "Profit per dish" && <dd className="mt-1 text-xs">{percent.format(result.margin)} margin</dd>}
                  </div>
                ))}
              </dl>
            ) : <p className="text-sm text-[#333C30]">Enter valid costs, a selling price above ₹0 and a whole number of daily orders to see the estimate.</p>}
          </div>
          <p className="mt-4 text-sm leading-relaxed text-[#3D4739]">
            The estimate uses 30 selling days and includes ingredients, packaging and wastage. Profit here means what is left after those costs. Rent, wages, taxes and other expenses are excluded.
          </p>
        </section>
      </div>

      <section aria-label="Book an Aatmyam Pos demo" className="mt-6 flex flex-col gap-4 rounded-3xl bg-[#181A18] p-6 text-[#FBF9F5] sm:p-8 md:flex-row md:items-center md:justify-between">
        <div>
          <p className="font-serif text-2xl">Track recipe costing and kitchen wastage automatically with Aatmyam POS</p>
          <p className="mt-2 text-sm text-[#D2D9CB]">Recipe-linked estimates use the recipes you set up. Staff record actual waste and reconcile it with stock counts.</p>
        </div>
        <a href="/demo/" className="inline-flex min-h-11 shrink-0 items-center justify-center gap-2 self-start rounded-xl bg-[#DDEACF] px-5 py-3 text-sm font-bold text-[#181A18] hover:bg-white md:self-auto">
          Book a 15-min Live Demo <ArrowRight className="size-4" aria-hidden="true" />
        </a>
      </section>

      <section className="mt-10 max-w-3xl space-y-3 text-sm leading-relaxed text-[#50564E]">
        <h2 className="font-serif text-2xl text-[#181A18]">How the calculator works</h2>
        <p>Food cost percentage divides your total per-serving cost by your selling price. Green covers 30% or less, yellow covers above 30% through 35%, and red covers above 35%.</p>
        <p>For a 28% food cost, divide your cost per serving by 0.28. The suggested selling price rounds up to the next paise where needed.</p>
      </section>
    </div>
  );
}
