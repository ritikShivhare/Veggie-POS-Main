export interface MenuItem {
  id: string;
  name: string;
  nameHindi?: string;
  price: number;
  category: string;
  imageUrl?: string;
  isVegetarian: boolean;
  isAvailable: boolean;
  version?: number;
  created_at?: string;
  updated_at?: string;
}

export interface Ingredient {
  untrackedConsumption?:number;
  id: string;
  name: string;
  unit: string; // e.g., 'g', 'ml', 'pcs', 'kg'
  currentStock: number;
  minStock: number;
  costPerUnit: number;
  version?: number;
  created_at?: string;
  updated_at?: string;
}

export interface RecipeIngredient {
  ingredientId: string;
  quantity: number; // deduction amount when 1 portion of menuItem is ordered
  unit?: string; // unit used in recipe definition (e.g., 'g', 'kg', 'ml', 'l', 'pcs')
}

export interface Recipe {
  menuItemId: string;
  ingredients: RecipeIngredient[];
  version?: number;
  created_at?: string;
  updated_at?: string;
}

export interface Purchase {
  id: string;
  date: string;
  ingredientId: string;
  ingredientName: string;
  quantity: number;
  cost: number;
  supplier: string;
  invoiceNumber?: string;
  version?: number;
  created_at?: string;
  updated_at?: string;
}

export type StaffRole = 'Owner' | 'Manager' | 'Cashier' | 'Waiter' | 'Chef' | 'Staff' | string;

export interface StaffMember {
  id: string;
  name: string;
  role: StaffRole;
  pin: string; // 4 to 6 digit PIN
  permissions: ('billing' | 'inventory' | 'reports' | 'settings' | string)[];
  phone?: string;
  // Lowercase persisted values; title-case values supported for legacy records.
  status?: 'active' | 'inactive' | 'suspended' | 'Active' | 'Inactive' | 'Suspended' | null;
  version?: number;
  created_at?: string;
  updated_at?: string;
}

export interface Shift {
  openingCash?:number;
  id: string;
  staffId: string;
  staffName: string;
  role: StaffRole;
  startTime: string;
  endTime?: string;
  scheduledStartTime?: string | null;
  scheduledEndTime?: string | null;
  cashLedgerStartTime?: string;
  status: 'Active' | 'Completed';
  version?: number;
  created_at?: string;
  updated_at?: string;
}

export interface CartItem {
  lineId?: string;
  batchId?: string;
  menuItem: MenuItem;
  quantity: number;
  note?: string;
  notes?: string;
  menuItemId?: string;
}

export type OrderStatus = 'Pending' | 'Preparing' | 'Ready' | 'Completed' | 'Cancelled';

export interface KotBatch {
  id: string;
  number: number;
  items: CartItem[];
  status: 'Pending' | 'Preparing' | 'Ready' | 'Served' | 'Cancelled';
  createdAt: string;
  createdBy: string;
  servedAt?: string;
  version: number;
}
export interface RunningOrderState {
  frozen?:boolean;
  billVersion?: number;
  gstRate: number;
  batches: KotBatch[];
  operations: Record<string, string>;
  manualDiscount?: number;
  discountPercent?: number;
  discountType?: 'percent'|'amount';
  discountValue?: number;
  taxableAmount?: number;
  approvedBy?: string;
}

export interface Order {
  runningOrderFlow?: boolean;
  appendToOrderId?: string;
  expectedVersion?: number;
  batchNumber?: number;
  running?: RunningOrderState;
  id: string;
  orderNumber: string; // e.g., '#1042'
  date: string; // ISO String
  type: 'Dine-In' | 'Takeaway';
  tableNo?: string;
  customerId?: string;
  customerName?: string;
  items: CartItem[];
  subtotal: number;
  tax: number;
  discount?: number;
  total: number;
  status: OrderStatus;
  servedAt?: string;
  servedBy?: string;
  paymentMethod?: 'Cash' | 'UPI';
  paidAt?: string;
  earnedPoints?: number;
  redeemedPoints?: number;
  cashierId: string;
  cashierName: string;
  managerPin?: string;
  discountReason?: string;
  authorizerName?: string;
  version?: number;
  created_at?: string;
  updated_at?: string;
}

export interface OrderItem {
  id: string;
  orderId: string;
  menuItemId?: string;
  name: string;
  quantity: number;
  unitPrice: number;
  price?: number;
  subtotal: number;
  tax?: number;
  notes?: string;
  version?: number;
  created_at?: string;
  updated_at?: string;
}

export interface Payment {
  id: string;
  orderId: string;
  amount: number;
  paymentMethod: 'Cash' | 'UPI' | 'Card' | 'Due' | string;
  status: 'Pending' | 'Completed' | 'Failed' | 'Refunded' | string;
  transactionReference?: string;
  cashierId?: string;
  version?: number;
  created_at?: string;
  updated_at?: string;
}

export interface InventoryMovement {
  id: string;
  ingredientId: string;
  movementType: 'PURCHASE' | 'SALE_DEDUCTION' | 'WASTAGE' | 'MANUAL_ADJUSTMENT' | 'RETURN';
  quantityDelta: number;
  previousStock: number;
  newStock: number;
  referenceId?: string;
  reason?: string;
  performedBy?: string;
  version?: number;
  created_at?: string;
  updated_at?: string;
}

export interface Customer {
  id: string;
  name: string;
  phone: string;
  email?: string;
  dob?: string;
  anniversary?: string;
  gstin?: string;
  loyaltyPoints: number;
  comingSince: string;
  lastVisited: string;
  totalVisits: number;
  totalSpend: number;
  maxBillAmount: number;
  minBillAmount: number;
  version?: number;
  created_at?: string;
  updated_at?: string;
}

export interface RestaurantTenant {
  id: string;
  name: string;
  tenantId: string;
  status: 'active' | 'pending' | 'suspended';
  created: string;
  initialPassword?: string;
  ownerName?: string;
  ownerPhone?: string;
  email?: string;
  region?: string;
  plan?: 'free' | 'pro' | 'enterprise';
  planStatus?: string;
  usage?: {
    staffCount: number;
    monthlyOrders: number;
  };
  ownerPin?: string;
  storeCode?: string;
  staffQrSecret?: string;
  staffQrUpdatedAt?: string;
  vpa?: string;
  gstin?: string;
  upiMerchantName?: string;
}

export interface InventorySettings {
  version?:number;
  updated_at?:string;
  autoDeductStock: boolean;
  blockOrdersIfInsufficient: boolean;
  managerCanAddPurchases: boolean;
  managerCanEditRecipes: boolean;
  kdsSoundAlerts: boolean;
  quickPinRequired: boolean;
  sentryDsn?: string;
  slackWebhookUrl?: string;
  emailAlertAddress?: string;
  enableAlerts?: boolean;
  gstPercentage?: number;
  maxDiscountPercentage?: number;
  standardDiscountPercentage?: number;
  gstin?: string;
  fssaiNumber?: string;
  upiVpa?: string;
  upiMerchantName?: string;
}
