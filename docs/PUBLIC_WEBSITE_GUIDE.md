# Public website guide

This guide answers reviewed public website questions in English, Hindi and Hinglish. It is a website FAQ guide, not an account operator or an open-ended AI service.

- `shared/publicWebsiteHelp.ts` owns answer text, topic recognition, language detection and source links. Plan numbers come from `shared/planCatalog.ts`.
- Reviewed sources: Home, Product, Solutions/Cafes, Pricing, ROI, About, Resources and its six guides, Contact, Terms, Privacy and Refund Policy.
- Policy facts preserved: one outlet; 30-day plans; Owner extra to staff limits; Pro 500 orders; Elite unlimited subject to fair use; eligible one-time 14-day trial with 250 orders and 5 successful AI reports/day; initial-activation 3-calendar-day refund request window and approved-refund processing within 5–7 business days.
- The UI runs on-device, makes no chat request, sends no analytics event and saves no conversation or language choice in local/session storage. Only normal page navigation and the separate demo request form can make their existing requests.
- An explicit language request is remembered in component state. The selector can override it or return to automatic language detection. Hindi composition Enter does not submit unfinished input.
- Questions outside the reviewed information get an honest unknown answer and links. No fake admin tickets, demo bookings, automatic integrations, guaranteed printing or guaranteed savings.
- The legacy `/api/copilot-chat` response shape remains available for older clients, using the same answer source. `isSimulated: true` now consistently means reviewed FAQ, not a failed external AI request. This endpoint never reads restaurant records. Private AI reports and their setup/allowances are unchanged.
- The public guide is mounted on marketing and public policy pages. Login, signup, POS and signed-in screens do not mount it. The standalone build keeps its existing private-module exclusion check.
- The compatibility `AICopilot` component ignores its former restaurant props and renders this public guide.

When changing a product fact or policy, update the reviewed answer in all three languages and its source page together. Never change plan limits only in chatbot copy. Run the 18 audit cases plus language persistence, unknown answers, source URLs, legacy endpoint and UI tests. Build both app and standalone marketing outputs. Browser-check offline operation, focus/Escape, Hindi IME Enter, mobile layout, legal-page access, app login links and absence of chat requests.

The domain migration is a separate pending task; this change does not update DNS, Render environment variables, restaurant records or billing calculations.
