import React from "react";
import SiteLink from "./SiteLink";
import { usePublicPlans } from "../usePublicPlans";
import type { MarketingRoute } from "../types";

export default function PlanSummary({ onNavigate }: { onNavigate: (route: MarketingRoute) => void }) {
  const { plans } = usePublicPlans();
  return (
    <section aria-label="Aatmyam POS subscription prices" className="space-y-2 py-2 text-sm">
      <ul className="flex flex-wrap gap-2">
        {[plans.free, plans.pro, plans.enterprise].map(plan => (
          <li key={plan.label} className="rounded-lg border border-current/20 px-3 py-2">
            {plan.label} <strong className="whitespace-nowrap">{`₹${plan.price}`}</strong>
          </li>
        ))}
      </ul>
      <p>Paid plans are billed per outlet every 30 days, including all charges.{" "}
        <SiteLink href="/pricing" onNavigate={() => onNavigate("/pricing")} className="font-semibold underline underline-offset-4">
          Compare plans
        </SiteLink>
      </p>
    </section>
  );
}
