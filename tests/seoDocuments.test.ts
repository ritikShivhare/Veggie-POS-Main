import { describe, it, expect } from "vitest";
import { JSDOM } from "jsdom";
import {
  PUBLIC_PAGES,
  SITE_ORIGIN,
  getPageSeo,
  renderSeoHead,
  replaceSeoHead,
  buildSitemap,
  buildRobots,
  buildLlms,
  publicPagePath,
} from "../shared/marketing-seo";
import { BLOG_POSTS, FOOD_COST_PATH } from "../shared/marketing-growth";
describe("Public search documents", () => {
  it("gives public pages unique metadata and canonical URLs on the chosen hostname", () => {
    expect(SITE_ORIGIN).toBe("https://www.aatmyampos.in");
    expect(new Set(PUBLIC_PAGES.map((p) => p.title)).size).toBe(
      PUBLIC_PAGES.length,
    );
    expect(new Set(PUBLIC_PAGES.map((p) => p.description)).size).toBe(
      PUBLIC_PAGES.length,
    );
    for (const page of PUBLIC_PAGES) {
      const seo = getPageSeo(page.path);
      expect(seo.indexable).toBe(true);
      expect(seo.canonical).toBe(SITE_ORIGIN + publicPagePath(page.path));
      const head = new JSDOM(renderSeoHead(page.path)).window.document;
      expect(head.querySelector('meta[property="og:title"]')?.getAttribute("content")).toBe(page.title);
      expect(head.querySelector('meta[property="og:description"]')?.getAttribute("content")).toBe(page.description);
      expect(head.querySelector('meta[property="og:url"]')?.getAttribute("content")).toBe(seo.canonical);
    }
    expect(getPageSeo("/pricing/?utm_source=qa").canonical).toBe(
      SITE_ORIGIN + "/pricing/",
    );
    expect(
      getPageSeo("https://aatmyam-marketing-preview.onrender.com/product?utm_source=whatsapp&utm_medium=message").canonical,
    ).toBe("https://www.aatmyampos.in/product/");
  });
  it.each([
    "/login",
    "/signup",
    "/terminal",
    "/?subdomain=admin",
    "/?tenant=private",
    "/?token=private",
    "/?code=private",
    "/unknown",
    "/login?utm_source=qa",
  ])("does not index account or unknown URLs: %s", (url) => {
    const seo = getPageSeo(url);
    expect(seo.indexable).toBe(false);
    expect(seo.robots).toContain("noindex");
    expect(seo.canonical).not.toContain("?");
  });
  it("uses valid, truthful structured data without fabricated ratings", () => {
    const doc = new JSDOM("<head>" + renderSeoHead("/product") + "</head>")
      .window.document;
    const data = JSON.parse(
      doc.querySelector('script[type="application/ld+json"]')!.textContent!,
    );
    expect(data["@context"]).toBe("https://schema.org");
    expect(
      data["@graph"].some(
        (x: any) =>
          x["@type"] === "SoftwareApplication" && x.name === "Aatmyam Pos",
      ),
    ).toBe(true);
    expect(JSON.stringify(data)).not.toMatch(/aggregateRating|reviewRating/);
    expect(
      doc.querySelector('link[rel="canonical"]')?.getAttribute("href"),
    ).toBe(SITE_ORIGIN + "/product/");
    expect(
      doc.querySelector('meta[property="og:image"]')?.getAttribute("content"),
    ).toBe(SITE_ORIGIN + "/aatmyam-logo.webp");
  });
  it("describes the calculator as a free INR web application and the post as an article", () => {
    const readSchema = (path: string) => {
      const doc = new JSDOM(renderSeoHead(path)).window.document;
      return JSON.parse(doc.querySelector('script[type="application/ld+json"]')!.textContent!)["@graph"];
    };
    expect(readSchema(FOOD_COST_PATH)).toContainEqual(expect.objectContaining({
      "@type": "WebApplication", url: SITE_ORIGIN + publicPagePath(FOOD_COST_PATH),
      offers: { "@type": "Offer", price: 0, priceCurrency: "INR" },
    }));
    const post = BLOG_POSTS[0];
    expect(readSchema(post.path)).toContainEqual(expect.objectContaining({ "@type": "BlogPosting", headline: post.title }));
  });
  it("replaces metadata without duplicate titles and never reflects secrets into the head", () => {
    const template =
      '<html><head><!-- seo:start --><title>old</title><!-- seo:end --></head><body><div id="root"></div></body></html>';
    const html = replaceSeoHead(template, "/login?token=SECRET&tenant=PRIVATE");
    const doc = new JSDOM(html).window.document;
    expect(doc.querySelectorAll("title")).toHaveLength(1);
    expect(html).not.toContain("SECRET");
    expect(html).not.toContain("PRIVATE");
    expect(html).toContain("noindex");
    expect(html).toContain('id="root"');
  });
  it("publishes a valid public-only sitemap, robots policy and AI-readable summary", () => {
    const sitemap = new JSDOM(buildSitemap(), {
      contentType: "application/xml",
    }).window.document;
    const urls = [...sitemap.querySelectorAll("loc")].map((x) => x.textContent);
    expect(urls).toEqual(PUBLIC_PAGES.map((p) => SITE_ORIGIN + publicPagePath(p.path)));
    expect(urls.some((u) => /login|terminal|signup|api|\?/.test(u!))).toBe(
      false,
    );
    expect(buildRobots()).toContain("Sitemap: " + SITE_ORIGIN + "/sitemap.xml");
    expect(buildRobots()).not.toContain("Disallow: /login");
    expect(buildLlms()).toContain("[Product](" + SITE_ORIGIN + "/product/)");
    expect(buildLlms()).not.toMatch(/#1|guaranteed ranking|five.star/i);
  });
});
