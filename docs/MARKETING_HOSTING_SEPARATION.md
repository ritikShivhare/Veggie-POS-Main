# Independent marketing hosting (migration branch)

This branch is based on the last deployed Singapore commit 4f4b7fd09a8ffd45f3db2e2aa3c9af095a354132. It adds a separate public website build without replacing the existing full-stack POS build. No production deployment or domain change is performed by this branch.

## Marketing — Cloudflare Pages
- Build: `npm ci --include=dev && npm run build:marketing`
- Output: `dist/marketing/site` ONLY (never publish its parent, the SSR bundle, or the backend)
- Node: 24
- Public build variable: `VITE_MARKETING_APP_ORIGIN=https://app.aatmyampos.in` (default)
- Custom domain after approval: www.aatmyampos.in, apex redirect to www.
- Public pages, legal pages, canonical URLs, sitemap, robots, llms.txt, GA4 consent and branding retained.
- Public pages do not load POS AppContext, the application service worker or POS private modules.
- Login links point at the application origin. Direct login/signup/terminal paths redirect to the application. Guest AI Copilot is not mounted on the standalone marketing site; assess separate public chatbot requirements later.
- Contact form posts only to the existing /api/leads/walkthrough endpoint on the app origin. It must receive a real server-confirmed lead ID. If the app is asleep/unavailable, submission may fail; it must not show false success. Configure production ALLOWED_ORIGINS for the exact marketing origin(s), including an approved preview origin only for testing. Do not broaden CORS to *.
- Analytics remains opt-in and restricted to approved existing website hostnames, not arbitrary preview domains.

## Application — Render Singapore
- Existing `npm run build` (or `npm run build:app`) and `npm start` remain unchanged. Existing app includes its legacy marketing fallback during the migration to avoid disrupting sessions/PWA.
- Preserve Supabase and all current app secrets on Render; never copy server credentials to static hosting.
- Before cutover: resolve Billing suspension, inspect custom domains, verify App URL, auth redirects, allowed origins, Cashfree callbacks, webhooks, backups and offline pending queues. Do not clear old browser storage. Existing users must sync and sign in on new origin.
- Only after working preview and approval, configure app.aatmyampos.in, set app URL, test login/signup, KDS, cashier, billing, offline sync, webhooks and contact submission. Prevent duplicate indexable marketing pages on app host before public cutover (host-specific noindex/redirect policy to be validated); preserve old paths for rollback.
- Do not retire old Ohio deployment without verifying dependencies. Scheduled five-minute ping remains removed on main.

## Release gates
Run npm ci, npm run lint, npm test, npm run build, npm run build:marketing. Preview the static output, verify every route including trailing-slash URLs and new-tab login, test cookie consent and no analytics before consent, verify no POS session/service worker/API traffic from public page visits, verify actual lead capture with CORS and server outage failure. Verify no private JS chunks or credentials in output. Require approval before production merge, deployment or DNS changes.
