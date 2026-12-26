export type PlanId = 'free' | 'pro' | 'enterprise';

function plan(id: PlanId, label: string, price: number, staffCount: number, highlights: string[]) {
  const paid = id !== 'free';
  const elite = id === 'enterprise';
  return {
    label, price, staffCount, currency: 'INR', monthlyOrders: -1,
    priceId: id === 'enterprise' ? 'price_ent' : 'price_' + id,
    highlights: ['Unlimited orders', 'Owner + ' + staffCount + ' staff ' + (staffCount === 1 ? 'login' : 'logins'), ...highlights],
    features: {
      posTerminal: true, menu: true, basicReports: paid, advancedInventory: paid,
      crm: paid, discounts: paid, floorMap: paid, loyalty: elite, staffManagement: elite,
      shifts: elite, comparativeAnalytics: elite, aiCopilot: elite, dedicatedSupport: elite,
    }
  };
}
export const PLAN_LIMITS = {
  free: plan('free','Free Starter',0,1,[
    'POS billing & GST', 'KOT & kitchen display', 'Menu management', 'Cash & UPI', 'Thermal printing'
  ]),
  pro: plan('pro','Growth Pro',499,3,[
    'Everything in Free', 'Dashboard & sales reports', 'Inventory & recipes', 'Auto stock deduction',
    'Customer database & history', 'Floor map & discounts'
  ]),
  enterprise: plan('enterprise','Business Elite',999,15,[
    'Everything in Pro', 'Staff management & permissions', 'Attendance & shifts',
    'Cashier closing', 'Loyalty rewards & redemption', 'Comparative analytics'
  ])
};
export function planFor(id?: string) {
  return PLAN_LIMITS[id === 'enterprise' || id === 'pro' ? id : 'free'];
}
export const loginRoles = ['Cashier','Waiter','Chef','Manager'];
export function fixedPermissions(role: string, paid: boolean) {
  return role === 'Manager' && paid ? ['billing','inventory','reports'] : ['billing'];
}
