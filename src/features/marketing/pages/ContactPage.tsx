import SiteLink from "../components/SiteLink";
import React, { useState, useEffect, useRef } from "react";
import { MarketingRoute, DemoRequest } from "../types";
import {
  Calendar,
  Clock,
  CheckCircle2,
  ShieldCheck,
  ArrowRight,
  Building,
  Store,
  Terminal,
  MapPin,
  MessageSquare,
  Copy,
  Check,
  RefreshCw
} from "lucide-react";

interface ContactPageProps {
  onNavigate: (route: MarketingRoute) => void;
}

export default function ContactPage({ onNavigate }: ContactPageProps) {
  const [formData, setFormData] = useState<DemoRequest>({
    fullName: "",
    email: "",
    phone: "",
    restaurantName: "",
    address: "",
    format: "casual-dine",
    outletCount: "1",
    primaryGoal: "Fast PIN billing & speed at register",
    preferredDate: new Date(Date.now() + 86400000).toISOString().slice(0, 10),
    preferredTime: "morning",
    notes: ""
  });

  const [isSubmitted, setIsSubmitted] = useState<boolean>(false);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [createdLeadId, setCreatedLeadId] = useState<string | null>(null);
  const [previousSlotExpired, setPreviousSlotExpired] = useState<boolean>(false);
  const [expiredDateStr, setExpiredDateStr] = useState<string>("");
  const [submitError, setSubmitError] = useState<string | null>(null);
  const activeRequest = useRef<AbortController | null>(null);

  // Browser storage can prefill a draft, but cannot confirm a saved enquiry.
  useEffect(() => {
    try {
      const stored = localStorage.getItem("veggiepos_walkthrough_lead");
      if (stored) {
        const parsed = JSON.parse(stored);
        if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
          const savedDetails = Object.fromEntries(
            Object.entries(parsed).filter(([key, value]) =>
              Object.hasOwn(formData, key) && typeof value === "string"
            )
          ) as Partial<DemoRequest>;
          if (!savedDetails.restaurantName && !savedDetails.fullName) return;
          const todayStr = new Date().toISOString().slice(0, 10);
          const isExpired = savedDetails.preferredDate ? savedDetails.preferredDate < todayStr : false;

          if (isExpired) {
            setPreviousSlotExpired(true);
            setExpiredDateStr(savedDetails.preferredDate!);
          }
          setFormData(current => ({
            ...current,
            ...savedDetails,
            preferredDate: isExpired
              ? new Date(Date.now() + 86400000).toISOString().slice(0, 10)
              : savedDetails.preferredDate || current.preferredDate,
            preferredTime: savedDetails.preferredTime || current.preferredTime
          }));
        }
      }
    } catch (err) {
      console.warn("Could not retrieve saved walkthrough booking:", err);
    }
  }, []);

  useEffect(() => () => {
    const request = activeRequest.current;
    activeRequest.current = null;
    request?.abort();
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (activeRequest.current) return;
    const request = new AbortController();
    activeRequest.current = request;
    const submittedDetails = { ...formData };
    setIsSubmitting(true);
    setSubmitError(null);
    const timeout = window.setTimeout(() => request.abort(), import.meta.env.MODE === "pages" ? 90_000 : 15_000);

    try {
      const res = await fetch("/api/leads/walkthrough", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(submittedDetails),
        signal: request.signal
      });
      const data = await res.json();
      if (
        request.signal.aborted || !res.ok || data?.success !== true ||
        typeof data.lead?.id !== "string" || !data.lead.id.trim()
      ) {
        throw new Error("Walkthrough request was not confirmed.");
      }
      if (activeRequest.current !== request) return;
      setCreatedLeadId(data.lead.id);
      setFormData(submittedDetails);
      setIsSubmitted(true);
      setPreviousSlotExpired(false);
      try {
        localStorage.setItem("veggiepos_walkthrough_lead", JSON.stringify({ ...submittedDetails, id: data.lead.id }));
      } catch (storageErr) {}
    } catch {
      if (activeRequest.current !== request) return;
      setSubmitError("We couldn't confirm your walkthrough request. Your details are still here. Please try again.");
    } finally {
      window.clearTimeout(timeout);
      if (activeRequest.current === request) {
        activeRequest.current = null;
        setIsSubmitting(false);
      }
    }
  };

  const handleScheduleAgain = () => {
    setIsSubmitted(false);
    setPreviousSlotExpired(false);
    setSubmitError(null);
    setFormData((prev) => ({
      ...prev,
      preferredDate: new Date(Date.now() + 86400000).toISOString().slice(0, 10),
      preferredTime: prev.preferredTime || "morning"
    }));
  };

  const checklistItems = [
    {
      title: "Review the current product",
      desc: "See the available order, kitchen, inventory, and staff workflows."
    },
    {
      title: "Discuss your device setup",
      desc: "Share the devices and printers you use so we can discuss compatibility."
    },
    {
      title: "Talk through your restaurant workflow",
      desc: "We can review your menu, staff roles, and kitchen process together."
    },
    {
      title: "Discuss early-access setup",
      desc: "We will explain the current setup process and any steps still in progress."
    }
  ];

  return (
    <div className="bg-[#FBF9F5] text-[#1C1E1B] min-h-screen">

      {/* 1. CONTACT HERO */}
      <section className="pt-28 pb-14 md:pt-36 md:pb-20 border-b border-[#EAE5DA]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="max-w-3xl space-y-5">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#EBF2E4] border border-[#D5E3C8] text-xs font-mono font-bold text-[#567234]">
              <Calendar className="w-3.5 h-3.5" />
              <span>SCHEDULE AN OPERATIONAL WALKTHROUGH</span>
            </div>
            <h1 className="font-serif text-4xl sm:text-5xl lg:text-6xl tracking-tight text-[#181A18] leading-[1.12]">
              Book a 15-minute <br />
              <span className="text-[#6E8F45] italic">live walkthrough.</span>
            </h1>
            <address className="my-4 px-4 py-3 text-sm not-italic rounded-xl bg-[#EDF2E7] text-[#25331E]">
              <strong className="block">Operated by Ritik Shivhare</strong>

            </address>
            <p className="text-base sm:text-lg text-[#5A6056] leading-relaxed">
              Request a walkthrough of the current order, kitchen, inventory and staff workflows. Bring your menu and device requirements so we can discuss the early-access setup for one outlet.
            </p>
          </div>
        </div>
      </section>

      {/* 2. DEMO FORM & IMPLEMENTATION CHECKLIST */}
      <section className="py-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-start">

            {/* Left: Interactive Qualified Request Form */}
            <div className="lg:col-span-7 bg-[#F4F0E8] border border-[#EAE5DA] rounded-3xl p-6 sm:p-10 shadow-sm">

              {isSubmitted ? (
                <div className="space-y-6 text-center py-8 animate-in zoom-in-95 duration-200">
                  <div className="w-16 h-16 rounded-full bg-[#EBF2E4] border border-[#D5E3C8] text-[#567234] flex items-center justify-center mx-auto">
                    <CheckCircle2 className="w-8 h-8 text-[#6E8F45]" />
                  </div>
                  <div className="space-y-2">
                    <h2 className="font-serif text-3xl font-bold text-[#181A18]">
                      Walkthrough Request Received
                    </h2>
                    <p className="text-sm text-[#5A6056] max-w-md mx-auto leading-relaxed">
                      Thank you, <span className="font-bold text-[#181A18]">{formData.fullName}</span>. We received your request to discuss Aatmyam Pos for <span className="font-bold text-[#181A18]">{formData.restaurantName}</span>.
                    </p>
                  </div>

                  {/* Summary Box with Address Column (Matching Image 3) */}
                  <div className="p-4 bg-[#FBF9F5] rounded-2xl border border-[#EAE5DA] max-w-md mx-auto text-xs text-[#787F74] text-left space-y-2">
                    <div className="flex items-start justify-between gap-2 border-b border-[#EAE5DA] pb-2">
                      <span className="font-mono text-[10px] uppercase font-bold text-[#567234]">REQUEST SUMMARY</span>
                      {createdLeadId && (
                        <span className="font-mono text-[10px] text-slate-400">ID: {createdLeadId}</span>
                      )}
                    </div>
                    <p className="flex items-center gap-2">
                      <Store className="w-3.5 h-3.5 text-[#181A18] shrink-0" />
                        <span>Restaurant: <strong className="text-[#181A18]">{formData.restaurantName}</strong></span>
                    </p>
                    <p className="flex items-start gap-2">
                      <MapPin className="w-3.5 h-3.5 text-rose-600 shrink-0 mt-0.5" />
                      <span>Address: <strong className="text-[#181A18]">{formData.address || "Address specified"}</strong></span>
                    </p>
                    <p className="flex items-center gap-2 font-mono">
                      <Calendar className="w-3.5 h-3.5 text-[#6E8F45] shrink-0" />
                      <span>Preferred Slot: <strong className="text-[#181A18]">{formData.preferredDate || "Upcoming"} ({formData.preferredTime.toUpperCase()})</strong></span>
                    </p>
                    <p className="flex items-center gap-2 font-mono">
                      <Building className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
                      <span>Format & Outlets: <strong className="text-[#181A18]">{formData.format} • {formData.outletCount} Outlet(s)</strong></span>
                    </p>
                  </div>

                  <div className="pt-2 flex flex-col sm:flex-row items-center justify-center gap-3">
                    <button
                      type="button"
                      onClick={handleScheduleAgain}
                      className="px-5 py-3 text-xs font-bold text-[#181A18] bg-[#FBF9F5] hover:bg-[#EAE5DA] rounded-xl border border-[#EAE5DA] transition cursor-pointer flex items-center justify-center gap-1.5"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      <span>Edit Walkthrough Request</span>
                    </button>
                    <SiteLink
                      href="/" onNavigate={() => onNavigate("/")}
                      className="inline-flex items-center justify-center px-6 py-3 text-xs font-bold text-[#FBF9F5] bg-[#181A18] hover:bg-[#6E8F45] rounded-xl transition cursor-pointer"
                    >
                      Return to Homepage
                    </SiteLink>
                    <SiteLink
                      href="/pricing" onNavigate={() => onNavigate("/pricing")}
                      className="inline-flex items-center justify-center px-5 py-3 text-xs font-bold text-[#181A18] bg-[#FBF9F5] hover:bg-[#EAE5DA] rounded-xl border border-[#EAE5DA] transition cursor-pointer"
                    >
                      Review Pricing Tiers
                    </SiteLink>
                  </div>
                </div>
              ) : (
                <form onSubmit={handleSubmit} className="space-y-6" aria-busy={isSubmitting}>
                  {/* Restored browser draft with an outdated preferred date */}
                  {previousSlotExpired && (
                    <div className="p-4 bg-amber-50 border border-amber-200/90 rounded-2xl text-xs text-amber-900 flex items-start gap-3 animate-in fade-in duration-150">
                      <Clock className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                      <div className="space-y-0.5">
                        <p className="font-bold">Your saved preferred date ({expiredDateStr}) has passed.</p>
                        <p className="text-amber-700 text-[11px] leading-relaxed">
                          Your details were restored from this browser. Choose a new preferred date and submit the form to request a walkthrough.
                        </p>
                      </div>
                    </div>
                  )}

                  <div className="space-y-1 pb-2 border-b border-[#EAE5DA]">
                    <h2 className="font-serif text-2xl font-bold text-[#181A18]">
                      Tell us about your restaurant setup
                    </h2>
                    <p className="text-xs text-[#5A6056]">
                      We’ll prepare the demonstration specifically for your floor dynamics.
                    </p>
                  </div>

                  {/* Name and Email */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="space-y-1.5">
                      <label className="text-xs font-sans font-bold text-[#181A18]">
                        Your Full Name *
                      </label>
                      <input
                        type="text"
                        required
                        placeholder="e.g. Ritik Sharma"
                        value={formData.fullName}
                        onChange={(e) => setFormData({ ...formData, fullName: e.target.value })}
                        className="w-full px-3.5 py-2.5 bg-[#FBF9F5] border border-[#EAE5DA] rounded-xl text-xs text-[#1C1E1B] focus:outline-hidden focus:border-[#6E8F45]"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <label className="text-xs font-sans font-bold text-[#181A18]">
                        Work Email *
                      </label>
                      <input
                        type="email"
                        required
                        placeholder="owner@yourrestaurant.com"
                        value={formData.email}
                        onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                        className="w-full px-3.5 py-2.5 bg-[#FBF9F5] border border-[#EAE5DA] rounded-xl text-xs text-[#1C1E1B] focus:outline-hidden focus:border-[#6E8F45]"
                      />
                    </div>
                  </div>

                  {/* Phone & Restaurant Name */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="space-y-1.5">
                      <label className="text-xs font-sans font-bold text-[#181A18]">
                        Phone / WhatsApp Number *
                      </label>
                      <input
                        type="tel"
                        required
                        placeholder="+91 XXXXX XXXXX"
                        value={formData.phone}
                        onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                        className="w-full px-3.5 py-2.5 bg-[#FBF9F5] border border-[#EAE5DA] rounded-xl text-xs text-[#1C1E1B] focus:outline-hidden focus:border-[#6E8F45]"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <label className="text-xs font-sans font-bold text-[#181A18]">
                        Restaurant / Brand Name *
                      </label>
                      <input
                        type="text"
                        required
                        placeholder="e.g. Spice Route Kitchens"
                        value={formData.restaurantName}
                        onChange={(e) => setFormData({ ...formData, restaurantName: e.target.value })}
                        className="w-full px-3.5 py-2.5 bg-[#FBF9F5] border border-[#EAE5DA] rounded-xl text-xs text-[#1C1E1B] focus:outline-hidden focus:border-[#6E8F45]"
                      />
                    </div>
                  </div>

                  {/* Address Column (Added as requested by user) */}
                  <div className="space-y-1.5">
                    <label className="text-xs font-sans font-bold text-[#181A18] flex items-center justify-between">
                      <span className="flex items-center gap-1.5">
                        <MapPin className="w-3.5 h-3.5 text-[#6E8F45]" />
                        <span>Restaurant / Outlet Address *</span>
                      </span>
                      <span className="text-[10px] text-[#787F74] font-normal">Shop No, Street, City & Pincode</span>
                    </label>
                    <textarea
                      required
                      rows={2}
                      placeholder="e.g. Shop 12, Ground Floor, Galaxy Mall, MG Road, Pune, Maharashtra - 411001"
                      value={formData.address}
                      onChange={(e) => setFormData({ ...formData, address: e.target.value })}
                      className="w-full px-3.5 py-2.5 bg-[#FBF9F5] border border-[#EAE5DA] rounded-xl text-xs text-[#1C1E1B] focus:outline-hidden focus:border-[#6E8F45] resize-none"
                    />
                  </div>

                  {/* Format and Outlets */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="space-y-1.5">
                      <label className="text-xs font-sans font-bold text-[#181A18]">
                        Primary Format
                      </label>
                      <select
                        value={formData.format}
                        onChange={(e) => setFormData({ ...formData, format: e.target.value as any })}
                        className="w-full px-3.5 py-2.5 bg-[#FBF9F5] border border-[#EAE5DA] rounded-xl text-xs text-[#1C1E1B] focus:outline-hidden focus:border-[#6E8F45]"
                      >
                        <option value="casual-dine">Casual & Fine Dine-In</option>
                        <option value="qsr">QSR & Fast Counter</option>
                        <option value="cafe-bakery">Café & Bakery</option>
                        <option value="cloud-kitchen">Cloud Kitchen / Delivery</option>
                        <option value="other">Other Food Service</option>
                      </select>
                    </div>

                    <div className="space-y-1.5">
                      <label className="text-xs font-sans font-bold text-[#181A18]">
                        Number of Outlets
                      </label>
                      <select
                        value={formData.outletCount}
                        onChange={(e) => setFormData({ ...formData, outletCount: e.target.value })}
                        className="w-full px-3.5 py-2.5 bg-[#FBF9F5] border border-[#EAE5DA] rounded-xl text-xs text-[#1C1E1B] focus:outline-hidden focus:border-[#6E8F45]"
                      >
                        <option value="1">1 Single Outlet</option>
                      </select>
                    </div>
                  </div>

                  {/* Primary Focus */}
                  <div className="space-y-1.5">
                    <label className="text-xs font-sans font-bold text-[#181A18]">
                      What is your biggest operational focus right now?
                    </label>
                    <select
                      value={formData.primaryGoal}
                      onChange={(e) => setFormData({ ...formData, primaryGoal: e.target.value })}
                      className="w-full px-3.5 py-2.5 bg-[#FBF9F5] border border-[#EAE5DA] rounded-xl text-xs text-[#1C1E1B] focus:outline-hidden focus:border-[#6E8F45]"
                    >
                      <option value="Order entry and billing">
                        Order entry and billing
                      </option>
                      <option value="Recipe BOM stock & ingredient leakage control">
                        Recipe BOM stock & ingredient leakage control
                      </option>
                      <option value="Kitchen order status">
                        Kitchen order status
                      </option>
                      <option value="Staff roles and permissions">
                        Staff roles and permissions
                      </option>
                    </select>
                  </div>

                  {/* Preferred Date & Timing */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="space-y-1.5">
                      <label className="text-xs font-sans font-bold text-[#181A18] flex items-center gap-1.5">
                        <Calendar className="w-3.5 h-3.5 text-[#6E8F45]" />
                        <span>Preferred Walkthrough Date</span>
                      </label>
                      <input
                        type="date"
                        min={new Date().toISOString().slice(0, 10)}
                        value={formData.preferredDate}
                        onChange={(e) => setFormData({ ...formData, preferredDate: e.target.value })}
                        className="w-full px-3.5 py-2.5 bg-[#FBF9F5] border border-[#EAE5DA] rounded-xl text-xs text-[#1C1E1B] focus:outline-hidden focus:border-[#6E8F45]"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <label className="text-xs font-sans font-bold text-[#181A18] flex items-center gap-1.5">
                        <Clock className="w-3.5 h-3.5 text-[#6E8F45]" />
                        <span>Preferred Time Slot</span>
                      </label>
                      <div className="grid grid-cols-3 gap-1.5">
                        {[
                          { label: "Morning", val: "morning" },
                          { label: "Afternoon", val: "afternoon" },
                          { label: "Evening", val: "evening" }
                        ].map((t) => (
                          <button
                            key={t.val}
                            type="button"
                            onClick={() => setFormData({ ...formData, preferredTime: t.val })}
                            className={`p-2 rounded-xl text-xs font-sans font-semibold border transition text-center cursor-pointer ${
                              formData.preferredTime === t.val
                                ? "bg-[#181A18] text-[#FBF9F5] border-[#181A18]"
                                : "bg-[#FBF9F5] text-[#5A6056] border-[#EAE5DA] hover:border-[#6E8F45]"
                            }`}
                          >
                            {t.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>

                  {/* Submit Button */}
                  <div className="pt-2">
                    {submitError && (
                      <p id="walkthrough-submit-error" role="alert" className="mb-3 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800">
                        {submitError}
                      </p>
                    )}
                    <button
                      type="submit"
                      disabled={isSubmitting}
                      aria-describedby={submitError ? "walkthrough-submit-error" : undefined}
                      className="w-full py-4 text-xs font-bold text-[#FBF9F5] bg-[#181A18] hover:bg-[#6E8F45] rounded-xl transition duration-150 flex items-center justify-center gap-2 shadow-md cursor-pointer disabled:opacity-50"
                    >
                      {isSubmitting ? (
                        <span>Submitting request...</span>
                      ) : (
                        <>
                          <span>Confirm Walkthrough Request</span>
                          <ArrowRight className="w-4 h-4" />
                        </>
                      )}
                    </button>
                    <p className="text-[11px] text-[#787F74] text-center mt-2.5">
                      Early access • We’ll contact you to arrange a walkthrough
                    </p>
                  </div>

                </form>
              )}

            </div>

            {/* Right: Walkthrough information */}
            <div className="lg:col-span-5 space-y-8">

              <div className="bg-[#181A18] text-[#FBF9F5] rounded-3xl p-6 sm:p-8 border border-[#2E332D] space-y-6 shadow-lg">
                <div className="space-y-2">
                  <span className="text-xs font-mono text-[#84A955] uppercase font-bold">
                    EARLY-ACCESS WALKTHROUGH
                  </span>
                  <h3 className="font-serif text-2xl font-bold text-[#FBF9F5]">
                    What we can discuss:
                  </h3>
                </div>

                <div className="space-y-4">
                  {checklistItems.map((item, idx) => (
                    <div key={idx} className="flex items-start gap-3 text-xs">
                      <div className="w-6 h-6 rounded-full bg-[#6E8F45] text-[#FBF9F5] flex items-center justify-center font-mono font-bold text-[11px] shrink-0 mt-0.5">
                        {idx + 1}
                      </div>
                      <div className="space-y-0.5">
                        <p className="font-bold text-[#FBF9F5]">{item.title}</p>
                        <p className="text-[#A6AEA0] leading-relaxed">{item.desc}</p>
                      </div>
                    </div>
                  ))}
                </div>

                <div className="pt-4 border-t border-[#2E332D] flex items-center justify-between text-xs text-[#A6AEA0]">
                  <span>Product status:</span>
                  <span className="font-mono font-bold text-[#6E8F45]">Early access</span>
                </div>
              </div>

            </div>

          </div>

        </div>
      </section>

    </div>
  );
}
