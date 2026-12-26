import { useState, useEffect } from "react";
import { PLAN_LIMITS, trialDefaults, ids } from "../../../shared/planCatalog";

export function usePublicPlans() {
  const [snapshot, set] = useState({
    plans: PLAN_LIMITS,
    trial: trialDefaults,
  });
  useEffect(() => {
    let controller: AbortController;
    async function refresh() {
      if (document.hidden) return;
      controller?.abort();
      const signal = (controller = new AbortController()).signal;
      try {
        const res = await fetch("https://app.aatmyampos.in/api/public/plans", {
          credentials: "omit",
          cache: "no-store",
          signal,
        });
        if (!res.ok) return;
        const data = await res.json();
        if (
          !signal.aborted &&
          data.trial &&
          ids.every((id) => Array.isArray(data.plans?.[id]?.highlights))
        )
          set(data);
      } catch {
        /* Retain the last complete catalog on transient network errors. */
      }
    }
    void refresh();
    const timer = setInterval(refresh, 30000);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      controller?.abort();
      clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, []);
  return snapshot;
}
