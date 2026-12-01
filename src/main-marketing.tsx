/// <reference types="vite/client" />
import React from "react";
import { createRoot } from "react-dom/client";
import MarketingApp from "./features/marketing/MarketingApp";
import WebsiteStatisticsConsent from "./features/marketing/components/WebsiteStatisticsConsent";
import LegalPage from "./features/shared/components/LegalPage";
import { isMarketingRoute } from "./features/marketing/types";
import { marketingAppUrl, normalizeMarketingPath } from "./features/marketing/hosting";
import "./index.css";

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
    <WebsiteStatisticsConsent scopeAllowed={true} />
  </React.StrictMode>
);
