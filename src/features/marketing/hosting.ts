// Shared public-guide links. The Render POS build stays same-origin.
export const MARKETING_ONLY = import.meta.env.VITE_MARKETING_ONLY === "true";
export const MARKETING_APP_ORIGIN = import.meta.env.VITE_MARKETING_APP_ORIGIN || "https://app.aatmyampos.in";
export const marketingAppUrl = (path: string) => MARKETING_ONLY ? MARKETING_APP_ORIGIN + path : path;
export const isAppLink = (href?: string) => Boolean(href && /^\/(login|signup|terminal)(?:[/?#]|$)/.test(href));
