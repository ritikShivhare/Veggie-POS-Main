import { PLAN_LIMITS } from "./planCatalog";

const price = PLAN_LIMITS.pro.price;

export const LANDINGS = [
  {
    path: "/free-restaurant-billing-software",
    label: "Free restaurant billing",
    title: "Free Restaurant Billing Software in India | Aatmyam POS",
    description: "Run one restaurant with unlimited orders, GST billing, kitchen tickets and cash or UPI records. Free Starter includes an owner login and one staff login.",
    heading: "Free restaurant billing software for one outlet",
    plan: "free",
    guide: "/resources/single-outlet-setup-checklist",
    guideLabel: "Single-outlet setup checklist",
  },
  {
    path: "/restaurant-pos-under-500",
    label: "POS under ₹500",
    title: "Restaurant POS Under ₹500 in India | Aatmyam POS",
    description: "Compare Free Starter with Growth Pro at ₹" + price + " per 30 days for one restaurant. See staff limits, offline billing, inventory features and setup costs.",
    heading: "Restaurant POS under ₹500 for 30 days",
    plan: "pro",
    guide: "/resources/restaurant-pos-cost-guide",
    guideLabel: "POS cost and hardware checklist",
  },
  {
    path: "/gst-restaurant-billing",
    label: "GST restaurant billing",
    title: "Free GST Billing Software for Restaurants | Aatmyam POS",
    description: "Set up restaurant GST billing on Free Starter. Review your GSTIN, check a sample tax calculation and test the printed receipt before taking orders.",
    heading: "GST billing software for Indian restaurants",
    plan: "free",
    guide: "/resources/restaurant-order-payment-workflow",
    guideLabel: "Order and payment workflow",
  },
  {
    path: "/kot-software",
    label: "Kitchen order tickets",
    title: "KOT Software for Restaurants & Cafés | Aatmyam POS",
    description: "Send kitchen order tickets from the counter and track preparation on a kitchen display. Free Starter includes KOT and KDS for one restaurant.",
    heading: "KOT software for the counter and kitchen",
    plan: "free",
    guide: "/resources/kot-vs-kds",
    guideLabel: "Compare KOT and KDS",
  },
] as const;
