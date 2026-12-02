// Browser smoke test of the built static marketing site. No production network or data writes.
import assert from "node:assert/strict";
import { readFile, stat } from "node:fs/promises";
import { createServer } from "node:http";
import path from "node:path";
import { chromium } from "playwright";

const root = path.resolve("dist/marketing/site");
const appOrigin = new URL(process.env.VITE_MARKETING_APP_ORIGIN || "https://app.aatmyampos.in").origin;
const sitemap = await readFile(path.join(root, "sitemap.xml"), "utf8");
const pages = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map(match => new URL(match[1]).pathname);
assert(pages.length >= 12, "Incomplete sitemap");
const redirects = await readFile(path.join(root, "_redirects"), "utf8");
for (const route of ["/login", "/signup", "/terminal"]) assert(redirects.includes(route + " " + appOrigin + route + " 302"), "Missing app redirect " + route);
for (const route of pages) {
  const html = await readFile(path.join(root, route.slice(1), "index.html"), "utf8");
  assert(html.includes('rel="canonical"'), "Missing canonical: " + route);
  assert(html.includes('<div id="root">'), "Missing prerendered root: " + route);
  assert(!/manifest\.webmanifest|\/sw\.js|\/src\/main\.tsx/.test(html), "Private shell or PWA in marketing: " + route);
}
const types = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".webp": "image/webp", ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".woff2": "font/woff2", ".xml": "application/xml", ".txt": "text/plain" };
const server = createServer(async (req, res) => {
  try {
    const pathname = decodeURIComponent(new URL(req.url, "http://localhost").pathname);
    const dest = path.resolve(root, "." + pathname);
    if (dest !== root && !dest.startsWith(root + path.sep)) { res.writeHead(403).end(); return; }
    let file = dest;
    if ((await stat(file)).isDirectory()) file = path.join(file, "index.html");
    const body = await readFile(file);
    res.writeHead(200, { "Content-Type": types[path.extname(file)] || "application/octet-stream" });
    res.end(body);
  } catch { res.writeHead(404, { "Content-Type": "text/html" }); res.end(await readFile(path.join(root, "404.html"))); }
});
await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
const local = "http://127.0.0.1:" + server.address().port;
let browser;
try {
  browser = await chromium.launch({ headless: true });
  for (const viewport of [{width: 1440,height: 900}, {width: 390,height: 844}]) {
    const context = await browser.newContext({ viewport });
    // All external requests are blocked. An explicit mock is used only for a lead submission.
    let leadRequests = 0;
    await context.route("**/*", async route => {
      const url = new URL(route.request().url());
      if (url.origin === local) return route.continue();
      if (url.origin === appOrigin && url.pathname === "/api/leads/walkthrough") {
        const headers = { "access-control-allow-origin": local, "access-control-allow-methods": "POST, OPTIONS", "access-control-allow-headers": "content-type" };
        if (route.request().method() === "OPTIONS") return route.fulfill({status: 204, headers});
        if (route.request().method() === "POST") { leadRequests++; return route.fulfill({status: 200, headers, json: {success:true,lead:{id:"synthetic-browser-test"}}}); }
      }
      return route.abort();
    });
    const page = await context.newPage();
    const errors = [];
    page.on("pageerror", error => errors.push(error.message));
    for (const route of pages) {
      const response = await page.goto(local + route, {waitUntil:"domcontentloaded"});
      assert.equal(response.status(), 200, "HTTP status: " + route);
      await page.locator("#root").waitFor({state:"visible"});
      await page.waitForFunction(() => document.querySelector("#root")?.innerText.trim().length > 100);
      assert.equal(await page.locator('link[rel="canonical"]').getAttribute("href"), "https://www.aatmyampos.in" + route, "Canonical: " + route);
      assert.equal(await page.evaluate(() => Boolean(navigator.serviceWorker?.controller)), false, "Unexpected POS service worker");
      assert.equal(leadRequests, 0, "Unexpected lead request");
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 2), "Horizontal overflow: " + route + " at " + viewport.width);
    }
    await page.goto(local, {waitUntil:"domcontentloaded"});
    assert(await page.locator('a[href="' + appOrigin + '/login"]').count() > 0, "Login links do not target app origin");
    await page.goto(local + "/contact", {waitUntil:"domcontentloaded"});
    await page.locator('input[placeholder="e.g. Ritik Sharma"]').fill("Synthetic Test Owner");
    await page.locator('input[type="email"]').fill("owner@example.invalid");
    await page.locator('input[type="tel"]').fill("9000000000");
    await page.locator('input[placeholder="e.g. Spice Route Kitchens"]').fill("Synthetic Test Cafe");
    await page.locator("textarea").first().fill("Synthetic address");
    await page.locator('button[type="submit"]').click();
    await page.getByText("Walkthrough Request Received", {exact:false}).first().waitFor({timeout:10000});
    assert.equal(leadRequests, 1, "Expected one mocked enquiry");
    assert.deepEqual(errors, [], "Uncaught browser errors");
    console.log("PASS: " + pages.length + " routes, layout, login links and mocked lead flow at " + viewport.width + "px");
    await context.close();
  }
} finally {
  await browser?.close();
  await new Promise(resolve => server.close(resolve));
}
