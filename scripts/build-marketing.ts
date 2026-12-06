import { build } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { copyFile, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { generatePublicDocuments } from "./seo-documents";
import { PUBLIC_PAGES, APP_PATHS } from "../shared/marketing-seo";
import { ANALYTICS_CONNECT_SOURCES, GOOGLE_TAG_ORIGIN } from "../shared/websiteAnalyticsConfig";

const raw = process.env.VITE_MARKETING_APP_ORIGIN || "https://app.aatmyampos.in";
const app = new URL(raw);
if (app.protocol !== "https:" || app.username || app.password || app.pathname !== "/" || app.search || app.hash) {
  throw new Error("VITE_MARKETING_APP_ORIGIN must be an HTTPS origin without a path");
}
const appOrigin = app.origin;
const define = {
  "import.meta.env.VITE_MARKETING_ONLY": JSON.stringify("true"),
  "import.meta.env.VITE_MARKETING_APP_ORIGIN": JSON.stringify(appOrigin),
};
const directory = path.resolve("dist/marketing/site");
const ssr = path.resolve("dist/marketing/ssr");

await build({
  configFile: false,
  publicDir: false,
  define,
  plugins: [react(), tailwindcss(), {
    name: "marketing-private-module-boundary",
    generateBundle(_options, bundle) {
      for (const output of Object.values(bundle)) {
        if (output.type !== "chunk") continue;
        for (const id of Object.keys(output.modules)) {
          const normalized = id.replace(/\\/g, "/");
          if (/\/src\/(?:App\.tsx|main\.tsx|features\/(?:pos|kitchen|inventory|staff|saas|copilot|crm|delivery)\/|features\/shared\/(?:context|services)\/)/.test(normalized)
              || /\/node_modules\/(?:@supabase|dexie|ioredis)\//.test(normalized)) {
            throw new Error("Private application module entered marketing bundle: " + id);
          }
        }
      }
    }
  }],
  build: {
    outDir: directory,
    emptyOutDir: true,
    sourcemap: false,
    rollupOptions: { input: path.resolve("marketing.html") },
  },
});
const templateFile = path.join(directory, "marketing.html");
const template = await readFile(templateFile, "utf8");
await build({
  configFile: false,
  publicDir: false,
  define,
  plugins: [react()],
  build: { ssr: "src/entry-marketing.tsx", outDir: ssr, emptyOutDir: true },
});
const { renderMarketingPage } = await import(pathToFileURL(path.join(ssr, "entry-marketing.js")).href);
await generatePublicDocuments(directory, template, renderMarketingPage);
await rm(templateFile);
await copyFile("public/icon.svg", path.join(directory, "icon.svg"));
await copyFile("src/assets/aatmyam-logo.webp", path.join(directory, "aatmyam-logo.webp"));
await copyFile("public/restaurant-recipe-cost-template.csv", path.join(directory, "restaurant-recipe-cost-template.csv"));
// Cloudflare Pages: only public documents and assets are published.
await writeFile(path.join(directory, "_redirects"),
  ["https://aatmyampos.in/* https://www.aatmyampos.in/:splat 301", ...APP_PATHS.flatMap(route => [route + " " + appOrigin + route + " 302", route + "/ " + appOrigin + route + " 302"])].join("\n") + "\n");
await writeFile(path.join(directory, "_routes.json"), JSON.stringify({ version: 1, include: ["/api/leads/walkthrough", "/api/leads/walkthrough/"], exclude: [] }));
// An installed worker on the former marketing/POS origin can retire itself.
// Keep all local data and caches; never force open clients to navigate/reload.
await writeFile(path.join(directory, "sw.js"), "self.addEventListener('install',()=>self.skipWaiting());self.addEventListener('activate',event=>event.waitUntil(self.registration.unregister()));\n");
const csp = ["default-src 'self'", "script-src 'self' " + GOOGLE_TAG_ORIGIN, "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com", "img-src 'self' data: https:", "font-src 'self' data: https://fonts.gstatic.com", "connect-src 'self' " + ANALYTICS_CONNECT_SOURCES.join(" "), "object-src 'none'", "base-uri 'self'", "frame-ancestors 'none'"].join("; ");
await writeFile(path.join(directory, "_headers"),
  "/*\n  X-Content-Type-Options: nosniff\n  Referrer-Policy: strict-origin-when-cross-origin\n  X-Frame-Options: DENY\n  Content-Security-Policy: " + csp + "\n/sw.js\n  Cache-Control: no-store\n/assets/*\n  Cache-Control: public, max-age=31536000, immutable\n");
await writeFile(path.join(directory, "404.html"),
  '<!doctype html><html lang="en"><meta charset="utf-8"><meta name="robots" content="noindex"><title>Page not found</title><h1>Page not found</h1><a href="/">Return to Aatmyam POS</a></html>');
for (const page of PUBLIC_PAGES) {
  const html = await readFile(path.join(directory, page.path.slice(1), "index.html"), "utf8");
  if (!html.includes('rel="canonical"') || !html.includes('<div id="root">') || html.includes("/src/main.tsx")) {
    throw new Error("Incomplete marketing document: " + page.path);
  }
  if (/manifest\.webmanifest|\/sw\.js/.test(html)) throw new Error("POS PWA leaked into marketing page: " + page.path);
}
console.log("Marketing-only website generated at " + directory);
