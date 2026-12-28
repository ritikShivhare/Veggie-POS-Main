import { expect, it } from "vitest";
import { JSDOM } from "jsdom";
import { LANDINGS } from "../shared/marketing-landings";
import { PLAN_LIMITS } from "../shared/planCatalog";
import { SITE_ORIGIN, buildLlms, buildSitemap, renderSeoHead } from "../shared/marketing-seo";
import { renderMarketingPage } from "../src/entry-marketing";

it.each(LANDINGS)("publishes $path with matching content and plan", page => {
  const url = SITE_ORIGIN + page.path + "/";
  const doc = new JSDOM("<head>" + renderSeoHead(url) + "</head><body>" + renderMarketingPage(page.path)).window.document;
  expect(doc.querySelectorAll("h1")).toHaveLength(1);
  expect(doc.querySelector("h1")?.textContent).toBe(page.heading);
  expect(doc.querySelector('link[rel="canonical"]')?.getAttribute("href")).toBe(url);
  expect(buildSitemap()).toContain("<loc>" + url + "</loc>");
  expect(buildLlms()).toContain("(" + url + ")");
  expect(renderMarketingPage("/")).toContain('href="' + page.path + '/"');
  const graph = JSON.parse(doc.querySelector('script[type="application/ld+json"]')!.textContent!)["@graph"];
  const software = graph.find((node: any) => node["@type"] === "SoftwareApplication");
  expect(software.offers.price).toBe(PLAN_LIMITS[page.plan].price);
  expect(software.offers.priceCurrency).toBe("INR");
  expect(graph.find((node: any) => node["@type"] === "BreadcrumbList").itemListElement[1].item).toBe(url);
});

it.each([
  ["/free-restaurant-billing-software", "figure dl"],
  ["/restaurant-pos-under-500", "table caption"],
  ["/gst-restaurant-billing", 'input[type="number"]'],
  ["/kot-software", "section ol time"],
])("pre-renders the specific example for %s", (path, selector) => {
  const doc = new JSDOM(renderMarketingPage(path)).window.document;
  expect(doc.querySelector("article " + selector)).not.toBeNull();
});

it("renders English public pages with sans-serif contact labels", () => {
  const doc = new JSDOM(renderMarketingPage("/contact")).window.document;
  const labels = [...doc.querySelectorAll("form label")];
  expect(labels.length).toBeGreaterThan(5);
  for (const label of labels) expect(label.classList.contains("font-sans")).toBe(true);
  expect(doc.body.textContent).toContain("Restaurant / Outlet Address *");
  expect(doc.body.textContent).not.toMatch(/[\u0900-\u097f]/);
});
