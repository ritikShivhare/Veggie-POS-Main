// Defined only by the independent marketing build. The existing POS build stays same-origin.
export const MARKETING_ONLY = import.meta.env.VITE_MARKETING_ONLY === "true";
export const MARKETING_APP_ORIGIN = import.meta.env.VITE_MARKETING_APP_ORIGIN || "https://app.aatmyampos.in";
export const marketingAppUrl = (path: string) => MARKETING_ONLY ? MARKETING_APP_ORIGIN + path : path;
export const isAppLink = (href?: string) => Boolean(href && /^\/(login|signup|terminal)(?:[/?#]|$)/.test(href));
export const normalizeMarketingPath = (path: string) => MARKETING_ONLY ? path.replace(/\/+$/, "") || "/" : path;

// Preserve older store/QR links when the public root becomes a standalone site.
export function legacyRestaurantTarget(address: string): string | null {
  const url = new URL(address);
  const privateKeys = ["tenant", "outlet", "tenantId", "business", "subdomain", "token", "sessionId", "code", "saas"];
  const authFragment = /(?:^#|[&#])(?:access_token|refresh_token|token_hash|error_description)=/.test(url.hash);
  if (!privateKeys.some(key => url.searchParams.has(key)) && !authFragment) return null;
  return MARKETING_APP_ORIGIN + url.pathname + url.search + url.hash;
}
