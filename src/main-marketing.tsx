/// <reference types="vite/client" />
import React from "react";
import { createRoot } from "react-dom/client";
import MarketingAssistant from "./features/marketing/components/MarketingAssistant";
import MarketingApp from "./features/marketing/MarketingApp";
import WebsiteStatisticsConsent from "./features/marketing/components/WebsiteStatisticsConsent";
import LegalPage from "./features/shared/components/LegalPage";
import { isMarketingRoute } from "./features/marketing/types";
import { legacyRestaurantTarget, marketingAppUrl, normalizeMarketingPath } from "./features/marketing/hosting";
import "./index.css";

const legacyTarget = legacyRestaurantTarget(window.location.href);
if (legacyTarget) {
  window.location.replace(legacyTarget);
} else {
// Retire the old root POS shell on the marketing origin without deleting any
// local orders, browser storage, cached files or the app subdomain's worker.
if ("serviceWorker" in navigator) {
  void navigator.serviceWorker.getRegistrations().then(registrations => {
    for (const registration of registrations) {
      const script = registration.active?.scriptURL || registration.waiting?.scriptURL || registration.installing?.scriptURL;
      if (script && new URL(script).origin === location.origin && new URL(script).pathname === "/sw.js") {
        void registration.unregister();
      }
    }
  }).catch(() => {});
}
const path = normalizeMarketingPath(window.location.pathname);
const legalPages = ["/terms", "/privacy", "/refund-policy"];
const content = legalPages.includes(path)
  ? <LegalPage page={path.slice(1) as "terms" | "privacy" | "refund-policy"} onBack={() => window.location.assign("/")} />
  : isMarketingRoute(path)
    ? <MarketingApp initialRoute={path}
        onOpenLogin={() => window.location.assign(marketingAppUrl("/login"))}
        onOpenSignup={() => window.location.assign(marketingAppUrl("/signup"))}
        onOpenLegal={page => window.location.assign("/" + page)} />
    : <main className="p-8"><h1>Page not found</h1><a href="/">Return to website</a></main>;

createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    {content}
    <MarketingAssistant />
    <WebsiteStatisticsConsent scopeAllowed={true} />
  </React.StrictMode>
);
}
