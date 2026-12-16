import React from "react";
import { createRoot } from "react-dom/client";
import { getPageSeo, publicPagePath } from "../shared/marketing-seo";
import MarketingApp from "./features/marketing/MarketingApp";
import PublicWebsiteStatistics from "./features/marketing/components/PublicWebsiteStatistics";
import LegalPage from "./features/shared/components/LegalPage";
import AICopilot from "./features/copilot/AICopilot";
import "./index.css";

const seo = getPageSeo(window.location.href);
if (seo.appPage || new URLSearchParams(location.search).get("checkout") === "return") {
  location.replace("https://aatmyam-marketing-preview.onrender.com" + location.pathname + location.search + location.hash);
} else {
  const path = seo.path;
  const legal = path === "/privacy" || path === "/terms" || path === "/refund-policy";
  createRoot(document.getElementById("root")!).render(<>
    {legal ? <LegalPage page={path.slice(1) as "privacy" | "terms" | "refund-policy"} onBack={() => location.assign("/")} /> :
      <MarketingApp onOpenLogin={() => location.assign("/login")} onOpenSignup={() => location.assign("/signup")}
        onOpenLegal={page => location.assign(publicPagePath("/" + page))} />}
    {!legal && <AICopilot activeTenant={{tenantId:"public", name:"Website visitor"}} currentStaff={null} />}
    <PublicWebsiteStatistics publicView />
  </>);
}
