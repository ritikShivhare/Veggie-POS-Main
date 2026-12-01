import { build } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { copyFile, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { generatePublicDocuments } from "./seo-documents";
import { PUBLIC_PAGES, APP_PATHS } from "../shared/marketing-seo";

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
// Cloudflare Pages: only public documents and assets are published.
await writeFile(path.join(directory, "_redirects"),
  APP_PATHS.map(route => route + " " + appOrigin + route + " 302").join("\n") + "\n");
await writeFile(path.join(directory, "_headers"),
  "/*\n  X-Content-Type-Options: nosniff\n  Referrer-Policy: strict-origin-when-cross-origin\n  X-Frame-Options: DENY\n/assets/*\n  Cache-Control: public, max-age=31536000, immutable\n");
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
