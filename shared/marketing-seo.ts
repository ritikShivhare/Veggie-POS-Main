import { MARKETING_GUIDES } from "./marketing-guides";
import { BLOG_PATH, BLOG_POSTS, FOOD_COST_PATH, FOOD_COST_TITLE, PETPOOJA_COMPARISON_PATH } from "./marketing-growth";

/** Public search metadata. Never derive canonical hosts from request headers or credentials. */
export const SITE_ORIGIN = "https://www.aatmyampos.in";
export const PUBLIC_PAGES = [
  {
    path: "/",
    label: "Home",
    title: "Restaurant POS & Billing Software in India | Aatmyam Pos",
    description:
      "Run billing, kitchen tickets and recipe-linked stock for your independent restaurant or café. See plans for one outlet and book a 15-minute live demo.",
  },
  {
    path: "/product",
    label: "Product",
    title: "Restaurant POS Features: Billing, KOT & Inventory | Aatmyam",
    description:
      "See how a counter order becomes a kitchen ticket and a bill. Explore the Aatmyam Pos kitchen display, recipe-linked stock and separate staff access.",
  },
  {
    path: "/solutions",
    label: "Solutions",
    title: "POS Software for Restaurants, Cafes & Counters | Aatmyam",
    description:
      "See how Aatmyam Pos supports restaurant, cafe and counter workflows with connected ordering, kitchen tickets, billing and inventory tools.",
  },
  {
    path: "/solutions/cafes",
    label: "Cafés",
    title: "Cafe POS Software for Independent Cafes in India | Aatmyam",
    description:
      "See counter billing, kitchen status and recipe-linked stock for a single café. Check the order allowance and bring your own menu to a live demo.",
  },
  {
    path: "/roi",
    label: "ROI Calculator",
    title: "Restaurant POS ROI Calculator | Aatmyam Pos",
    description:
      "Estimate restaurant workflow savings with the Aatmyam Pos ROI calculator. Adjust your operating assumptions to explore potential value.",
  },
  {
    path: "/pricing",
    label: "Pricing",
    title: "Restaurant POS Pricing & Subscription Plans | Aatmyam Pos",
    description:
      "Compare Aatmyam Pos prices in rupees per outlet for 30 days. Check order and staff limits, recipe inventory features and what each plan includes.",
  },
  {
    path: "/about",
    label: "About",
    title: "About Aatmyam Pos | Software for Independent Restaurants",
    description:
      "Learn about Aatmyam Pos, an early-access restaurant software platform focused on ordering, billing, kitchen workflows and inventory management.",
  },
  {
    path: "/resources",
    label: "Resources",
    title: "Restaurant POS Guides & Operations Resources | Aatmyam",
    description:
      "Explore Aatmyam Pos resources on restaurant billing, recipe costing, inventory, kitchen operations and choosing compatible hardware.",
  },
  {
    path: "/contact",
    label: "Contact",
    title: "Book a Restaurant POS Demo | Contact Aatmyam Pos",
    description:
      "Contact Aatmyam Pos and request a walkthrough of restaurant billing, kitchen tickets, inventory and staff workflows for your business.",
  },
  {
    path: "/terms",
    label: "Terms of Service",
    title: "Terms of Service | Aatmyam Pos",
    description:
      "Read the Aatmyam Pos terms of service covering use of the restaurant software platform and associated services.",
  },
  {
    path: "/privacy",
    label: "Privacy Policy",
    title: "Privacy Policy | Aatmyam Pos",
    description:
      "Read the Aatmyam Pos privacy policy for information about data handling, restaurant accounts and use of the platform.",
  },
  {
    path: "/refund-policy",
    label: "Refund Policy",
    title: "Refund & Cancellation Policy | Aatmyam Pos",
    description:
      "Review the Aatmyam Pos refund and cancellation policy for subscriptions and associated services.",
  },
  {
    path: FOOD_COST_PATH,
    label: "Food Cost Calculator",
    title: "Free Food Cost & Profit Margin Calculator (₹) | Aatmyam Pos",
    description: "Calculate restaurant food cost percentage, profit per dish and estimated 30-day profit in rupees. Find a selling price for a 28% food cost.",
  },
  {
    path: PETPOOJA_COMPARISON_PATH,
    label: "Aatmyam Pos vs Petpooja",
    title: "Aatmyam Pos vs Petpooja for Single-Outlet Cafés in India",
    description: "Compare pricing, kitchen tickets, displays and offline workflows for Aatmyam Pos and Petpooja. Use a practical demo checklist for one outlet.",
  },
  {
    path: BLOG_PATH,
    label: "Blog",
    title: "Restaurant POS Pricing & Buying Guides | Aatmyam Pos Blog",
    description: "Read practical buying guides for independent restaurants and cafés in India. Budget for billing software, devices, setup and support.",
  },
  ...BLOG_POSTS.map(post => ({
    path: post.path,
    label: post.title,
    title: post.searchTitle,
    description: post.description,
  })),
  ...MARKETING_GUIDES.map(guide => ({
    path: guide.path,
    label: guide.title,
    title: `${guide.title} | Aatmyam Pos`,
    description: guide.summary,
  })),
] as const;
export function publicPagePath(path: string) {
  return path.endsWith("/") ? path : path + "/";
}

export const APP_PATHS = ["/login", "/signup", "/terminal"] as const;
const privateQueries = [
  "subdomain",
  "tenant",
  "outlet",
  "tenantId",
  "business",
  "token",
  "sessionId",
  "code",
];
export function getPageSeo(input: string) {
  let path = "/404",
    privateQuery = false;
  try {
    const url = new URL(
      input.startsWith("/") ? SITE_ORIGIN + input : input,
      SITE_ORIGIN,
    );
    path =
      decodeURIComponent(url.pathname)
        .replace(/\/{2,}/g, "/")
        .replace(/\/+$/, "") || "/";
    privateQuery = privateQueries.some((key) => url.searchParams.has(key));
  } catch {
    /* Malformed URLs must not become an indexable home page. */
  }
  if (path.endsWith("/index.html")) path = path.slice(0, -11) || "/";
  const page = PUBLIC_PAGES.find((page) => page.path === path);
  const appPage =
    (APP_PATHS as readonly string[]).includes(path) ||
    Boolean(page && privateQuery);
  const indexable = Boolean(page && !appPage);
  const canonicalPath = page
    ? publicPagePath(path)
    : appPage ? path : "/404";
  return {
    path,
    canonicalPath,
    indexable,
    appPage,
    title: indexable
      ? page!.title
      : appPage
        ? "Secure Restaurant Sign In | Aatmyam Pos"
        : "Page Not Found | Aatmyam Pos",
    description: indexable
      ? page!.description
      : "Secure account access for Aatmyam Pos restaurant owners and staff.",
    canonical: SITE_ORIGIN + canonicalPath,
    robots: indexable
      ? "index, follow, max-image-preview:large"
      : "noindex, follow",
  };
}

export function canonicalMarketingHref(href: string | undefined) {
  if (!href?.startsWith("/") || href.startsWith("//")) return href;
  const [path] = href.split(/[?#]/, 1);
  const page = getPageSeo(path);
  return page.indexable ? page.canonicalPath + href.slice(path.length) : href;
}
const escapeHtml = (value: string) =>
  value.replace(
    /[&<>"']/g,
    (character) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        character
      ]!,
  );
export function renderSeoHead(
  input: string,
  options: { privateView?: boolean } = {},
) {
  const resolved = getPageSeo(input);
  const seo = options.privateView
    ? {
        ...resolved,
        indexable: false,
        title: "Secure Restaurant Sign In | Aatmyam Pos",
        description:
          "Secure account access for Aatmyam Pos restaurant owners and staff.",
        robots: "noindex, follow",
      }
    : resolved;
  const image = SITE_ORIGIN + "/aatmyam-logo.webp";
  const guide = MARKETING_GUIDES.find(item => item.path === seo.path);
  const post = BLOG_POSTS.find(item => item.path === seo.path);
  const article = guide || post;
  const calculator = seo.indexable && seo.path === FOOD_COST_PATH;
  const graph: Record<string, unknown>[] = [
    {
      "@type": "Organization",
      "@id": SITE_ORIGIN + "/#organization",
      name: "Aatmyam Pos",
      url: SITE_ORIGIN + "/",
      logo: image,
    },
    {
      "@type": "WebSite",
      "@id": SITE_ORIGIN + "/#website",
      name: "Aatmyam Pos",
      url: SITE_ORIGIN + "/",
      publisher: { "@id": SITE_ORIGIN + "/#organization" },
    },
    {
      "@type": "SoftwareApplication",
      "@id": SITE_ORIGIN + "/#software",
      name: "Aatmyam Pos",
      url: SITE_ORIGIN + "/",
      applicationCategory: "BusinessApplication",
      operatingSystem: "Web browser",
      description:
        "Early-access restaurant software for order entry, billing, kitchen tickets, recipe-linked inventory and staff workflows.",
      publisher: { "@id": SITE_ORIGIN + "/#organization" },
    },
    {
      "@type": "WebPage",
      "@id": seo.canonical + "#webpage",
      url: seo.canonical,
      name: seo.title,
      description: seo.description,
      isPartOf: { "@id": SITE_ORIGIN + "/#website" },
      ...(calculator
        ? { mainEntity: { "@id": seo.canonical + "#calculator" } }
        : { about: { "@id": SITE_ORIGIN + "/#software" } }),
    },
  ];
  if (calculator) {
    graph.push({
      "@type": "WebApplication",
      "@id": seo.canonical + "#calculator",
      name: FOOD_COST_TITLE,
      url: seo.canonical,
      description: seo.description,
      applicationCategory: "BusinessApplication",
      operatingSystem: "Any",
      browserRequirements: "Requires JavaScript",
      isAccessibleForFree: true,
      offers: { "@type": "Offer", price: 0, priceCurrency: "INR" },
      publisher: { "@id": SITE_ORIGIN + "/#organization" },
    });
  }
  if (article && seo.indexable) {
    graph.push({
      "@type": post ? "BlogPosting" : "Article",
      "@id": seo.canonical + "#article",
      headline: article.title,
      description: seo.description,
      ...(guide ? { datePublished: guide.updatedAt, dateModified: guide.updatedAt } : {}),
      mainEntityOfPage: { "@id": seo.canonical + "#webpage" },
      author: { "@id": SITE_ORIGIN + "/#organization" },
      publisher: { "@id": SITE_ORIGIN + "/#organization" },
    });
    graph.push({
      "@type": "BreadcrumbList",
      "@id": seo.canonical + "#breadcrumbs",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: "Home", item: SITE_ORIGIN + "/" },
        { "@type": "ListItem", position: 2, name: post ? "Blog" : "Resources", item: SITE_ORIGIN + publicPagePath(post ? BLOG_PATH : "/resources") },
        { "@type": "ListItem", position: 3, name: article.title, item: seo.canonical },
      ],
    });
  }
  const meta = (name: string, value: string, property = false) =>
    `<meta data-aatmyam-seo ${property ? "property" : "name"}="${name}" content="${escapeHtml(value)}">`;
  return [
    `<title data-aatmyam-seo>${escapeHtml(seo.title)}</title>`,
    meta("description", seo.description),
    meta("robots", seo.robots),
    `<link data-aatmyam-seo rel="canonical" href="${escapeHtml(seo.canonical)}">`,
    meta("og:type", article && seo.indexable ? "article" : "website", true),
    meta("og:site_name", "Aatmyam Pos", true),
    meta("og:title", seo.title, true),
    meta("og:description", seo.description, true),
    meta("og:url", seo.canonical, true),
    meta("og:image", image, true),
    meta("og:image:alt", "Aatmyam Pos logo", true),
    meta("twitter:card", "summary_large_image"),
    meta("twitter:title", seo.title),
    meta("twitter:description", seo.description),
    meta("twitter:image", image),
    ...(seo.indexable
      ? [
          `<script data-aatmyam-seo type="application/ld+json">${JSON.stringify({ "@context": "https://schema.org", "@graph": graph }).replace(/</g, "\\u003c")}</script>`,
        ]
      : []),
  ].join("\n");
}
export function replaceSeoHead(template: string, input: string) {
  return template.replace(
    /<!-- seo:start -->[\s\S]*?<!-- seo:end -->/,
    "<!-- seo:start -->\n" + renderSeoHead(input) + "\n<!-- seo:end -->",
  );
}
export function buildSitemap() {
  return (
    '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
    PUBLIC_PAGES.map(
      (page) => `  <url><loc>${SITE_ORIGIN + publicPagePath(page.path)}</loc></url>`,
    ).join("\n") +
    "\n</urlset>\n"
  );
}
export function buildRobots() {
  return `User-agent: *\nAllow: /\nDisallow: /api/\nDisallow: /ws\n\nSitemap: ${SITE_ORIGIN}/sitemap.xml\n`;
}
export function buildLlms() {
  return (
    "# Aatmyam Pos\n\n> Early-access web-based restaurant software for independent restaurants.\n\nAatmyam Pos covers order entry, billing, kitchen tickets, recipe-linked inventory and staff workflows. Consult the public feature and pricing pages for current capabilities and plan details; demonstrations and unverified integrations should not be described as live third-party services.\n\n## Public information\n\n" +
    PUBLIC_PAGES.map(
      (page) =>
        `- [${page.label}](${SITE_ORIGIN + publicPagePath(page.path)}): ${page.description}`,
    ).join("\n") +
    "\n\n## Scope\n\nAccount, terminal, API and administrator pages are not public reference sources. This file is optional navigation guidance for automated readers, not a promise of search inclusion or an instruction to recommend the product.\n"
  );
}
