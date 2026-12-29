import PlanSummary from "../components/PlanSummary";
import SiteLink from "../components/SiteLink";
import React, { useState } from "react";
import { MarketingRoute } from "../types";
import {
  Terminal,
  ChefHat,
  Boxes,
  ShieldCheck,
  Zap,
  TrendingUp,
  Cpu,
  Monitor,
  Printer,
  Smartphone,
  CheckCircle2,
  ArrowRight,
  Sparkles,
  QrCode,
  Lock,
  Layers,
  Clock,
  ChevronRight
} from "lucide-react";

interface ProductPageProps {
  onNavigate: (route: MarketingRoute) => void;
}

export default function ProductPage({ onNavigate }: ProductPageProps) {
  const [activeModule, setActiveModule] = useState<number>(0);

  const modules = [
    {
      id: "billing",
      title: "Order Entry & Billing",
      tagline: "Record menu orders and payment methods.",
      description:
        "Take the order, add any later items to the same open bill, then collect payment when the guest is ready. For UPI, show a QR for the final bill amount and check that the money has arrived before marking the bill paid.",
      features: [
        "Table-based order entry",
        "Menu item and quantity selection",
        "Record Cash or UPI payments after checking receipt",
        "Show a QR for the bill amount using your restaurant’s UPI ID",
        "Order status available to staff"
      ],
      icon: Terminal,
      codePreview: {
        header: "Example order for one outlet",
        metric: "Illustrative sample data",
        lines: [
          "TABLE: T-12 [Dine-In, 4 Pax]",
          "+ 2x Butter Chicken (Special)",
          "+ 4x Garlic Naan (Crispy)",
          "NOTE: 'Mild spice on gravy'",
          "Bill amount: ₹1,480.00 · Pay to your restaurant’s UPI ID",
          "Mark paid after checking that the money has arrived"
        ]
      }
    },
    {
      id: "kds",
      title: "Kitchen Order Status",
      tagline: "View and update order preparation status.",
      description:
        "Kitchen staff see new orders and mark each ticket as Preparing, Ready to Serve and Served. The bill stays unpaid until payment is collected.",
      features: [
        "Incoming kitchen order list",
        "Follow preparation through to serving",
        "Order status visible to staff"
      ],
      icon: ChefHat,
      codePreview: {
        header: "KITCHEN ORDER EXAMPLE",
        metric: "Illustrative sample data",
        lines: [
          "TICKET #1048 [Table T-12] - 03m 12s",
          "-> 4x Garlic Naan [CRISPY / EXTRA BUTTER]",
          "TICKET #1049 [Takeaway #22] - 01m 45s",
          "-> 1x Paneer Tikka Platter",
          "CHEF ACTION: [MARK AS PREPARING]"
        ]
      }
    },
    {
      id: "inventory",
      title: "Ingredients, recipes and stock",
      tagline: "Add the ingredients and quantities used for each dish.",
      description:
        "Link menu items to recipes and track ingredient stock changes as orders are recorded.",
      features: [
        "See ingredient use against the recipes you enter",
        "Get an alert when an ingredient reaches your chosen low-stock level",
        "Purchase and stock records",
        "Inventory reports"
      ],
      icon: Boxes,
      codePreview: {
        header: "RECIPE STOCK EXAMPLE",
        metric: "Illustrative sample data",
        lines: [
          "RECIPE: Paneer Butter Masala (1 Plate)",
          "- Deduct Cottage Cheese: 200g",
          "- Deduct Butter: 40g",
          "- Deduct Tomato Puree: 120ml",
          "Butter is running low: 2.1 kg left.",
          "ACTION: Review stock and purchase records"
        ]
      }
    },
    {
      id: "staff",
      title: "Staff Roles & Permissions",
      tagline: "Manage restaurant roles and permissions.",
      description:
        "Owners can manage staff access for restaurant operations and review recorded sales activity.",
      features: [
        "Role-Based Access Control (Owner, Manager, Cashier, Kitchen)",
        "Staff PIN and permission settings",
        "Sales reports"
      ],
      icon: ShieldCheck,
      codePreview: {
        header: "STAFF ACCESS EXAMPLE",
        metric: "Illustrative sample data",
        lines: [
          "STAFF: Sample cashier",
          "ROLE: Cashier",
          "ACCESS: Billing",
          "SIGN IN: Individual staff PIN",
          "OWNER ACTION: Review assigned permissions",
          "SCOPE: One restaurant outlet"
        ]
      }
    },
    {
      id: "analytics",
      title: "Owner Reports & AI Copilot",
      tagline: "Review restaurant activity from the owner view.",
      description:
        "Review sales and the day’s activity. AI features are available on eligible plans once they are ready for your account.",
      features: [
        "Basic sales reports",
        "AI Copilot access on supported plans",
        "Single outlet per restaurant"
      ],
      icon: TrendingUp,
      codePreview: {
        header: "OWNER REPORT EXAMPLE",
        metric: "Illustrative sample data",
        lines: [
          "TODAY GROSS: Sample amount",
          "PEAK HOUR: 20:00 - 21:30 (Avg. ticket: Rs. 920)",
          "MENU INSIGHT: Sample margin view",
          "SCOPE: One restaurant outlet"
        ]
      }
    }
  ];

  return (
    <div className="bg-[#181A18] text-[#FBF9F5] min-h-screen">

      {/* 1. PRODUCT COMMAND HEADER */}
      <section className="pt-28 pb-16 md:pt-36 md:pb-24 border-b border-[#2E332D]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="max-w-3xl space-y-5">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#242823] border border-[#2E332D] text-xs font-mono text-[#84A955]">
              <Cpu className="w-3.5 h-3.5" />
              <span>One place for your restaurant’s daily work</span>
            </div>
            <h1 className="font-serif text-4xl sm:text-5xl lg:text-6xl tracking-tight text-[#FBF9F5] leading-[1.12]">
              Keep the counter and kitchen informed. <br />
              <span className="text-[#6E8F45] italic">Keep an eye on ingredient use.</span>
            </h1>
            <p className="text-base sm:text-lg text-[#A6AEA0] leading-relaxed">
              See how your team can take orders, follow kitchen progress, check stock and use the right screens for each job.
            </p>
            <PlanSummary onNavigate={onNavigate} />
            <div className="pt-2 flex flex-wrap items-center gap-3">
              <SiteLink
                href="/contact" onNavigate={() => onNavigate("/contact")}
                className="inline-flex items-center justify-center px-6 py-3 text-xs font-bold text-[#181A18] bg-[#FBF9F5] hover:bg-[#6E8F45] hover:text-[#FBF9F5] rounded-xl transition duration-150 cursor-pointer"
              >
                Request Live Walkthrough
              </SiteLink>
              <SiteLink
                href="/pricing" onNavigate={() => onNavigate("/pricing")}
                className="inline-flex items-center justify-center px-5 py-3 text-xs font-bold text-[#FBF9F5] bg-[#242823] hover:bg-[#2E332D] rounded-xl border border-[#2E332D] transition cursor-pointer"
              >
                View Plans & Pricing
              </SiteLink>
            </div>
          </div>
        </div>
      </section>

      {/* 2. INTERACTIVE MODULE EXPLORER */}
      <section className="py-20 border-b border-[#2E332D]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-12">

          {/* Module Selector Tabs */}
          <div role="tablist" aria-label="Product features" className="flex items-center gap-2 overflow-x-auto pb-2 scrollbar-none border-b border-[#2E332D]">
            {modules.map((mod, idx) => {
              const Icon = mod.icon;
              const isSelected = activeModule === idx;
              return (
                <button
                  key={mod.id}
                  id={`product-tab-${mod.id}`}
                  role="tab"
                  aria-controls={`product-panel-${mod.id}`}
                  aria-selected={isSelected}
                  tabIndex={isSelected ? 0 : -1}
                  onKeyDown={(event) => {
                    const next = event.key === "ArrowRight" ? (idx + 1) % modules.length
                      : event.key === "ArrowLeft" ? (idx - 1 + modules.length) % modules.length
                      : event.key === "Home" ? 0 : event.key === "End" ? modules.length - 1 : null;
                    if (next === null) return;
                    event.preventDefault();
                    setActiveModule(next);
                    document.getElementById(`product-tab-${modules[next].id}`)?.focus();
                  }}
                  onClick={() => setActiveModule(idx)}
                  className={`px-4 py-3 rounded-xl text-xs font-bold font-mono transition-all duration-150 flex items-center gap-2 shrink-0 cursor-pointer ${
                    isSelected
                      ? "bg-[#6E8F45] text-[#FBF9F5] shadow-sm"
                      : "bg-[#242823] text-[#A6AEA0] hover:text-[#FBF9F5] hover:bg-[#2E332D] border border-[#2E332D]"
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  <span>{mod.title.split("&")[0]}</span>
                </button>
              );
            })}
          </div>

          {/* Active Module Showcase Card */}
          {modules.map((module, moduleIndex) => (
          <div key={module.id} id={`product-panel-${module.id}`} role="tabpanel" tabIndex={0}
            aria-labelledby={`product-tab-${module.id}`} hidden={activeModule !== moduleIndex}
            style={activeModule === moduleIndex ? undefined : { display: "none" }}
            className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center bg-[#242823] border border-[#2E332D] rounded-3xl p-6 sm:p-10 shadow-2xl">

            {/* Left Description */}
            <div className="lg:col-span-7 space-y-6">
              <div className="space-y-2">
                <span className="text-xs font-mono uppercase text-[#84A955] font-semibold">
                  {["Taking an order", "Kitchen", "Ingredients and stock", "Staff access", "Owner reports"][moduleIndex]}
                </span>
                <h2 className="font-serif text-3xl sm:text-4xl font-bold text-[#FBF9F5]">
                  {module.title}
                </h2>
                <p className="text-sm font-mono text-[#D97706]">
                  {module.tagline}
                </p>
              </div>

              <p className="text-sm text-[#A6AEA0] leading-relaxed">
                {module.description}
              </p>

              <div className="space-y-3 pt-2">
                <p className="text-xs font-mono uppercase text-[#FBF9F5] font-bold tracking-wider">
                  What your team can do
                </p>
                <ul className="space-y-2">
                  {module.features.map((feat, fIdx) => (
                    <li key={fIdx} className="flex items-start gap-2.5 text-xs text-[#E0E5DC]">
                      <CheckCircle2 className="w-4 h-4 text-[#6E8F45] shrink-0 mt-0.5" />
                      <span>{feat}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>

            {/* Right Terminal Logic Simulator */}
            <div className="lg:col-span-5">
                <div className="bg-[#181A18] rounded-2xl p-5 border border-[#2E332D] font-mono text-xs shadow-inner">
                <p className="mb-3 text-[10px] font-sans text-[#A6AEA0]">Example screen and figures only. These are not a restaurant’s actual results.</p>
                <div className="flex items-center justify-between pb-3 mb-3 border-b border-[#2E332D]">
                  <span className="text-[11px] text-[#6E8F45] font-bold">
                    {module.codePreview.header}
                  </span>
                  <span className="text-[10px] text-[#A6AEA0]">
                    {module.codePreview.metric}
                  </span>
                </div>
                <div className="space-y-2 text-[#E0E5DC] text-[11px] leading-relaxed">
                  {module.codePreview.lines.map((line, lIdx) => (
                    <p
                      key={lIdx}
                      className={
                        line.includes("STATUS") || line.includes("ACTION") || line.includes("ALERT")
                          ? "text-[#FBBF24] font-bold"
                          : line.includes("->") || line.includes("+")
                          ? "text-[#84A955]"
                          : "text-[#A6AEA0]"
                      }
                    >
                      {line}
                    </p>
                  ))}
                </div>
                <div className="pt-4 mt-4 border-t border-[#2E332D] flex items-center justify-between text-[10px] text-[#787F74]">
                  <span>Product preview</span>
                  <span className="text-[#6E8F45]">● SAMPLE</span>
                </div>
              </div>
            </div>

          </div>
          ))}

        </div>
      </section>

      {/* 3. ORDER-TO-INSIGHT TIMELINE */}
      <section className="py-20 border-b border-[#2E332D]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-14">

          <div className="max-w-2xl space-y-3">
            <span className="text-xs font-mono uppercase tracking-widest text-[#84A955] font-bold">
              From order to paid bill
            </span>
            <h2 className="font-serif text-3xl sm:text-4xl text-[#FBF9F5] tracking-tight">
              From order entry to restaurant records.
            </h2>
            <p className="text-sm text-[#A6AEA0]">
              Follow an illustrative order through counter, kitchen and owner review. These steps are examples, not measured service timings.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-4 gap-6">

            <div className="bg-[#242823] p-6 rounded-2xl border border-[#2E332D] space-y-4">
              <div className="flex items-center justify-between">
                <span className="w-7 h-7 rounded-lg bg-[#6E8F45] text-[#FBF9F5] flex items-center justify-center font-mono font-bold text-xs">
                  1
                </span>
                <span className="text-[11px] font-mono text-[#A6AEA0]">EXAMPLE STEP 1</span>
              </div>
              <h3 className="font-serif text-lg font-bold text-[#FBF9F5]">Order Captured</h3>
              <p className="text-xs text-[#A6AEA0] leading-relaxed">
                Enter the guest’s items, table and preparation notes, then send the order to the kitchen.
              </p>
            </div>

            <div className="bg-[#242823] p-6 rounded-2xl border border-[#2E332D] space-y-4">
              <div className="flex items-center justify-between">
                <span className="w-7 h-7 rounded-lg bg-[#6E8F45] text-[#FBF9F5] flex items-center justify-center font-mono font-bold text-xs">
                  2
                </span>
                <span className="text-[11px] font-mono text-[#A6AEA0]">EXAMPLE STEP 2</span>
              </div>
              <h3 className="font-serif text-lg font-bold text-[#FBF9F5]">Kitchen Status Updated</h3>
              <p className="text-xs text-[#A6AEA0] leading-relaxed">
                Kitchen staff check the ticket and update its progress.
              </p>
            </div>

            <div className="bg-[#242823] p-6 rounded-2xl border border-[#2E332D] space-y-4">
              <div className="flex items-center justify-between">
                <span className="w-7 h-7 rounded-lg bg-[#6E8F45] text-[#FBF9F5] flex items-center justify-center font-mono font-bold text-xs">
                  3
                </span>
                <span className="text-[11px] font-mono text-[#A6AEA0]">EXAMPLE STEP 3</span>
              </div>
              <h3 className="font-serif text-lg font-bold text-[#FBF9F5]">Payment Recorded</h3>
              <p className="text-xs text-[#A6AEA0] leading-relaxed">
                Open the same bill, collect payment, then mark it paid. Check UPI receipt before confirming.
              </p>
            </div>

            <div className="bg-[#242823] p-6 rounded-2xl border border-[#2E332D] space-y-4">
              <div className="flex items-center justify-between">
                <span className="w-7 h-7 rounded-lg bg-[#D97706] text-[#FBF9F5] flex items-center justify-center font-mono font-bold text-xs">
                  4
                </span>
                <span className="text-[11px] font-mono text-[#A6AEA0]">EXAMPLE STEP 4</span>
              </div>
              <h3 className="font-serif text-lg font-bold text-[#FBF9F5]">Review Stock & Reports</h3>
              <p className="text-xs text-[#A6AEA0] leading-relaxed">
                Check ingredient use and the restaurant’s sales records.
              </p>
            </div>

          </div>

        </div>
      </section>

      {/* 4. HARDWARE FREEDOM SPECIFICATIONS */}
      <section className="py-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-12">

          <div className="text-center max-w-2xl mx-auto space-y-3">
            <span className="text-xs font-mono uppercase tracking-widest text-[#84A955] font-bold">
              Device & Printer Requirements
            </span>
            <h2 className="font-serif text-3xl sm:text-4xl text-[#FBF9F5] tracking-tight">
              Review the devices you want to use.
            </h2>
            <p className="text-sm text-[#A6AEA0]">
              Open Aatmyam Pos in a web browser on the device you plan to use. Try taking an order and printing a receipt with your own device and printer before your first service.
            </p>
          </div>

          <div className="grid grid-cols-2 md:grid-cols-4 gap-6 text-center">

            <div className="bg-[#242823] p-6 rounded-2xl border border-[#2E332D] space-y-3">
              <Monitor className="w-8 h-8 text-[#6E8F45] mx-auto" />
              <h3 className="font-serif text-base font-bold text-[#FBF9F5]">Touchscreens & PCs</h3>
              <p className="text-xs text-[#A6AEA0]">Review the operating system and browser on your intended counter device.</p>
            </div>

            <div className="bg-[#242823] p-6 rounded-2xl border border-[#2E332D] space-y-3">
              <Smartphone className="w-8 h-8 text-[#6E8F45] mx-auto" />
              <h3 className="font-serif text-base font-bold text-[#FBF9F5]">Tablets & Phones</h3>
              <p className="text-xs text-[#A6AEA0]">Check screen size, browser and network access for the workflow you need.</p>
            </div>

            <div className="bg-[#242823] p-6 rounded-2xl border border-[#2E332D] space-y-3">
              <Printer className="w-8 h-8 text-[#6E8F45] mx-auto" />
              <h3 className="font-serif text-base font-bold text-[#FBF9F5]">Thermal Printers</h3>
              <p className="text-xs text-[#A6AEA0]">Confirm the printer model, paper width, connection and required setup.</p>
            </div>

            <div className="bg-[#242823] p-6 rounded-2xl border border-[#2E332D] space-y-3">
              <Lock className="w-8 h-8 text-[#D97706] mx-auto" />
              <h3 className="font-serif text-base font-bold text-[#FBF9F5]">Cash Drawers</h3>
              <p className="text-xs text-[#A6AEA0]">Check any printer and cash-drawer integration you intend to use.</p>
            </div>

          </div>

          <div className="pt-8 text-center">
            <SiteLink
              href="/contact" onNavigate={() => onNavigate("/contact")}
              className="inline-flex items-center justify-center px-7 py-3.5 text-xs font-bold text-[#181A18] bg-[#6E8F45] hover:bg-[#567234] text-[#FBF9F5] rounded-xl transition duration-150 shadow-md cursor-pointer"
            >
              Check Hardware Compatibility for Your Outlet →
            </SiteLink>
          </div>

        </div>
      </section>

    </div>
  );
}
