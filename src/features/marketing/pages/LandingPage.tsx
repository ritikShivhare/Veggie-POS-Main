import React from "react";
import { ArrowRight } from "lucide-react";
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

export default function LandingPage({ page, go }: { page: Landing; go: Navigate }) {
  const plan = PLAN_LIMITS[page.plan];
  return <article className="max-w-6xl mx-auto px-6 pt-28 pb-14">
    <nav aria-label="Breadcrumb" className="text-sm text-[#50633F] mb-10">
      <SiteLink href="/" onNavigate={() => go("/")} className="underline">Home</SiteLink> / {page.label}
    </nav>
    <div className="grid lg:grid-cols-[3fr_2fr] items-center gap-12">
      <header>
        <p className="uppercase text-xs font-bold tracking-widest text-[#526C37]">Aatmyam POS · Early access</p>
        <h1 className="font-serif text-4xl sm:text-5xl lg:text-6xl tracking-tight my-6">{page.heading}</h1>
        <p className="text-lg text-[#50564E] leading-relaxed">{page.description}</p>
        <div className="flex flex-wrap items-center gap-6 mt-8">
          <SiteLink href="/contact" onNavigate={() => go("/contact")} className="rounded-full bg-[#425C2B] text-white px-6 py-3 font-semibold">Book a walkthrough</SiteLink>
          <SiteLink href="/pricing" onNavigate={() => go("/pricing")} className="underline underline-offset-4">Compare plans</SiteLink>
        </div>
      </header>
      <aside className="bg-[#20291E] text-white rounded-3xl p-6 sm:p-9">
        <h2 className="font-serif text-3xl text-[#D4E8AE] mb-6">{page.example}</h2>
        <dl className="font-mono text-sm">{page.rows.map(([k,v]) =>
          <div key={k} className="flex justify-between gap-4 py-4 border-t border-dashed border-white/30">
            <dt>{k}</dt><dd className="whitespace-nowrap">{v}</dd>
          </div>)}</dl>
        <p className="text-sm leading-relaxed text-[#DBE2D8] mt-3">{page.note}</p>
      </aside>
    </div>
    <section className="my-16 border-y border-black/10 py-12">
      <h2 className="font-serif text-3xl sm:text-4xl">{page.section}</h2>
      <ol className="grid md:grid-cols-3 gap-8 mt-8">{page.steps.map(([title, body],i) =>
        <li key={title}><span className="font-mono text-[#526C37]">0{i+1}</span>
          <h3 className="text-xl font-semibold mt-3 mb-2">{title}</h3>
          <p className="leading-relaxed text-[#50564E]">{body}</p></li>)}</ol>
      <SiteLink className="inline-block mt-8 underline text-[#425C2B]" href={page.guide} onNavigate={() => go(page.guide)}>{page.guideLabel}</SiteLink>
    </section>
    <section className="max-w-3xl">
      <h2 className="font-serif text-3xl">{plan.label} · ₹{plan.price}{plan.price ? " per 30 days" : " subscription fee"}</h2>
      {page.questions.map(([q,a]) => <div key={q} className="mt-6"><h3 className="font-semibold text-lg">{q}</h3><p className="mt-2 leading-relaxed text-[#50564E]">{a}</p></div>)}
    </section>
  </article>;
}
