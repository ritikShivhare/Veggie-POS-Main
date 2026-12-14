import React from "react";
import type { RestaurantTenant, StaffMember } from "../shared/types";
import MarketingAssistant from "../marketing/components/MarketingAssistant";

/** Compatibility for earlier public-page imports. Never pass restaurant context to website help. */
export default function AICopilot(_props: { activeTenant: Pick<RestaurantTenant, "tenantId" | "name">; currentStaff: StaffMember | null }) {
  return <MarketingAssistant />;
}
