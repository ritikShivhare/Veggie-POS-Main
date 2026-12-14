import React from "react";
import { useAppContext } from "../../shared/context/AppContext";
import PublicWebsiteStatistics from "./PublicWebsiteStatistics";

export default function WebsiteStatistics() {
  const { currentStaff, isSessionBootstrapComplete, showSignup, showAdminPanel, showTerminalLogin } = useAppContext();
  return <PublicWebsiteStatistics publicView={isSessionBootstrapComplete && !currentStaff && !showSignup && !showAdminPanel && !showTerminalLogin} />;
}
