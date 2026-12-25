import { useState, useCallback, useEffect, useRef } from 'react';
import { ApiClient } from '../services/api';

export function useLiveSubscription(tenantId?: string) {
  const [snapshot, setSnapshot] = useState<{
    tenantId: string;
    data?: any;
    loadError?: string;
    updatedAt?: number;
  }>();
  const current = useRef<AbortController | null>(null);
  const refresh = useCallback(async () => {
    if (!tenantId) return;
    current.current?.abort();
    const controller = (current.current = new AbortController());
    try {
      const res = await fetch(
        '/api/billing/subscription?tenantId=' + encodeURIComponent(tenantId),
        {
          credentials: 'include',
          cache: 'no-store',
          headers: { 'x-session-id': ApiClient.getSessionId() || '' },
          signal: controller.signal,
        },
      );
      const data = await res.json();
      if (!res.ok || !data.success)
        throw new Error(
          data.message || data.error || 'Subscription unavailable',
        );
      if (!controller.signal.aborted)
        setSnapshot({
          tenantId,
          data,
          updatedAt: data.serverTime ?? Date.now(),
        });
    } catch (error) {
      if (!controller.signal.aborted)
        setSnapshot((old) => ({
          ...(old?.tenantId === tenantId ? old : {}),
          tenantId,
          loadError:
            error instanceof Error ? error.message : 'Subscription unavailable',
        }));
    } finally {
      if (current.current === controller) current.current = null;
    }
  }, [tenantId]);
  useEffect(() => {
    setSnapshot(undefined);
    if (!tenantId) return;
    void refresh();
    const changed = (event: Event) => {
      if ((event as CustomEvent).detail?.tenantId === tenantId) void refresh();
    };
    const resume = () => {
      if (!document.hidden) void refresh();
    };
    const timer = setInterval(() => {
      resume();
    }, 30000);
    window.addEventListener('veggiepos_subscription_changed', changed);
    window.addEventListener('online', resume);
    window.addEventListener('focus', resume);
    document.addEventListener('visibilitychange', resume);
    return () => {
      current.current?.abort();
      clearInterval(timer);
      window.removeEventListener('veggiepos_subscription_changed', changed);
      window.removeEventListener('online', resume);
      window.removeEventListener('focus', resume);
      document.removeEventListener('visibilitychange', resume);
    };
  }, [refresh, tenantId]);
  return {
    ...(snapshot?.tenantId === tenantId ? snapshot : undefined),
    refresh,
  };
}
