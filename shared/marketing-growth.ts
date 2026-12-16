export const FOOD_COST_PATH = "/tools/food-cost-calculator";
export const PETPOOJA_COMPARISON_PATH = "/compare/aatmyam-pos-vs-petpooja";
export const BLOG_PATH = "/blog";
export const BILLING_PRICE_GUIDE_PATH = "/blog/restaurant-billing-software-price-india-2026";

export const FOOD_COST_TITLE = "Restaurant & Cafe Food Cost & Profit Margin Calculator";

export const BLOG_POSTS = [
  {
    path: BILLING_PRICE_GUIDE_PATH,
    title: "Restaurant Billing Software Price in India (2026 Guide for Cafes & Small Outlets)",
    searchTitle: "Restaurant Billing Software Price in India (2026) | Aatmyam Pos",
    description: "Budget for restaurant billing software in India. Compare per-outlet plans, hardware, KOT and KDS costs, GST and setup before you choose a POS.",
    intro: "Compare the full cost of getting one outlet through a busy service. The subscription is only one line in that budget. Ask for the same order volume, staff count and equipment in every quote.",
    sections: [
      {
        heading: "How much does restaurant billing software cost in India?",
        showOutletPricing: true,
        paragraphs: [
          "The total depends on the outlet, included billing and kitchen features, and the billing period. Start with published plan prices or a written quote. Compare restaurant plans per outlet and record the total payable, any applicable GST, renewal terms, and the upfront amount.",
          "Aatmyam Pos publishes 30-day prices for one outlet. Use these current product prices as one reference point when comparing quotes. Hardware and setup are separate budget items.",
        ],
      },
      {
        heading: "What changes the quote for a café or small outlet?",
        paragraphs: [
          "Subscription. Confirm the number of orders and active staff included, what happens at the limit, and whether recipe costing, kitchen screens and reporting are included in the plan you need.",
          "Devices and service. Ask if your existing tablet, kitchen display and printer can be reused. Get separate figures for devices, installation, menu import, staff training and support. Confirm paper size and connections on the actual printer.",
          "Payments and integrations. Ask which UPI, card or delivery integrations your outlet genuinely needs, who charges for them, and which fees recur. Confirm data export and cancellation before committing.",
        ],
      },
      {
        heading: "Worked example for a single café",
        paragraphs: [
          "Suppose a quote is ₹1,000 per 30 days before tax, plus ₹5,000 in equipment and ₹2,000 in setup. Budget ₹8,000 before tax for the first cycle and ₹19,000 for the first 12 cycles. These are illustrative numbers, with no market-rate claim. Include taxes and any support or transaction charges from your actual quote.",
          "Count orders before selecting a plan. A café serving 20 billed orders per day reaches about 600 orders in 30 days. Check allowances using a busy month as well as a typical month.",
        ],
      },
      {
        heading: "What to test before paying",
        paragraphs: [
          "Use your own menu to take a counter order, send a KOT, adjust the order, check kitchen status and close the bill. If internet reliability matters, test on a device already signed in, reconnect and check which orders synced.",
          "Bring your staff count, busiest-day volume and device list to the demo. Ask each provider to show the plan and workflow that fit your outlet so you can compare the actual cost and scope.",
        ],
      },
    ],
  },
] as const;
