import React from "react";
import { useAppContext } from "../../shared/context/AppContext";
import WebsiteStatisticsConsent from "./WebsiteStatisticsConsent";

export default function WebsiteStatistics() {
  const { currentStaff, isSessionBootstrapComplete, showSignup, showAdminPanel, showTerminalLogin } = useAppContext();
  return <WebsiteStatisticsConsent scopeAllowed={Boolean(isSessionBootstrapComplete && !currentStaff && !showSignup && !showAdminPanel && !showTerminalLogin)} />;
}
