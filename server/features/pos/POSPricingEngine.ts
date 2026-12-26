import {getSubscription} from '../billing/SubscriptionLifecycle';
import {decimalMultiply,percentOf,sumMoney,quantity as stockQuantity,isCurrency} from '../../../shared/decimal';
import { MenuRepository } from "./MenuRepository";
import { CustomerRepository } from "../crm/CustomerRepository";
import { SettingsRepository } from "../shared/SettingsRepository";
import { RecipeRepository } from "../inventory/RecipeRepository";
import { IngredientRepository } from "../inventory/IngredientRepository";
import { StaffRepository } from "../staff/StaffRepository";
import { findStaffByPinConstantTime } from "../auth/PinSecurityService";
import { Order, OrderItem, MenuItem, Ingredient, Recipe, Customer } from "../../../src/features/shared/types";
import { convertRecipeQuantityToIngredientStock } from "../../../src/features/shared/utils/unitConversion";

const menuRepo = new MenuRepository();
const customerRepo = new CustomerRepository();
const settingsRepo = new SettingsRepository();
const recipeRepo = new RecipeRepository();
const ingredientRepo = new IngredientRepository();
const staffRepo = new StaffRepository();

export class FinancialValidationError extends Error {
  public code: string;
  public status: number;
  public statusCode: number;

  constructor(code: string, message: string, status: number = 400) {
    super(message);
    this.name = "FinancialValidationError";
    this.code = code;
    this.status = status;
    this.statusCode = status;
  }
}

export interface AuthoritativeOrderCalculation {
  validatedItems: OrderItem[];
  subtotal: number;
  tax: number;
  discount: number;
  total: number;
  customerUpdate?: {
    customer: Customer;
    newPoints: number;
    pointsEarned: number;
    pointsRedeemed: number;
  };
  inventoryDeductions: {
    ingredientId: string;
    ingredientName: string;
    quantityDeducted: number;
    previousStock: number;
    newStock: number;
    requiredQuantity:number;
    shortageQuantity:number;
    unit:string;
    unitCost:number;
  }[];
  updatedIngredients: Ingredient[];
}

export class POSPricingEngine {
  private static instance: POSPricingEngine;

  private constructor() {}

  public static getInstance(): POSPricingEngine {
    if (!POSPricingEngine.instance) {
      POSPricingEngine.instance = new POSPricingEngine();
    }
    return POSPricingEngine.instance;
  }

  /**
   * Performs complete server-authoritative pricing validation, tax calculation,
   * discount validation, and inventory deduction calculations.
   * Never trusts client-supplied subtotal, tax, discount, or total.
   */
  public async validateAndCalculateOrder(
    tenantId: string,
    rawOrder: Partial<Order> & {
      appliedDiscount?: number;
      discountAmount?: number;
      discountPercentage?: number;
      redeemPoints?: boolean;
      selectedCustomerId?: string;
      managerPin?: string;
      paymentAmount?: number;
      recalculateTotals?: boolean;
    },
    userContext?: {
      role?: string;
      permissions?: string[];
      staffId?: string;
      staffName?: string;
    },
    menuOverride?: MenuItem[]
  ): Promise<AuthoritativeOrderCalculation> {
    if (!tenantId) {
      throw new FinancialValidationError("MISSING_TENANT", "Tenant ID is required for financial calculations.", 403);
    }

    if (!rawOrder.items || !Array.isArray(rawOrder.items) || rawOrder.items.length === 0) {
      throw new FinancialValidationError("EMPTY_ORDER", "Order must contain at least one item.", 400);
    }

    // 1. Load authoritative menu items for the tenant
    const menuItems = menuOverride || (await menuRepo.getAll(tenantId)) || [];
    const menuMap = new Map<string, MenuItem>();
    for (const m of menuItems) {
      menuMap.set(m.id, m);
    }

    // 2. Validate items, quantities, and load authoritative prices
    const validatedItems: OrderItem[] = [];
    let calculatedSubtotal = 0;

    for (let i = 0; i < rawOrder.items.length; i++) {
      const item = rawOrder.items[i];
      const menuItemId = item.menuItemId || (item as any).menuItem?.id || (item as any).id;

      if (!menuItemId) {
        throw new FinancialValidationError("INVALID_MENU_ITEM", `Item at index ${i} is missing a menuItemId.`, 400);
      }

      // Cross-tenant check: if client sent an explicit tenantId on the item or menuItem
      const itemTenantId = (item as any).tenantId || (item as any).tenant_id || (item as any).menuItem?.tenantId;
      if (itemTenantId && itemTenantId !== tenantId) {
        throw new FinancialValidationError(
          "CROSS_TENANT_VIOLATION",
          `Menu item belongs to tenant '${itemTenantId}', not active tenant '${tenantId}'.`,
          403
        );
      }

      const authoritativeMenuItem = menuMap.get(menuItemId);
      if (!authoritativeMenuItem) {
        throw new FinancialValidationError(
          "INVALID_MENU_ITEM",
          `Menu item '${menuItemId}' does not exist or does not belong to this restaurant.`,
          404
        );
      }

      const isAvailable = authoritativeMenuItem.isAvailable !== undefined
        ? authoritativeMenuItem.isAvailable
        : (authoritativeMenuItem as any).available !== undefined
        ? (authoritativeMenuItem as any).available
        : true;

      if (!isAvailable) {
        throw new FinancialValidationError(
          "ITEM_UNAVAILABLE",
          `Menu item '${authoritativeMenuItem.name}' is currently marked unavailable.`,
          400
        );
      }

      // Quantity validation
      const rawQty = item.quantity;
      const quantity = Number(rawQty);
      if (!Number.isInteger(quantity) || quantity <= 0) {
        throw new FinancialValidationError(
          "INVALID_QUANTITY",
          `Quantity for '${authoritativeMenuItem.name}' must be a positive whole number (received: ${rawQty}).`,
          400
        );
      }

      if (quantity > 1000) {
        throw new FinancialValidationError(
          "QUANTITY_EXCEEDED",
          `Quantity for '${authoritativeMenuItem.name}' exceeds maximum limit of 1000.`,
          400
        );
      }

      // Authoritative unit price comes directly from the database menu item
      const unitPrice = authoritativeMenuItem.price;
      if (!Number.isFinite(unitPrice) || unitPrice < 0) {
        throw new FinancialValidationError("INVALID_PRICE", `Authoritative price for '${authoritativeMenuItem.name}' is negative.`, 500);
      }
      if(!isCurrency(unitPrice))throw new FinancialValidationError('INVALID_PRICE_PRECISION','Update this menu price to two decimal places before ordering.');

      // Detect client item price tampering if client supplied a price
      const clientPrice = (item as any).price ?? (item as any).unitPrice;
      if (clientPrice !== undefined && clientPrice !== null) {
        const parsedClientPrice = Number(clientPrice);
        if (!Number.isFinite(parsedClientPrice) || parsedClientPrice < 0) {
          throw new FinancialValidationError("INVALID_PRICE", `Price for '${authoritativeMenuItem.name}' cannot be negative or invalid.`, 400);
        }
        if (Math.abs(parsedClientPrice - unitPrice) > 0.05) {
          if (!rawOrder.recalculateTotals) {
            throw new FinancialValidationError(
              "PRICE_TAMPERING_DETECTED",
              `Client-provided price (₹${parsedClientPrice}) for '${authoritativeMenuItem.name}' does not match authoritative menu price (₹${unitPrice}). Request rejected.`,
              400
            );
          }
        }
      }

      // Validate modifiers if client provided any
      const modifiers = (item as any).modifiers || (item as any).options;
      if (modifiers !== undefined && modifiers !== null) {
        if (!Array.isArray(modifiers)) {
          throw new FinancialValidationError("INVALID_MODIFIER", `Modifiers for '${authoritativeMenuItem.name}' must be an array.`, 400);
        }
        const allowedModifiers = (authoritativeMenuItem as any).modifiers || (authoritativeMenuItem as any).options || [];
        for (const mod of modifiers) {
          const modName = typeof mod === "string" ? mod : mod?.name;
          const isAllowed = allowedModifiers.some((am: any) => (typeof am === "string" ? am : am?.name) === modName);
          if (!isAllowed && allowedModifiers.length === 0) {
            throw new FinancialValidationError("INVALID_MODIFIER", `Menu item '${authoritativeMenuItem.name}' does not support modifier '${modName}'.`, 400);
          }
        }
      }

      const itemSubtotal = decimalMultiply(unitPrice,quantity);
      calculatedSubtotal = sumMoney([calculatedSubtotal,itemSubtotal]);

      validatedItems.push({
        id: `oi-${rawOrder.id || "temp"}-${i + 1}`,
        orderId: rawOrder.id || "",
        menuItemId: authoritativeMenuItem.id,
        name: authoritativeMenuItem.name,
        price: unitPrice,
        unitPrice: unitPrice,
        quantity,
        subtotal: itemSubtotal,
        notes: item.notes || (item as any).note ? String(item.notes || (item as any).note).slice(0, 200) : undefined,
        menuItem: authoritativeMenuItem
      } as any);
    }

    // 3. Authoritative Tax Calculation (Based on tenant settings or order tax context)
    const settings = (await settingsRepo.get(tenantId)) || ({} as any);
    const gstRate = Number(settings.gstPercentage ?? 5) / 100;
    if (!Number.isFinite(gstRate) || gstRate < 0 || gstRate > 0.3) throw new FinancialValidationError("INVALID_TAX_RATE","Restaurant GST setting is invalid.");
    const calculatedTax = percentOf(calculatedSubtotal,Number(settings.gstPercentage ?? 5));

    // 4. Validate Discounts (Loyalty points & manual discount)
    let loyaltyDiscount = 0;
    let customerUpdate: AuthoritativeOrderCalculation["customerUpdate"] | undefined;

    const access = await getSubscription(tenantId);
    if (rawOrder.redeemPoints && !access.limits.features.loyalty) throw Object.assign(new Error('Loyalty requires Business Elite.'),{status:403,code:'LOYALTY_PLAN_REQUIRED'});
    if (!access.limits.features.discounts && [rawOrder.discount,rawOrder.appliedDiscount,(rawOrder as any).discountAmount,(rawOrder as any).discountPercentage].some(n=>Number(n)>0))
      throw Object.assign(new Error('Discounts require Growth Pro.'),{status:403,code:'DISCOUNT_PLAN_REQUIRED'});
    const customerId = rawOrder.customerId || rawOrder.selectedCustomerId;
    if (customerId && access.limits.features.crm) {
      const customers = (await customerRepo.getAll(tenantId)) || [];
      const customer = customers.find((c) => c.id === customerId);

      if (!customer) throw new FinancialValidationError("CUSTOMER_NOT_FOUND","Customer does not belong to this restaurant.",404);
      if (customer) {
        if (rawOrder.redeemPoints) {
          // 1 point = 1 INR discount, capped at bill amount
          const maxRedeemable = Number((calculatedSubtotal + calculatedTax).toFixed(2));
          loyaltyDiscount = Math.min(Math.max(0, customer.loyaltyPoints || 0), maxRedeemable);
        }

        const earnedPoints = access.limits.features.loyalty ? Math.floor(calculatedSubtotal / 100) : 0;
        const newPoints = Math.max(0, (customer.loyaltyPoints || 0) + earnedPoints - loyaltyDiscount);

        customerUpdate = {
          customer,
          newPoints,
          pointsEarned: earnedPoints,
          pointsRedeemed: loyaltyDiscount
        };
      }
    }

    let manualDiscount = 0;
    if (
      rawOrder.discount !== undefined ||
      rawOrder.appliedDiscount !== undefined ||
      (rawOrder as any).discountAmount !== undefined ||
      (rawOrder as any).discountPercentage !== undefined
    ) {
      let requestedDiscount = 0;
      if (
        (rawOrder as any).discountPercentage !== undefined &&
        (rawOrder as any).discountPercentage !== null &&
        Number((rawOrder as any).discountPercentage) > 0
      ) {
        const pct = Number((rawOrder as any).discountPercentage);
        if (isNaN(pct) || !isFinite(pct) || pct < 0 || pct > 100) {
          throw new FinancialValidationError("INVALID_DISCOUNT", "Discount percentage must be between 0% and 100%.", 400);
        }
        const grossAmount = calculatedSubtotal + calculatedTax;
        requestedDiscount = Number((grossAmount * (pct / 100)).toFixed(2));
      } else {
        const rawVal = rawOrder.discount ?? rawOrder.appliedDiscount ?? (rawOrder as any).discountAmount ?? 0;
        requestedDiscount = Number(Number(rawVal).toFixed(2));
      }

      if (isNaN(requestedDiscount) || !isFinite(requestedDiscount) || requestedDiscount < 0) {
        throw new FinancialValidationError("INVALID_DISCOUNT", "Discount amount cannot be negative, NaN, or non-finite.", 400);
      }

      if (requestedDiscount > 0) {
        // Cannot apply discount to an empty order
        if (calculatedSubtotal <= 0) {
          throw new FinancialValidationError("INVALID_DISCOUNT", "Cannot apply discount to an empty order.", 400);
        }

        // Authorization check for manual discount:
        // Must be Owner or Manager role, or have apply_discount permission, or provide a verified managerPin
        const userRole = userContext?.role;
        const isAuthorizedRole = userRole === "Owner" || userRole === "Manager" || userRole === "SaaS Owner";
        const hasPermission = userContext?.permissions && userContext.permissions.includes("apply_discount");

        if (!isAuthorizedRole && !hasPermission) {
          if (!rawOrder.managerPin) {
            throw new FinancialValidationError(
              "UNAUTHORIZED_DISCOUNT",
              "Manual discount application requires Owner or Manager authorization or Manager PIN.",
              403
            );
          }

          // Authoritatively verify the managerPin against StaffRepository in constant-time
          const staffList = (await staffRepo.getAll(tenantId)) || [];
          const authorizedStaff = staffList.filter(
            (s) => s.status!=="inactive" && s.status!=="suspended" && (s.role === "Owner" || s.role === "Manager" || s.permissions?.includes("apply_discount" as any))
          );
          const authorizer = await findStaffByPinConstantTime(authorizedStaff, String(rawOrder.managerPin));
          if (!authorizer) {
            throw new FinancialValidationError(
              "INVALID_MANAGER_PIN",
              "Invalid Manager/Owner PIN for manual discount authorization.",
              403
            );
          }
        }
      }

      // Max discount cannot exceed (subtotal + tax - loyaltyDiscount)
      const maxAllowedDiscount = Number((calculatedSubtotal + calculatedTax - loyaltyDiscount).toFixed(2));
      if (requestedDiscount > maxAllowedDiscount) {
        throw new FinancialValidationError(
          "DISCOUNT_EXCEEDS_TOTAL",
          `Discount (₹${requestedDiscount}) exceeds the allowable bill amount (₹${maxAllowedDiscount}).`,
          400
        );
      }

      // Check restaurant settings max discount percentage policy if configured
      if (settings.maxDiscountPercentage !== undefined && settings.maxDiscountPercentage > 0 && settings.maxDiscountPercentage < 100) {
        const grossAmount = calculatedSubtotal + calculatedTax;
        const maxPolicyDiscount = Number((grossAmount * (settings.maxDiscountPercentage / 100)).toFixed(2));
        if (requestedDiscount > maxPolicyDiscount) {
          throw new FinancialValidationError(
            "DISCOUNT_EXCEEDS_MAX_PERCENTAGE",
            `Discount (₹${requestedDiscount}) exceeds restaurant maximum discount policy of ${settings.maxDiscountPercentage}% (₹${maxPolicyDiscount}).`,
            400
          );
        }
      }

      manualDiscount = requestedDiscount;
    }

    const totalDiscount = Number((loyaltyDiscount + manualDiscount).toFixed(2));
    const calculatedTotal = Math.max(0, Number((calculatedSubtotal + calculatedTax - totalDiscount).toFixed(2)));

    // 5. Compare with client-provided totals if supplied (Defense against tampering)
    if (!rawOrder.recalculateTotals) {
      if (rawOrder.total !== undefined) {
        const clientTotal = Number(rawOrder.total);
        if (!Number.isFinite(clientTotal) || clientTotal < 0) {
          throw new FinancialValidationError("INVALID_PRICE", "Total cannot be negative or NaN.", 400);
        }
        if (Math.abs(clientTotal - calculatedTotal) > 0.05) {
          throw new FinancialValidationError(
            "FINANCIAL_TAMPERING_DETECTED",
            `Client-provided total (₹${clientTotal}) does not match authoritative calculated total (₹${calculatedTotal}). Request rejected.`,
            400
          );
        }
      }

      if (rawOrder.subtotal !== undefined) {
        const clientSubtotal = Number(rawOrder.subtotal);
        if (!Number.isFinite(clientSubtotal) || clientSubtotal < 0) {
          throw new FinancialValidationError("INVALID_PRICE", "Subtotal cannot be negative or NaN.", 400);
        }
        if (Math.abs(clientSubtotal - calculatedSubtotal) > 0.05) {
          throw new FinancialValidationError(
            "FINANCIAL_TAMPERING_DETECTED",
            `Client-provided subtotal (₹${clientSubtotal}) does not match authoritative calculated subtotal (₹${calculatedSubtotal}). Request rejected.`,
            400
          );
        }
      }
    }

    // 6. Validate payment amount if supplied
    if (rawOrder.paymentAmount !== undefined && rawOrder.paymentAmount !== null) {
      const pAmt = Number(rawOrder.paymentAmount);
      if (!Number.isFinite(pAmt) || pAmt < 0) {
        throw new FinancialValidationError("INVALID_PAYMENT_AMOUNT", "Payment amount must be a positive number.", 400);
      }
      if (Math.abs(pAmt - calculatedTotal) > 0.05) {
        throw new FinancialValidationError(
          "INVALID_PAYMENT_AMOUNT",
          `Payment amount (₹${pAmt}) does not match authoritative order total (₹${calculatedTotal}).`,
          400
        );
      }
    }

    // 6. Server-Authoritative Inventory Requirements & Deduction Check
    const inventoryEnabled = access.limits.features.autoStock && !access.inventoryFrozen;
    const recipes = inventoryEnabled ? (await recipeRepo.getAll(tenantId)) || [] : [];
    const ingredients = inventoryEnabled ? (await ingredientRepo.getAll(tenantId)) || [] : [];
    const ingredientMap = new Map<string, Ingredient>();
    for (const ing of ingredients) {
      ingredientMap.set(ing.id, { ...ing });
    }

    // Aggregate required ingredient amounts across all items in order
    const requiredIngredientQuantities = new Map<string, { name: string; required: number; unit?: string }>();
    for (const ci of validatedItems) {
      const recipe = recipes.find((r) => r.menuItemId === ci.menuItemId);
      if (recipe && Array.isArray(recipe.ingredients)) {
        for (const ri of recipe.ingredients) {
          const ing = ingredientMap.get(ri.ingredientId);
          const ingUnit = ing?.unit || "g";
          // Convert recipe quantity (e.g. 200g) into ingredient storage unit (e.g. 0.2kg)
          const convertedPerPortion = convertRecipeQuantityToIngredientStock(
            Number(ri.quantity),
            ri.unit,
            ingUnit
          );
          if (!ing || !Number.isFinite(convertedPerPortion) || convertedPerPortion <= 0) throw new FinancialValidationError("INVALID_RECIPE","Recipe references a missing ingredient or invalid quantity.");
          const needed = convertedPerPortion * ci.quantity;
          const current = requiredIngredientQuantities.get(ri.ingredientId) || {
            name: ri.ingredientId,
            required: 0,
            unit: ingUnit
          };
          current.required = stockQuantity(current.required + needed);
          requiredIngredientQuantities.set(ri.ingredientId, current);
        }
      }
    }

    // Verify stock availability if blockOrdersIfInsufficient is enabled
    const insufficientList: string[] = [];
    for (const [ingId, req] of requiredIngredientQuantities.entries()) {
      const ing = ingredientMap.get(ingId);
      if (!ing) continue;
      req.name = ing.name;
      if (settings.blockOrdersIfInsufficient && ing.currentStock < req.required) {
        insufficientList.push(`${ing.name} (Need: ${req.required}${ing.unit || ""}, In Stock: ${ing.currentStock}${ing.unit || ""})`);
      }
    }

    if (settings.blockOrdersIfInsufficient && insufficientList.length > 0) {
      throw new FinancialValidationError(
        "INSUFFICIENT_STOCK",
        `Cannot fulfill order due to insufficient ingredient stock: ${insufficientList.join(", ")}.`,
        400
      );
    }

    // Prepare atomic inventory deductions if autoDeductStock is enabled (defaults to true)
    const inventoryDeductions: AuthoritativeOrderCalculation["inventoryDeductions"] = [];
    if (settings.autoDeductStock !== false && inventoryEnabled) {
      for (const [ingId, req] of requiredIngredientQuantities.entries()) {
        const ing = ingredientMap.get(ingId);
        if (ing) {
          const previousStock = ing.currentStock;
          const newStock = Math.max(0, stockQuantity(previousStock - req.required));
          ing.currentStock = newStock;
          ing.updated_at = new Date().toISOString();
          ing.version = (ing.version || 1) + 1;

          inventoryDeductions.push({
            ingredientId: ing.id,
            ingredientName: ing.name,
            quantityDeducted: stockQuantity(previousStock-newStock),
            requiredQuantity:req.required,
            shortageQuantity:stockQuantity(Math.max(0,req.required-previousStock)),
            unit:ing.unit,unitCost:ing.costPerUnit,
            previousStock,
            newStock
          });
        }
      }
    }

    return {
      validatedItems,
      subtotal: calculatedSubtotal,
      tax: calculatedTax,
      discount: totalDiscount,
      total: calculatedTotal,
      customerUpdate,
      inventoryDeductions,
      updatedIngredients: Array.from(ingredientMap.values())
    };
  }
}

export const posPricingEngine = POSPricingEngine.getInstance();
