import {closeDutyShift} from "../../staff/closeDutyShift";
import {isCurrency} from '../../../../shared/decimal';
import { useState, useEffect, useRef } from "react";
import { StaffMember, Shift } from "../types";
import { offlineRepository,OutboxProcessor } from "../services/offline";
import { ApiClient } from "../services/api";

interface UseAuthSessionProps {
  activeTenantId: string;
  shifts: Shift[];
  setShifts: (shifts: Shift[]) => void;
  staffList: StaffMember[];
  currentStaff: StaffMember | null;
  setCurrentStaff: React.Dispatch<React.SetStateAction<StaffMember | null>>;
  currentSessionId: string | null;
  setCurrentSessionId: React.Dispatch<React.SetStateAction<string | null>>;
}

export function useAuthSession({
  activeTenantId,
  shifts,
  setShifts,
  staffList,
  currentStaff,
  setCurrentStaff,
  currentSessionId,
  setCurrentSessionId
}: UseAuthSessionProps) {
  const [showIdleWarning, setShowIdleWarning] = useState<boolean>(false);
  const [idleCountdown, setIdleCountdown] = useState<number>(30);
  const activeShift = shifts.find(s => s.staffId === currentStaff?.id && s.status === "Active" && !s.endTime) || null;

  useEffect(() => {
    if (currentStaff) {
      localStorage.setItem("veggiepos_current_staff", JSON.stringify(((s:any)=>{const {pin,passwordHash,password,...safe}=s;return safe;})(currentStaff)));
    } else {
      localStorage.removeItem("veggiepos_current_staff");
    }
  }, [currentStaff]);

  useEffect(() => {
    // Purge any stale session tokens from localStorage to prevent XSS session theft (CWE-312 / CWE-922)
    try {
      localStorage.removeItem("veggiepos_current_session_id");
    } catch (e) {}
    ApiClient.setSessionId(currentSessionId);
  }, [currentSessionId]);

  // Sync currentStaff details if staffList changes (e.g. owner edits PIN or permissions)
  useEffect(() => {
    if (currentStaff) {
      const updated = staffList.find((s) => s.id === currentStaff.id);
      if (updated) {
        if (
          updated.pin !== currentStaff.pin ||
          updated.permissions.length !== currentStaff.permissions.length ||
          !updated.permissions.every((p) => currentStaff.permissions.includes(p))
        ) {
          setCurrentStaff(updated);
        }
      }
    }
  }, [staffList, currentStaff]);

  // Production-level Secure Session Idle Timeout and Keep-Alive Engine
  const lastActivityRef = useRef<number>(Date.now());
  const idleTimeoutMinutesRef = useRef<number>(60);
  const trackedSessionRef = useRef<string | null>(null);
  // A newly authenticated PIN session must never inherit elapsed idle time
  // from a previous staff member, previous session, or an old mobile tab.
  if (trackedSessionRef.current !== currentSessionId) {
    trackedSessionRef.current = currentSessionId;
    lastActivityRef.current = Date.now();
  }

  useEffect(() => {
    if (!currentStaff || !currentSessionId) {
      setShowIdleWarning(false);
      return;
    }

    const isSaaS = (currentStaff?.role as string) === "SaaS Owner";
    const requestTenantId = isSaaS ? "saas-admin" : activeTenantId;

    const resetActivity = () => {
      lastActivityRef.current = Date.now();
      if (showIdleWarning) {
        setShowIdleWarning(false);
        setIdleCountdown(30);
        
        fetch("/api/auth/validate", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          body: JSON.stringify({ sessionId: currentSessionId, tenantId: requestTenantId })
        }).catch(err => console.error(err));
      }
    };

    const events = ["mousedown", "mousemove", "keydown", "click", "scroll", "touchstart"];
    events.forEach(ev => window.addEventListener(ev, resetActivity));

    const headers: Record<string, string> = {
      "Content-Type": "application/json",
      "x-tenant-id": requestTenantId
    };
    if (currentSessionId) {
      headers["x-session-id"] = currentSessionId;
    }

    if (["Owner","SaaS Owner"].includes(currentStaff.role)) fetch("/api/auth/sessions-data?tenantId=" + requestTenantId, { headers, credentials: "include" })
      .then(res => res.json())
      .then(data => {
        if (data.success && data.securitySettings) {
          idleTimeoutMinutesRef.current = data.securitySettings.sessionTimeoutMinutes;
        }
      })
      .catch(err => console.error(err));

    return () => {
      events.forEach(ev => window.removeEventListener(ev, resetActivity));
    };
  }, [currentStaff, currentSessionId, showIdleWarning, activeTenantId]);

  useEffect(() => {
    if (!currentStaff || !currentSessionId) return;

    const isSaaS = (currentStaff?.role as string) === "SaaS Owner";
    const requestTenantId = isSaaS ? "saas-admin" : activeTenantId;

    let validating = false;
    const lifetime = new AbortController();
    const validateInterval = setInterval(async () => {
      if (validating || !navigator.onLine) return;
      validating = true;
      try {
        const res = await fetch("/api/auth/validate", {
          signal: AbortSignal.any([lifetime.signal, AbortSignal.timeout(60000)]),
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          body: JSON.stringify({ sessionId: currentSessionId, tenantId: requestTenantId })
        });
        if (res.status >= 500 || res.status === 429) return;
        const data = await res.json();
        if (!lifetime.signal.aborted && !data.success) {
          setCurrentStaff(null);
          setCurrentSessionId(null);
          alert(data.message || "Your session has expired or has been revoked by an administrator.");
        }
      } catch (err) {
        if (!lifetime.signal.aborted) console.warn("Keep-alive validation warning (transient fetch failure):", err);
      } finally {
        validating = false;
      }
    }, 12000);

    const idleCheckInterval = setInterval(() => {
      const elapsedSeconds = (Date.now() - lastActivityRef.current) / 1000;
      const timeoutSeconds = idleTimeoutMinutesRef.current * 60;
      const warningThresholdSeconds = Math.max(10, timeoutSeconds - 30);

      if (elapsedSeconds >= timeoutSeconds) {
        setCurrentStaff(null);
        setCurrentSessionId(null);
        setShowIdleWarning(false);
        alert("Session expired. You have been automatically logged out due to inactivity.");
      } else if (elapsedSeconds >= warningThresholdSeconds) {
        setShowIdleWarning(true);
        const remaining = Math.ceil(timeoutSeconds - elapsedSeconds);
        setIdleCountdown(remaining);
      } else {
        if (showIdleWarning) {
          setShowIdleWarning(false);
        }
      }
    }, 1000);

    return () => {
      lifetime.abort();
      clearInterval(validateInterval);
      clearInterval(idleCheckInterval);
    };
  }, [currentStaff, currentSessionId, showIdleWarning, activeTenantId]);

  // Listen for global session expiration events (e.g. 401 response from server)
  useEffect(() => {
    const handleExpired = () => {
      setCurrentStaff(null);
      setCurrentSessionId(null);
    };
    window.addEventListener("veggiepos_session_expired", handleExpired);
    return () => {
      window.removeEventListener("veggiepos_session_expired", handleExpired);
    };
  }, []);

  // Handle Employee Login
  const handleLoginSuccess = (staff: StaffMember, sessionId?: string, _loggedInTenant?: any) => {
    lastActivityRef.current = Date.now();
    setShowIdleWarning(false);
    setIdleCountdown(30);
    setCurrentStaff(staff);
    if (sessionId) {
      setCurrentSessionId(sessionId);
    }
  };

  // Handle Employee Logout / Terminal lock
  const handleLogout = () => {
    const isSaaS = (currentStaff?.role as string) === "SaaS Owner";
    const requestTenantId = isSaaS ? "saas-admin" : activeTenantId;
    fetch("/api/auth/logout", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify({ sessionId: currentSessionId, tenantId: requestTenantId })
    }).catch(err => console.error("Logout propagation failed:", err));
    
    ApiClient.setSessionId(null);
    setCurrentStaff(null);
    setCurrentSessionId(null);
  };

  const getShiftDurationString = (startTime: string): string => {
    const diffMs = Date.now() - new Date(startTime).getTime();
    const diffHrs = Math.floor(diffMs / 3600000);
    const diffMins = Math.floor((diffMs % 3600000) / 60000);
    if (diffHrs < 1) return `${diffMins} mins`;
    return `${diffHrs}h ${diffMins}m`;
  };

  // Clock In / Clock Out shift actions
  const shiftActionInFlight = useRef(false);
  const handleShiftAction = async (shiftToClose: Shift | null) => {
    if(!currentStaff || shiftActionInFlight.current) return;
    shiftActionInFlight.current = true;
    try {
      if (shiftToClose) {
        await closeDutyShift(activeTenantId, shiftToClose);
        return;
      }
      const existing = await offlineRepository.getShifts(activeTenantId);
      if(existing.some(s => s.staffId === currentStaff.id && s.status === "Active" && !s.endTime)) {
        setShifts(existing as Shift[]);
        alert("Your current duty shift was refreshed. Use Clock Out to end it.");
        return;
      }
      let openingCash=0;
      if(['Cashier','Owner','Manager'].includes(currentStaff.role)) {
        const entered=window.prompt('Opening cash float in INR (cash already in your drawer):','0');if(entered===null)return;
        openingCash=Number(entered);if(!isCurrency(openingCash)||openingCash<0){alert('Enter a non-negative opening cash amount with up to two decimal places.');return;}
      }
      const shift:Shift={id:crypto.randomUUID(),staffId:currentStaff.id,staffName:currentStaff.name,role:currentStaff.role,startTime:new Date().toISOString(),status:"Active",openingCash};
      await offlineRepository.recordShiftOffline(activeTenantId,shift);
      setShifts(await offlineRepository.getShifts(activeTenantId) as Shift[]);
      await OutboxProcessor.triggerDrain(activeTenantId);
    } catch(error:any) {
      alert(error.message || "Could not save your duty shift.");
    } finally {
      shiftActionInFlight.current = false;
    }
  };

  return {
    currentStaff,
    setCurrentStaff,
    currentSessionId,
    setCurrentSessionId,
    showIdleWarning,
    setShowIdleWarning,
    idleCountdown,
    activeShift,
    handleLoginSuccess,
    handleLogout,
    handleShiftAction
  };
}
