import PlanSummary from "../components/PlanSummary";
import SiteLink from "../components/SiteLink";
import React, { useState } from "react";
import { MarketingRoute } from "../types";
import {
  ArrowRight,
  Terminal,
  ChefHat,
  Boxes,
  ShieldCheck,
  Zap,
  TrendingUp,
  Clock,
  CheckCircle2,
  AlertTriangle,
  Sparkles,
  ArrowUpRight,
  Layers,
  Store,
  Receipt,
  QrCode,
  DollarSign
} from "lucide-react";

interface HomePageProps {
  onNavigate: (route: MarketingRoute) => void;
}

export default function HomePage({ onNavigate }: HomePageProps) {
  const [activeWorkflowStep, setActiveWorkflowStep] = useState<number>(0);
  const [interactiveTab, setInteractiveTab] = useState<"billing" | "kitchen" | "stock" | "owner">("billing");

  const workflowSteps = [
    {
      id: "01",
      station: "Counter Register",
      title: "Order Entry",
      metric: "Billing and order entry",
      description:
        "Staff can record table orders and item details in the POS.",
      statusColor: "bg-[#6E8F45]",
      badge: "Order Entry"
    },
    {
      id: "02",
      station: "Kitchen Pass",
      title: "Kitchen Order Status",
      metric: "Kitchen order status",
      description:
        "Kitchen staff can view incoming orders and update their preparation status.",
      statusColor: "bg-[#6E8F45]",
      badge: "Kitchen Status"
    },
    {
      id: "03",
      station: "Pantry & Stock",
      title: "Recipe-Linked Inventory",
      metric: "Recipe stock tracking",
      description:
        "Add the ingredients and quantities for each dish so you can follow stock use as orders are taken.",
      statusColor: "bg-[#6E8F45]",
      badge: "Ingredients for each recipe"
    },
    {
      id: "04",
      station: "Owner desk",
      title: "Staff Permissions",
      metric: "Choose staff access",
      description:
        "Owners can manage staff roles and permissions for restaurant operations.",
      statusColor: "bg-[#D97706]",
      badge: "Staff Access"
    }
  ];

  return (
    <div className="bg-[#FBF9F5] text-[#1C1E1B]">

      {/* 1. HERO SECTION: Outcome-Led Editorial Layout */}
      <section className="pt-28 pb-16 md:pt-36 md:pb-24 border-b border-[#EAE5DA]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-8 items-center">

            {/* Left Narrative Column */}
            <div className="lg:col-span-7 space-y-6">

              {/* Category Pill */}
              <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-[#EBF2E4] border border-[#D5E3C8] text-xs font-mono font-bold text-[#567234]">
                <span className="w-2 h-2 rounded-full bg-[#6E8F45] animate-pulse"></span>
                <span>Early access</span>
                <span className="text-[#84A955]">|</span>
                <span>Restaurant POS</span>
              </div>

              {/* Main Headline */}
              <h1 className="font-serif text-4xl sm:text-5xl lg:text-6xl text-[#181A18] tracking-tight leading-[1.12]">
                Free billing software and POS for <br className="hidden sm:block" />
                <span className="italic text-[#6E8F45]">independent restaurants</span> and cafés in India.
              </h1>

              {/* Editorial Subhead */}
              <p className="text-base sm:text-lg text-[#5A6056] leading-relaxed max-w-2xl">
                Start free with GST billing, kitchen tickets and UPI payments.
                Aatmyam Pos currently supports one outlet per restaurant and is available in early access.
              </p>
            <PlanSummary onNavigate={onNavigate} />

              {/* Action Buttons & Assurance */}
              <div className="pt-2 flex flex-col sm:flex-row items-stretch sm:items-center gap-3.5">
                <SiteLink
                  href="/contact" onNavigate={() => onNavigate("/contact")}
                  id="hero-book-demo-btn"
                  className="inline-flex items-center justify-center gap-2.5 px-6 py-3.5 text-sm font-bold text-[#FBF9F5] bg-[#181A18] hover:bg-[#6E8F45] rounded-xl transition-all duration-200 shadow-md hover:shadow-lg cursor-pointer border border-[#2E332D]"
                >
                  <span>Book a 15-minute demo</span>
                  <ArrowRight className="w-4 h-4" />
                </SiteLink>

                <SiteLink
                  href="/product" onNavigate={() => onNavigate("/product")}
                  id="hero-explore-product-btn"
                  className="inline-flex items-center justify-center gap-2 px-5 py-3.5 text-sm font-bold text-[#181A18] bg-[#F4F0E8] hover:bg-[#EAE5DA] rounded-xl transition-all duration-150 border border-[#EAE5DA] cursor-pointer"
                >
                  <span>Explore Core Features</span>
                  <ArrowRight className="w-4 h-4 text-[#6E8F45]" />
                </SiteLink>
              </div>

              <div className="pt-4 border-t border-[#EAE5DA] text-xs text-[#787F74]">
                Peak service, without the scramble. Review the current early-access product in a walkthrough.
              </div>
            </div>

            {/* Right Interactive Dashboard Canvas */}
            <div className="lg:col-span-5">
              <div className="bg-[#181A18] text-[#FBF9F5] rounded-3xl p-5 sm:p-6 border border-[#2E332D] shadow-2xl relative overflow-hidden">

                {/* Top Control Bar */}
                <div className="flex items-center justify-between pb-4 mb-4 border-b border-[#2E332D]">
                  <div className="flex items-center gap-2">
                    <span className="w-3 h-3 rounded-full bg-[#E57373]/80"></span>
                    <span className="w-3 h-3 rounded-full bg-[#FFD54F]/80"></span>
                    <span className="w-3 h-3 rounded-full bg-[#81C784]/80"></span>
                    <span className="text-[11px] font-mono text-[#A6AEA0] ml-2">Illustrative product preview</span>
                  </div>
                  <span className="text-[10px] font-mono bg-[#242823] px-2 py-0.5 rounded text-[#6E8F45] border border-[#2E332D]">
                    Sample outlet • Demo data
                  </span>
                </div>

                {/* Interactive Station Switcher */}
                <div className="grid grid-cols-4 gap-1.5 p-1 bg-[#242823] rounded-xl mb-4 border border-[#2E332D] text-xs font-mono">
                  <button
                    onClick={() => setInteractiveTab("billing")}
                    className={`py-1.5 rounded-lg transition text-center cursor-pointer ${
                      interactiveTab === "billing"
                        ? "bg-[#6E8F45] text-[#FBF9F5] font-bold"
                        : "text-[#A6AEA0] hover:text-[#FBF9F5]"
                    }`}
                  >
                    Billing
                  </button>
                  <button
                    onClick={() => setInteractiveTab("kitchen")}
                    className={`py-1.5 rounded-lg transition text-center cursor-pointer ${
                      interactiveTab === "kitchen"
                        ? "bg-[#6E8F45] text-[#FBF9F5] font-bold"
                        : "text-[#A6AEA0] hover:text-[#FBF9F5]"
                    }`}
                  >
                    Kitchen
                  </button>
                  <button
                    onClick={() => setInteractiveTab("stock")}
                    className={`py-1.5 rounded-lg transition text-center cursor-pointer ${
                      interactiveTab === "stock"
                        ? "bg-[#6E8F45] text-[#FBF9F5] font-bold"
                        : "text-[#A6AEA0] hover:text-[#FBF9F5]"
                    }`}
                  >
                    Ingredients
                  </button>
                  <button
                    onClick={() => setInteractiveTab("owner")}
                    className={`py-1.5 rounded-lg transition text-center cursor-pointer ${
                      interactiveTab === "owner"
                        ? "bg-[#D97706] text-[#FBF9F5] font-bold"
                        : "text-[#A6AEA0] hover:text-[#FBF9F5]"
                    }`}
                  >
                    Owner
                  </button>
                </div>

                {/* Dynamic Screen Mockup based on active tab */}
                {interactiveTab === "billing" && (
                  <div className="space-y-3 bg-[#242823] p-4 rounded-2xl border border-[#2E332D] text-xs animate-in fade-in duration-200">
                    <div className="flex justify-between items-center pb-2 border-b border-[#2E332D]">
                      <div className="flex items-center gap-2">
                        <span className="px-2 py-0.5 bg-[#6E8F45]/20 text-[#84A955] rounded font-mono font-bold">
                          Table T-04
                        </span>
                        <span className="text-[#A6AEA0]">3 Guests</span>
                      </div>
                      <span className="font-mono font-bold text-[#FBF9F5]">Total: ₹1,240.00</span>
                    </div>

                    <div className="space-y-1.5 font-mono text-[11px]">
                      <div className="flex justify-between text-[#E0E5DC]">
                        <span>2× Paneer Butter Masala</span>
                        <span>₹640</span>
                      </div>
                      <div className="flex justify-between text-[#E0E5DC]">
                        <span>4× Tandoori Garlic Naan</span>
                        <span>₹240</span>
                      </div>
                      <div className="flex justify-between text-[#E0E5DC]">
                        <span>2× Mango Lassi (Special)</span>
                        <span>₹360</span>
                      </div>
                    </div>

                    <div className="pt-2 flex items-center justify-between border-t border-[#2E332D]">
                      <span className="text-[11px] text-[#A6AEA0] flex items-center gap-1">
                        <QrCode className="w-3.5 h-3.5 text-[#6E8F45]" />
                        UPI QR for this bill
                      </span>
                      <span className="px-2 py-1 bg-[#6E8F45] text-[#FBF9F5] rounded font-bold text-[10px]">
                        Cashier: Demo account
                      </span>
                    </div>
                  </div>
                )}

                {interactiveTab === "kitchen" && (
                  <div className="space-y-3 bg-[#242823] p-4 rounded-2xl border border-[#2E332D] text-xs animate-in fade-in duration-200">
                    <div className="flex justify-between items-center pb-2 border-b border-[#2E332D]">
                      <span className="px-2 py-0.5 bg-[#D97706]/20 text-[#FBBF24] rounded font-mono font-bold">
                        Kitchen ticket #1042 · Sent 2 minutes ago
                      </span>
                      <span className="text-[10px] text-[#A6AEA0] font-mono">Orders in the kitchen</span>
                    </div>
                    <ul className="space-y-2 text-[11px]">
                      <li className="flex items-center justify-between bg-[#181A18] p-2 rounded-lg border border-[#2E332D]">
                        <span className="text-[#FBF9F5] font-semibold">2× Dal Makhani (Slow Cook)</span>
                        <span className="text-[#84A955] text-[10px] uppercase font-mono">In Prep</span>
                      </li>
                      <li className="flex items-center justify-between bg-[#181A18] p-2 rounded-lg border border-[#2E332D]">
                        <span className="text-[#FBF9F5] font-semibold">3× Butter Roti (Crispy)</span>
                        <span className="text-[#FBBF24] text-[10px] uppercase font-mono">Waiting to cook</span>
                      </li>
                    </ul>
                    <p className="text-[10px] text-[#A6AEA0] italic">Cooking Note: "Diner requested mild spice on dal"</p>
                  </div>
                )}

                {interactiveTab === "stock" && (
                  <div className="space-y-3 bg-[#242823] p-4 rounded-2xl border border-[#2E332D] text-xs animate-in fade-in duration-200">
                    <div className="flex justify-between items-center pb-2 border-b border-[#2E332D]">
                      <span className="text-xs font-bold text-[#FBF9F5]">Ingredients used for this order</span>
                      <span className="text-[10px] text-[#84A955] font-mono">Stock updated</span>
                    </div>
                    <div className="space-y-2 font-mono text-[11px]">
                      <div className="p-2 bg-[#181A18] rounded border border-[#2E332D] flex justify-between">
                        <span className="text-[#E0E5DC]">Fresh Paneer Block</span>
                        <span className="text-[#84A955]">-400g (14.2 kg rem.)</span>
                      </div>
                      <div className="p-2 bg-[#181A18] rounded border border-[#2E332D] flex justify-between">
                        <span className="text-[#E0E5DC]">Amul Butter Bulk</span>
                        <span className="text-[#84A955]">-80g (6.4 kg rem.)</span>
                      </div>
                      <div className="p-2 bg-[#181A18] rounded border border-[#D97706]/40 flex justify-between">
                        <span className="text-[#FBBF24]">Dairy Cream</span>
                        <span className="text-[#D97706] font-bold">Low Alert (0.8 L rem.)</span>
                      </div>
                    </div>
                  </div>
                )}

                {interactiveTab === "owner" && (
                  <div className="space-y-3 bg-[#242823] p-4 rounded-2xl border border-[#2E332D] text-xs animate-in fade-in duration-200">
                    <div className="flex justify-between items-center pb-2 border-b border-[#2E332D]">
                      <span className="text-xs font-bold text-[#FBF9F5]">Owner Overview</span>
                      <span className="px-2 py-0.5 bg-[#D97706]/20 text-[#FBBF24] rounded font-mono text-[10px]">
                        Choose staff access
                      </span>
                    </div>
                    <div className="grid grid-cols-2 gap-2 text-[11px] font-mono">
                      <div className="p-2 bg-[#181A18] rounded border border-[#2E332D]">
                        <p className="text-[#A6AEA0] text-[10px]">Today's Gross Sales</p>
                        <p className="text-sm font-bold text-[#FBF9F5]">₹42,850</p>
                      </div>
                      <div className="p-2 bg-[#181A18] rounded border border-[#2E332D]">
                        <p className="text-[#A6AEA0] text-[10px]">Recorded Cash Sales</p>
                        <p className="text-sm font-bold text-[#84A955]">₹14,200 (Exact)</p>
                      </div>
                    </div>
                    <p className="text-[10px] text-[#A6AEA0]">Cancelling a bill requires an authorised Manager or Owner’s 4–6 digit PIN.</p>
                  </div>
                )}

                {/* Footer status */}
                <div className="mt-4 pt-3 border-t border-[#2E332D] flex items-center justify-between text-[11px] text-[#A6AEA0]">
                  <span>Review your device and printer setup</span>
                  <SiteLink
                    href="/product" onNavigate={() => onNavigate("/product")}
                    className="inline-flex items-center justify-center text-[#84A955] hover:underline font-bold cursor-pointer"
                  >
                    Check devices and printers →
                  </SiteLink>
                </div>
              </div>
            </div>

          </div>
        </div>
      </section>

      {/* 2. THE ORDER-TO-INVENTORY WORKFLOW STRIP */}
      <section className="py-20 bg-[#F4F0E8] border-b border-[#EAE5DA]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">

          <div className="text-center max-w-2xl mx-auto mb-14 space-y-3">
            <span className="text-xs font-mono uppercase tracking-widest text-[#567234] font-bold">
              From taking the order to checking the day’s work
            </span>
            <h2 className="font-serif text-3xl sm:text-4xl text-[#181A18] tracking-tight">
              One order. A clear handoff for each team.
            </h2>
            <p className="text-sm text-[#5A6056]">
              Take the order, follow its progress in the kitchen, check ingredient use and choose what each staff member can do.
            </p>
          </div>

          {/* Interactive Steps Grid */}
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            {workflowSteps.map((step, idx) => {
              const isSelected = activeWorkflowStep === idx;
              return (
                <div
                  key={step.id}
                  onClick={() => setActiveWorkflowStep(idx)}
                  className={`p-6 rounded-2xl border transition-all duration-200 cursor-pointer text-left flex flex-col justify-between ${
                    isSelected
                      ? "bg-[#181A18] text-[#FBF9F5] border-[#181A18] shadow-lg scale-[1.02]"
                      : "bg-[#FBF9F5] text-[#1C1E1B] border-[#EAE5DA] hover:border-[#6E8F45]"
                  }`}
                >
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <span
                        className={`text-xs font-mono font-bold px-2 py-0.5 rounded ${
                          isSelected
                            ? "bg-[#242823] text-[#84A955]"
                            : "bg-[#F4F0E8] text-[#787F74]"
                        }`}
                      >
                        STEP {step.id}
                      </span>
                      <span
                        className={`text-[10px] font-mono px-2 py-0.5 rounded-full ${
                          step.badge.includes("Saffron")
                            ? "bg-[#D97706]/20 text-[#D97706] font-bold"
                            : "bg-[#6E8F45]/15 text-[#567234] font-semibold"
                        }`}
                      >
                        {step.badge}
                      </span>
                    </div>

                    <p className={`text-xs font-mono ${isSelected ? "text-[#A6AEA0]" : "text-[#787F74]"}`}>
                      {step.station}
                    </p>

                    <h3 className="font-serif text-lg font-bold leading-snug">
                      {step.title}
                    </h3>

                    <p className={`text-xs leading-relaxed ${isSelected ? "text-[#D5DBD0]" : "text-[#5A6056]"}`}>
                      {step.description}
                    </p>
                  </div>

                  <div className="pt-5 mt-4 border-t border-current/15 flex items-center justify-between">
                    <span className="text-[11px] font-mono font-semibold">
                      {step.metric}
                    </span>
                    <span className={`w-2 h-2 rounded-full ${step.statusColor}`}></span>
                  </div>
                </div>
              );
            })}
          </div>

        </div>
      </section>

      {/* 3. CORE EDITORIAL PILLARS */}
      <section className="py-20 md:py-28 border-b border-[#EAE5DA]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-16">

          <div className="flex flex-col md:flex-row md:items-end justify-between gap-6">
            <div className="space-y-3 max-w-xl">
              <span className="text-xs font-mono uppercase tracking-widest text-[#567234] font-bold">
                Operational Craft
              </span>
              <h2 className="font-serif text-3xl sm:text-4xl text-[#181A18] tracking-tight">
                Designed for the heat of the floor, not a boardroom slide deck.
              </h2>
            </div>
            <SiteLink
              href="/product" onNavigate={() => onNavigate("/product")}
              className="inline-flex items-center gap-2 text-xs font-bold text-[#181A18] hover:text-[#6E8F45] transition cursor-pointer"
            >
              <span>See all features</span>
              <ArrowRight className="w-4 h-4" />
            </SiteLink>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-8">

            {/* Pillar 1: Register Speed */}
            <div className="bg-[#F4F0E8] p-8 rounded-3xl border border-[#EAE5DA] space-y-5">
              <div className="w-12 h-12 rounded-2xl bg-[#181A18] text-[#6E8F45] flex items-center justify-center">
                <Zap className="w-6 h-6" />
              </div>
              <h3 className="font-serif text-xl font-bold text-[#181A18]">
                Order Entry & Payment Records
              </h3>
              <p className="text-xs text-[#5A6056] leading-relaxed">
                Enter the items ordered and record payment by Cash or UPI. Add your restaurant’s UPI ID to show a QR for the bill amount. Staff must check that the money has arrived before marking a UPI bill paid.
              </p>
              <ul className="space-y-2 text-xs text-[#1C1E1B] pt-2 border-t border-[#EAE5DA]">
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-[#6E8F45]" />
                  <span>Staff access on configured devices</span>
                </li>
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-[#6E8F45]" />
                  <span>Cash and manual UPI payment records</span>
                </li>
              </ul>
            </div>

            {/* Pillar 2: Recipe-Level Stock Control */}
            <div className="bg-[#F4F0E8] p-8 rounded-3xl border border-[#EAE5DA] space-y-5">
              <div className="w-12 h-12 rounded-2xl bg-[#181A18] text-[#6E8F45] flex items-center justify-center">
                <Boxes className="w-6 h-6" />
              </div>
              <h3 className="font-serif text-xl font-bold text-[#181A18]">
                Ingredients, recipes and stock
              </h3>
              <p className="text-xs text-[#5A6056] leading-relaxed">
                On plans with inventory features, enter each dish’s recipe, record purchases and see when ingredients are running low.
              </p>
              <ul className="space-y-2 text-xs text-[#1C1E1B] pt-2 border-t border-[#EAE5DA]">
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-[#6E8F45]" />
                  <span>Recipe and ingredient records</span>
                </li>
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-[#6E8F45]" />
                  <span>Purchase records and low-stock alerts</span>
                </li>
              </ul>
            </div>

            {/* Pillar 3: Owner Freedom & Anti-Theft */}
            <div className="bg-[#F4F0E8] p-8 rounded-3xl border border-[#EAE5DA] space-y-5">
              <div className="w-12 h-12 rounded-2xl bg-[#181A18] text-[#D97706] flex items-center justify-center">
                <ShieldCheck className="w-6 h-6" />
              </div>
              <h3 className="font-serif text-xl font-bold text-[#181A18]">
                Staff Access & Owner Reports
              </h3>
              <p className="text-xs text-[#5A6056] leading-relaxed">
                Give each staff member access to the screens they need. The Owner can review sales and manage staff access.
              </p>
              <ul className="space-y-2 text-xs text-[#1C1E1B] pt-2 border-t border-[#EAE5DA]">
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-[#6E8F45]" />
                  <span>Individual staff PINs and permissions</span>
                </li>
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-[#6E8F45]" />
                  <span>Available sales reports</span>
                </li>
              </ul>
            </div>

          </div>
        </div>
      </section>

      {/* 4. RESTAURANT FORMAT SELECTION CTA */}
      <section className="py-20 bg-[#FBF9F5] border-b border-[#EAE5DA]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">

          <div className="bg-[#181A18] text-[#FBF9F5] rounded-3xl p-8 sm:p-12 border border-[#2E332D] flex flex-col lg:flex-row items-center justify-between gap-8">
            <div className="space-y-4 max-w-2xl">
              <div className="inline-flex items-center gap-2 text-xs font-mono text-[#84A955]">
                <Store className="w-4 h-4" />
                <span>FORMAT COMPATIBILITY</span>
              </div>
              <h2 className="font-serif text-3xl sm:text-4xl font-bold tracking-tight text-[#FBF9F5]">
                Workflows for independent restaurants, cafés and counters.
              </h2>
              <p className="text-sm text-[#A6AEA0] leading-relaxed">
                Explore table, counter, café and kitchen workflows for one restaurant outlet.
              </p>
            </div>

            <div className="flex flex-col sm:flex-row items-center gap-3 shrink-0">
              <SiteLink
                href="/solutions" onNavigate={() => onNavigate("/solutions")}
                className="inline-flex items-center justify-center w-full sm:w-auto px-6 py-3.5 text-xs font-bold text-[#181A18] bg-[#FBF9F5] hover:bg-[#6E8F45] hover:text-[#FBF9F5] rounded-xl transition duration-150 cursor-pointer"
              >
                Find your restaurant type
              </SiteLink>
              <SiteLink
                href="/roi" onNavigate={() => onNavigate("/roi")}
                className="inline-flex items-center justify-center w-full sm:w-auto px-6 py-3.5 text-xs font-bold text-[#D97706] bg-[#242823] hover:bg-[#2E332D] rounded-xl border border-[#D97706]/40 transition duration-150 cursor-pointer"
              >
                Try the savings calculator
              </SiteLink>
            </div>
          </div>

        </div>
      </section>

      {/* 5. EDITORIAL FINAL CONVERSION STRIP */}
      <section className="py-20 text-center">
        <div className="max-w-3xl mx-auto px-4 space-y-6">
          <h2 className="font-serif text-3xl sm:text-4xl text-[#181A18] tracking-tight">
            Ready to bring calm and control to your kitchen floor?
          </h2>
          <p className="text-sm text-[#5A6056] leading-relaxed">
            Bring your menu, recipes and the devices you plan to use to a 15-minute demo. See how orders, kitchen tickets, bills and stock work for one outlet during early access.
          </p>
          <div className="pt-2 flex flex-col sm:flex-row items-center justify-center gap-3">
            <SiteLink
              href="/contact" onNavigate={() => onNavigate("/contact")}
              className="inline-flex items-center justify-center px-7 py-3.5 text-sm font-bold text-[#FBF9F5] bg-[#181A18] hover:bg-[#6E8F45] rounded-xl transition duration-200 shadow-md cursor-pointer border border-[#2E332D]"
            >
              Schedule Your Walkthrough
            </SiteLink>
            <SiteLink
              href="/pricing" onNavigate={() => onNavigate("/pricing")}
              className="inline-flex items-center justify-center px-6 py-3.5 text-sm font-bold text-[#181A18] bg-[#F4F0E8] hover:bg-[#EAE5DA] rounded-xl border border-[#EAE5DA] transition cursor-pointer"
            >
              Review Transparent Pricing
            </SiteLink>
          </div>
        </div>
      </section>

    </div>
  );
}
