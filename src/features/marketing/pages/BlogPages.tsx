import React from "react";
import { BLOG_PATH, BLOG_POSTS, FOOD_COST_PATH, PETPOOJA_COMPARISON_PATH } from "../../../../shared/marketing-growth";
import { PLAN_LIMITS } from "../../../../shared/planCatalog";
import SiteLink from "../components/SiteLink";
import type { MarketingRoute } from "../types";

type Navigation = { onNavigate: (route: MarketingRoute) => void };
const contentWidth = "mx-auto max-w-4xl px-4 pb-20 pt-28 sm:px-6 md:pt-36";

export function BlogIndexPage({ onNavigate }: Navigation) {
  return (
    <div className={contentWidth}>
      <header className="mb-8 space-y-4">
        <h1 className="font-serif text-4xl leading-tight sm:text-5xl">Restaurant POS buying guides</h1>
        <p className="leading-relaxed text-[#50564E]">Plan billing software, equipment and training for your café or restaurant in India.</p>
      </header>
      <ul className="grid gap-4 sm:grid-cols-2">
        {BLOG_POSTS.map(post => (
          <li key={post.path} className="rounded-3xl border border-[#E5E1D7] bg-white p-5 sm:p-6">
            <h2 className="font-serif text-2xl">
              <SiteLink href={post.path} onNavigate={() => onNavigate(post.path)} className="hover:underline">{post.title}</SiteLink>
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-[#50564E]">{post.description}</p>
          </li>
        ))}
      </ul>
    </div>
  );
}

function OutletPlanPrices() {
  return (
    <table className="w-full text-left text-sm">
      <caption className="mb-3 text-left font-semibold">Aatmyam Pos subscription prices for one outlet</caption>
      <thead className="bg-[#EBF2E4]">
        <tr>
          <th scope="col" className="p-2 sm:p-3">Plan</th>
          <th scope="col" className="p-2 sm:p-3">Price per 30 days</th>
          <th scope="col" className="p-2 sm:p-3">Orders</th>
        </tr>
      </thead>
      <tbody>
        {Object.values(PLAN_LIMITS).map(plan => (
          <tr key={plan.label} className="border-b border-[#E5E1D7]">
            <th scope="row" className="p-2 font-medium sm:p-3">{plan.label}</th>
            <td className="p-2 sm:p-3">₹{plan.price.toLocaleString("en-IN")}</td>
            <td className="p-2 sm:p-3">{plan.monthlyOrders < 0 ? "Unlimited, subject to fair use" : plan.monthlyOrders}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export function BlogPostPage({ post, onNavigate }: Navigation & { post: (typeof BLOG_POSTS)[number] }) {
  return (
    <article className={`${contentWidth} space-y-9`}>
      <header className="space-y-4">
        <SiteLink href={BLOG_PATH} onNavigate={() => onNavigate(BLOG_PATH)} className="text-sm font-bold text-[#375125] underline underline-offset-4">All buying guides</SiteLink>
        <h1 className="font-serif text-4xl leading-tight sm:text-5xl">{post.title}</h1>
        <p className="leading-relaxed text-[#50564E]">{post.intro}</p>
      </header>

      {post.sections.map(section => (
        <section key={section.heading} className="space-y-3 leading-relaxed text-[#50564E]">
          <h2 className="font-serif text-2xl text-[#181A18]">{section.heading}</h2>
          {section.paragraphs.map(paragraph => <p key={paragraph}>{paragraph}</p>)}
          {"showOutletPricing" in section && section.showOutletPricing && (
            <>
              <OutletPlanPrices />
              <p><SiteLink href="/pricing" onNavigate={() => onNavigate("/pricing")} className="font-semibold text-[#375125] underline underline-offset-4">See all plan features and current pricing.</SiteLink></p>
            </>
          )}
        </section>
      ))}

      <section className="space-y-4 rounded-3xl bg-[#EBF2E4] p-5 sm:p-7">
        <h2 className="font-serif text-2xl">Use your own numbers</h2>
        <ul className="space-y-2 text-sm font-bold text-[#375125]">
          {([
            { path: FOOD_COST_PATH, label: "Calculate food cost and profit per dish" },
            { path: PETPOOJA_COMPARISON_PATH, label: "Compare Aatmyam Pos and Petpooja" },
            { path: "/contact", label: "Book a 15-minute live demo" },
          ] as const).map(link => (
            <li key={link.path}><SiteLink href={link.path} onNavigate={() => onNavigate(link.path)} className="underline underline-offset-4">{link.label}</SiteLink></li>
          ))}
        </ul>
      </section>
    </article>
  );
}
