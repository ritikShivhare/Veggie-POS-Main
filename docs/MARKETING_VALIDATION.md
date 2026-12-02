# Marketing validation branch

No production deployment, DNS edits or real customer requests. This branch extends the migration branch with a browser smoke test for every sitemap page at 1440px and 390px, canonical metadata, no POS service worker, app login links and a mocked contact form. External requests are blocked; no real enquiry is created. Existing Vitest suite is also run, including cookie consent and lead failure tests. The CI workflow must pass before deployment. Real Cloudflare DNS, SSL, CORS, payment, login and POS offline checks require a deployed preview and an approved test tenant. This is not a certification of live functionality.

Run locally with Node 24: npm ci; npm run lint; npm test; npm run build:app; npm run build:marketing; npm install --no-save --package-lock=false playwright; npx playwright install chromium; node scripts/test-marketing-preview.mjs.
