import { build } from "vite";
import react from "@vitejs/plugin-react";
import { readFile, copyFile, cp } from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { generatePublicDocuments } from "./seo-documents";

const pages = process.argv.includes("--pages");
const directory = path.resolve(pages ? "dist/pages" : "dist/client");
const template = await readFile(path.join(directory, "index.html"), "utf8");
await build({
  configFile: false,
  publicDir: false,
  plugins: [react()],
  build: {
    ssr: "src/entry-marketing.tsx",
    outDir: pages ? "dist/pages-ssr" : "dist/ssr",
    emptyOutDir: true,
  },
});
const { renderMarketingPage } = await import(
  pathToFileURL(path.resolve(pages ? "dist/pages-ssr/entry-marketing.js" : "dist/ssr/entry-marketing.js")).href
);
await generatePublicDocuments(directory, template, renderMarketingPage, !pages);
if (pages) await cp("cloudflare/pages", directory, { recursive: true });
await copyFile(
  "src/assets/aatmyam-logo.webp",
  path.join(directory, "aatmyam-logo.webp"),
);
console.log(
  "Prerendered public marketing/legal pages and search discovery documents.",
);
