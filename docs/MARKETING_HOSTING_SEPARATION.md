# Marketing website and POS hosting

- Public website: `https://www.aatmyampos.in`, Cloudflare Pages project `aatmyam-website`.
- Root domain: `https://aatmyampos.in`, redirects public pages to www.
- POS/login/signup/terminal: `https://app.aatmyampos.in`, existing Render service.
- Render integration branch and app runtime are not redeployed by a marketing cutover.

## Independent build

`npm run build:marketing` publishes only `dist/marketing/site`. No AppContext, POS modules, Supabase client, local order database, PWA registration or session-bootstrap request enters the public bundle. Ordinary marketing page visits do not contact Render. `_routes.json` invokes a Pages Function only for the enquiry endpoint.

Keep `VITE_MARKETING_APP_ORIGIN` as `https://app.aatmyampos.in` (the default). Old `/login`, `/signup` and `/terminal` links redirect there. Legacy restaurant/QR query parameters and auth fragments are moved to the app origin before rendering public content.

The old www POS service worker is retired without deleting browser storage, caches or local orders. Existing www users may need to sign in again on the app subdomain. Confirm all old-device pending/offline work is synchronized before the domain cutover; browser-local data does not move between origins.

## Demo enquiries

The browser sends its form to the same-origin `/api/leads/walkthrough`. The narrowly scoped Pages Function forwards only form fields to the existing Render endpoint. It does not forward cookies, authorization, tenant/session headers or allow arbitrary upstream URLs. Only Render's confirmed success with a lead ID is shown as a saved request. Requests are not retried automatically. HTML pages/assets are static; only actual enquiry submission adds Render work.

GET/private lead-list access is not exposed by this Function. There are no server credentials, database secrets, direct client database writes, or automatic visitor counters in the marketing deployment.

## Cutover and rollback

Run typecheck, focused enquiry/privacy/link tests, full tests and both app/marketing builds. Verify a Pages branch preview before changing custom domains or DNS. After attaching both marketing domains to Pages, point only the root/www DNS records to `aatmyam-website.pages.dev`. Leave the app CNAME and Render service unchanged. Verify HTTPS, canonical URLs, all public pages, login redirects, consent/refusal and one clearly labelled end-to-end test enquiry. Record that test's ID and leave real enquiries untouched.

Before DNS changes, retain the original root A (`216.24.57.1`) and www CNAME (`aatmyam-marketing-preview.onrender.com`), including proxy/TTL settings, in the task's external rollback evidence. A rollback restores those two records and the former Pages production deployment; do not delete app data or change Render environment variables.
