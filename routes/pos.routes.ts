import {customerView} from '../server/features/billing/PlanAccess';
import {loginRoles,fixedPermissions} from '../shared/planCatalog';
import { scheduledDuty, validDutySchedule, type DutySchedule } from "../shared/attendance";
import {money,isCurrency,sumMoney,percentOf,quantity} from '../shared/decimal';
import {settlementLedger} from '../server/features/pos/SettlementLedger';
import {inventoryAccounting} from '../server/features/inventory/InventoryAccounting';
import {runningOrderService} from '../server/features/pos/RunningOrderService';
import {assertKotMutable} from '../server/features/billing/SubscriptionLifecycle';
import {operationalAlerts} from '../server/features/notifications/OperationalAlerts';
import express from "express";
import { isActiveStaff } from "../src/features/shared/staffStatus";
import rateLimit from "express-rate-limit";
import inventoryRouter from "./inventory.routes";
import { publicStaff,publicState } from "../server/features/shared/security";
import { validateEntity,customerProfile,finiteAmount } from "../server/features/shared/validation";
import { Database, handleApiError } from "../server/features/shared/database";
import {
  staffRepo,
  sessionService,
  orderRepo,
  customerRepo,
  shiftRepo,
  purchaseRepo,
  ingredientRepo,
  settingsRepo,
  auditLogService,
  authMiddleware,
  idempotencyMiddleware,
  requireRole,
  requirePermission,
  PLAN_LIMITS,
  realtimeService,
  financialTransactionService
} from "../server/context";
import {
  hashPin,
  verifyPin,
  findStaffByPinConstantTime
} from "../server/features/auth/PinSecurityService";

const router = express.Router();
const discountApprovalLimiter=rateLimit({windowMs:15*60*1000,limit:10,skipSuccessfulRequests:true,standardHeaders:true,legacyHeaders:false,message:{success:false,error:'DISCOUNT_APPROVAL_LIMIT',message:'Too many failed approval attempts. Try again later.'}});

// ============================================================================
// REST ENDPOINTS: STAFF (Protected: Staff Management requires Owner/Manager role)
// ============================================================================
router.get("/staff", authMiddleware, requirePermission("staff"), async (req, res) => {
  const tenantId = (req as any).tenantId;
  try {
    const data = await staffRepo.getAll(tenantId);
    res.json({ success: true, data: (data || []).filter(isActiveStaff).map(publicStaff) });
  } catch (error: any) {
    handleApiError(res, error);
  }
});

router.get("/staff/:id", authMiddleware, requirePermission("staff"), async (req, res) => {
  const tenantId = (req as any).tenantId;
  try {
    const item = await staffRepo.getById(tenantId, req.params.id);
    if (!item) {
      return res.status(404).json({ success: false, error: "NOT_FOUND", message: "Staff member not found." });
    }
    res.json({ success: true, data: publicStaff(item) });
  } catch (error: any) {
    handleApiError(res, error);
  }
});

router.post("/staff", authMiddleware, requireRole("Owner"), async (req, res) => {
  const tenantId = (req as any).tenantId;
  try {
    const newStaff = {...req.body, permissions: Array.isArray(req.body.permissions) && req.body.role !== "Owner" ? req.body.permissions.filter((permission: string) => permission !== "settings") : req.body.permissions};
    const plan=(req as any).subscription.limits.features;
    if (!plan.staffManagement) {
      if (!loginRoles.includes(newStaff.role)) return res.status(403).json({success:false,error:'FIXED_ROLE_REQUIRED'});
      newStaff.permissions=fixedPermissions(newStaff.role,plan.advancedInventory);
    }
    validateEntity("staffList",newStaff,true);
    await staffRepo.add(tenantId, newStaff);
    res.json({ success: true, message: "Staff member added successfully.", data: publicStaff(await staffRepo.getById(tenantId, req.body.id)) });
  } catch (error: any) {
    handleApiError(res, error);
  }
});

router.post("/staff/bulk", authMiddleware, requireRole("Owner"), async (req, res) => {
  const tenantId = (req as any).tenantId;
  try {
    return res.status(400).json({success:false,error:"EXPLICIT_STAFF_COMMAND_REQUIRED"});
    res.json({ success: true, message: "Staff list synchronized." });
  } catch (error: any) {
    handleApiError(res, error);
  }
});

router.put("/staff/:id", authMiddleware, requireRole("Owner"), async (req, res) => {
  const tenantId = (req as any).tenantId;
  try {
    const updated = await Database.getInstance().runTransaction(tenantId,async trx=>{
      const current=await staffRepo.getById(tenantId,req.params.id);
      if(!current) throw Object.assign(new Error("Staff member not found."),{status:404});
      if (!(req as any).subscription.limits.features.staffManagement && Object.keys(req.body).some(k=>!['id','pin','version','tenantId'].includes(k)))
        throw Object.assign(new Error('Custom access requires Business Elite.'),{status:403});
      const patch={...req.body,id:req.params.id};
      if(current.role !== "Owner" && Array.isArray(patch.permissions)) patch.permissions=patch.permissions.filter((permission:string)=>permission!=="settings");
      if((patch.pin!==undefined || patch.permissions!==undefined) && !Number.isInteger(patch.version)) throw Object.assign(new Error("Load the latest staff record before saving access changes."),{status:400});
      if(patch.pin!==undefined && !/^\d{4,6}$/.test(patch.pin)) throw Object.assign(new Error("Enter a complete 4–6 digit PIN."),{status:400});
      validateEntity("staffList",{...publicStaff(current),...patch});
      if(current.role==="Owner" && ((patch.role && patch.role!=="Owner") || ["inactive","suspended"].includes(patch.status) || (patch.permissions && current.permissions.some(permission=>!patch.permissions.includes(permission))))) throw Object.assign(new Error("Owner access cannot be removed."),{status:400,code:"OWNER_REQUIRED"});
      if(patch.pin!==undefined && await findStaffByPinConstantTime(((await staffRepo.getAll(tenantId)) || []).filter(staff=>staff.id!==current.id),patch.pin)) throw Object.assign(new Error("Choose a unique PIN for this restaurant."),{status:400});
      const saved=await staffRepo.update(tenantId,patch,patch.version,trx);
      const sessions=await sessionService.getActiveSessions(tenantId);
      for(const session of sessions.filter(session=>session.userId===current.id)) await sessionService.revokeSession(tenantId,session.sessionId);
      Database.getInstance().afterCommit(()=>realtimeService.broadcastSyncUpdate(tenantId,"staff"));
      const closedShifts = await shiftRepo.closeInactive(tenantId, [saved], trx);
      return {saved, closedShifts};
    });
    res.json({ success: true, message: "Staff updated successfully.", data: publicStaff(updated.saved), closedShifts: updated.closedShifts });
  } catch (error: any) {
    handleApiError(res, error);
  }
});

router.delete("/staff/:id", authMiddleware, requireRole("Owner"), async (req, res) => {
  const tenantId = (req as any).tenantId;
  try {
    const closedShifts = await Database.getInstance().runTransaction(tenantId, async trx => {
      const current = await staffRepo.getById(tenantId, req.params.id);
      if (!current) throw Object.assign(new Error("Staff member not found."), {status:404, code:"NOT_FOUND"});
      if (current.role === "Owner") throw Object.assign(new Error("Owner access cannot be removed."), {status:400, code:"OWNER_REQUIRED"});
      const saved = await staffRepo.update(tenantId, {id:current.id, status:"inactive"} as any, current.version, trx);
      const closed = await shiftRepo.closeInactive(tenantId, [saved], trx);
      for (const session of (await sessionService.getActiveSessions(tenantId)).filter(session => session.userId === current.id)) {
        await sessionService.revokeSession(tenantId, session.sessionId);
      }
      Database.getInstance().afterCommit(() => realtimeService.broadcastSyncUpdate(tenantId, "staff"));
      return closed;
    });
    res.json({success:true, message:"Staff deleted successfully.", closedShifts});
  } catch (error: any) {
    handleApiError(res, error);
  }
});

// ============================================================================
// REST ENDPOINTS: ORDERS
// ============================================================================
router.get("/orders", authMiddleware, async (req, res) => {
  const tenantId = (req as any).tenantId;
  try {
    const data = await orderRepo.getAll(tenantId);
    const session=(req as any).session;
    res.json({ success: true, data: publicState({orders:data},session.role,session.permissions,session.userId).orders });
  } catch (error: any) {
    handleApiError(res, error);
  }
});

router.get("/orders/:id", authMiddleware, async (req, res) => {
  const tenantId = (req as any).tenantId;
  try {
    const item = await orderRepo.getById(tenantId, req.params.id);
    if (!item) {
      return res.status(404).json({ success: false, error: "NOT_FOUND", message: "Order not found." });
    }
    const session=(req as any).session;
    if(!publicState({orders:[item]},session.role,session.permissions,session.userId).orders.length) return res.status(404).json({success:false,error:"NOT_FOUND"});
    res.json({ success: true, data: item });
  } catch (error: any) {
    handleApiError(res, error);
  }
});

router.post("/orders", authMiddleware, requirePermission("billing", "orders"), idempotencyMiddleware, async (req, res) => {
  const tenantId = (req as any).tenantId;
  const sub = (req as any).subscription;
  const user = (req as any).user;
  const session = (req as any).session;

  if (Database.getInstance().isDatabaseStopped()) {
    return res.status(503).json({
      success: false,
      error: "DATABASE_UNAVAILABLE",
      message: "Database is unavailable (database is stopped). Cannot persist order."
    });
  }

  try {
    const userContext = {
      role: session?.role || user?.role,
      permissions: user?.permissions,
      staffId: user?.id || session?.userId,
      staffName: user?.name || session?.name
    };

    const result = await financialTransactionService.executeOrderPlacement(tenantId, req.body, userContext);

    try {
      realtimeService.broadcastToTenant(tenantId, "order:created", { entityId: result.order.id, slice: "orders" });
      if (result.payment) {
        realtimeService.broadcastToTenant(tenantId, "payment:success", { entityId: result.payment.id, slice: "payments" });
      }
    } catch {}

    res.json({
      success: true,
      message: "Order placed successfully.",
      data: result.order,
      order: result.order,
      items: result.items,
      payment: result.payment
    });
  } catch (error: any) {
    handleApiError(res, error);
  }
});

// Operational service confirmation never records a payment or changes stock.
router.post('/orders/:id/serve',authMiddleware,requirePermission('orders','billing'),idempotencyMiddleware,async(req,res)=>{
 try {const tenant=(req as any).tenantId,session=(req as any).session;
  const order=await orderRepo.getById(tenant,req.params.id);
  if(!order || !publicState({orders:[order]},session.role,session.permissions,session.userId).orders.length)return res.status(404).json({success:false,error:'NOT_FOUND'});
  if(order.running)return res.status(400).json({success:false,error:'KOT_BATCH_REQUIRED'});
  const data=await operationalAlerts.serve(tenant,req.params.id,req.body.version,session.userId);res.json({success:true,data});}catch(error){handleApiError(res,error);}
});

// Each add-on is a business command; it never creates a separate payable bill.
router.post('/orders/:id/add-items',authMiddleware,requirePermission('orders','billing'),idempotencyMiddleware,async(req,res)=>{
 try {const session=(req as any).session,tenant=(req as any).tenantId;
  const data=await runningOrderService.append(tenant,req.params.id,req.body,{staffId:session.userId,staffName:session.userName,role:session.role,permissions:session.permissions});
  realtimeService.broadcastSyncUpdate(tenant,'orders');res.json({success:true,data});
 }catch(error){handleApiError(res,error);}
});
router.post('/orders/:id/kot/:batchId/status',authMiddleware,requirePermission('orders','billing'),idempotencyMiddleware,async(req,res)=>{
 try {const session=(req as any).session,tenant=(req as any).tenantId;
  const data=await runningOrderService.batch(tenant,req.params.id,req.params.batchId,req.body.status,req.body.version,{staffId:session.userId,staffName:session.userName});
  realtimeService.broadcastSyncUpdate(tenant,'orders');res.json({success:true,data});
 }catch(error){handleApiError(res,error);}
});

// Dedicated Payment Endpoint: Validates and atomically commits order payment
router.post("/orders/:id/pay", authMiddleware, requirePermission("billing"), (req,res,next)=>req.body.managerPin?discountApprovalLimiter(req,res,next):next(), idempotencyMiddleware, async (req, res) => {
  const tenantId = (req as any).tenantId;
  const user = (req as any).user;
  const session = (req as any).session;
  const orderId = req.params.id;

  try {
    const { amount, paymentMethod = "Cash", transactionReference } = req.body;
    const cashierId = user?.id || session?.userId || (req.body && req.body.cashierId);
    const cashierName = session?.userName || user?.name || "Cashier";

    const runningBill=await orderRepo.getById(tenantId,orderId);
    const { order, payment } = runningBill?.running ? await runningOrderService.settle(tenantId,orderId,req.body,{staffId:cashierId,staffName:cashierName,role:session.role,permissions:session.permissions}) : await financialTransactionService.executeOrderPayment(
      tenantId,
      orderId,
      {
        amount: Number(amount),
        cashReceived:req.body.cashReceived===undefined?undefined:Number(req.body.cashReceived),
        paymentMethod,
        transactionReference,
        cashierId,
        cashierName
      }
    );

    try {
      realtimeService.broadcastToTenant(tenantId, "order:updated", { entityId: order.id, slice: "orders" });
      realtimeService.broadcastToTenant(tenantId, "payment:success", { entityId: payment.id, slice: "payments" });
    } catch {}

    res.json({
      success: true,
      message: `Payment of ₹${payment.amount} recorded successfully.`,
      order,
      payment
    });
  } catch (error: any) {
    handleApiError(res, error);
  }
});

router.post("/orders/bulk",authMiddleware,requireRole("Owner"),(_req,res)=>res.status(400).json({success:false,error:"BUSINESS_COMMAND_REQUIRED"}));

router.put("/orders/:id",authMiddleware,requirePermission("orders","billing"),idempotencyMiddleware,async(req,res)=>{
  try {
    const tenantId=(req as any).tenantId;
    if(req.body.status==="Cancelled" && !["Owner","Manager"].includes((req as any).session.role)) return res.status(403).json({success:false,error:"FORBIDDEN"});
    const existing=await orderRepo.getById(tenantId,req.params.id);
    if(!existing) return res.status(404).json({success:false,error:"NOT_FOUND"});
    if(existing.running)return res.status(400).json({success:false,error:"KOT_BATCH_REQUIRED",message:"Update the selected KOT batch."});
    if(existing.paidAt || ["Completed","Cancelled"].includes(existing.status)) return res.status(400).json({success:false,error:"ORDER_SEALED"});
    const allowed=Object.keys(req.body).every(k=>["status","version","tenantId","branchId","deviceId","updatedAt"].includes(k));
    if(!allowed || !["Preparing","Ready"].includes(req.body.status)) return res.status(400).json({success:false,error:"BUSINESS_COMMAND_REQUIRED",message:"Use the payment or cancellation command for financial changes."});
    if(existing.status==="Ready" && req.body.status==="Preparing") return res.status(400).json({success:false,error:"INVALID_STATUS_TRANSITION"});
    const data=await orderRepo.update(tenantId,{id:existing.id,status:req.body.status} as any,req.body.version);
    realtimeService.broadcastSyncUpdate(tenantId,"orders");res.json({success:true,data});
  } catch(error) {handleApiError(res,error);}
});

router.delete("/orders/:id", authMiddleware, requireRole("Owner", "Manager"), async (req, res) => {
  const tenantId = (req as any).tenantId;
  const session = (req as any).session;
  const user = (req as any).user;
  const orderId = req.params.id;

  try {
    // 1. Verify existence of the order in the current tenant boundary
    const order = await orderRepo.getById(tenantId, orderId);
    if (!order) {
      return res.status(404).json({
        success: false,
        error: "NOT_FOUND",
        message: `Order '${orderId}' not found.`
      });
    }

    // 2. Prevent redundant cancellation
    if (order.status === "Cancelled") {
      return res.status(400).json({
        success: false,
        error: "ORDER_ALREADY_CANCELLED",
        message: `Order #${order.orderNumber} is already cancelled.`
      });
    }

    // 3. Extract cancellation metadata
    const reason =
      req.body?.reason ||
      req.body?.cancellationReason ||
      req.query?.reason ||
      "Order voided and cancelled via DELETE /api/orders endpoint";
    const cancelledBy =
      session?.name ||
      user?.name ||
      req.body?.cancelledBy ||
      "Manager";

    // 4. Authoritatively execute order cancellation:
    // Transitions status to 'Cancelled', restocks inventory (with unit conversion),
    // refunds payments, logs audit trail, and preserves fiscal record.
    const cancelledOrder = await financialTransactionService.executeOrderCancellation(
      tenantId,
      orderId,
      {
        cancelledBy,
        reason: String(reason).trim(),
        expectedVersion: req.body?.version,stockRecovery:req.body?.stockRecovery,refundConfirmed:req.body?.refundConfirmed===true,staffId:(req as any).session.userId
      }
    );

    try {
      realtimeService.broadcastToTenant(tenantId, "order:updated", { entityId: orderId, slice: "orders" });
      realtimeService.broadcastToTenant(tenantId, "inventory:updated", { slice: "ingredients" });
    } catch {}

    res.json({
      success: true,
      message: `Order #${cancelledOrder.orderNumber} successfully voided and cancelled. Raw materials restocked to inventory and audit entry recorded.`,
      data: cancelledOrder
    });
  } catch (error: any) {
    handleApiError(res, error);
  }
});

// ============================================================================
// REST ENDPOINTS: CUSTOMERS
// ============================================================================
router.get("/customers", authMiddleware, requirePermission("billing","reports"), async (req, res) => {
  const tenantId = (req as any).tenantId;
  try {
    const data = ((await customerRepo.getAll(tenantId)) || []).map(c=>customerView(c,(req as any).subscription));
    res.json({ success: true, data });
  } catch (error: any) {
    handleApiError(res, error);
  }
});

router.get("/customers/:id/history", authMiddleware, requirePermission("billing","reports"), async (req, res) => {
  try {
    const tenantId = (req as any).tenantId;
    if (!await customerRepo.getById(tenantId, req.params.id)) {
      return res.status(404).json({ success: false, error: "NOT_FOUND" });
    }
    const orders = (await orderRepo.getAll(tenantId) || [])
      .filter(order => order.customerId === req.params.id && order.status === "Completed" &&
        (!!order.paidAt || ["Cash", "UPI"].includes(order.paymentMethod || "")))
      .sort((a, b) => Date.parse(b.paidAt || b.date) - Date.parse(a.paidAt || a.date));
    res.json({ success: true, data: orders });
  } catch (error: any) { handleApiError(res, error); }
});

router.get("/customers/:id", authMiddleware, requirePermission("billing","reports"), async (req, res) => {
  const tenantId = (req as any).tenantId;
  try {
    const item = await customerRepo.getById(tenantId, req.params.id);
    if (!item) {
      return res.status(404).json({ success: false, error: "NOT_FOUND", message: "Customer not found." });
    }
    res.json({ success: true, data: customerView(item,(req as any).subscription) });
  } catch (error: any) {
    handleApiError(res, error);
  }
});

router.post("/customers", authMiddleware, requirePermission("billing","reports"), idempotencyMiddleware, async (req, res) => {
  const tenantId = (req as any).tenantId;
  try {
    if(req.body.tenant_id && req.body.tenant_id!==tenantId) return res.status(403).json({success:false,error:"CROSS_TENANT_VIOLATION"});
    const profile=customerProfile(req.body);
    await customerRepo.add(tenantId, profile);
    const savedCustomer = await customerRepo.getById(tenantId, req.body.id);
    try {
      realtimeService.broadcastToTenant(tenantId, "customer:updated", { entityId: req.body.id, slice: "customers" });
    } catch {}
    res.json({ success: true, message: "Customer profile added.", data: customerView(savedCustomer,(req as any).subscription) });
  } catch (error: any) {
    handleApiError(res, error);
  }
});

router.post("/customers/bulk", authMiddleware, idempotencyMiddleware, async (req, res) => {
  const tenantId = (req as any).tenantId;
  try {
    return res.status(400).json({success:false,error:"EXPLICIT_CUSTOMER_COMMAND_REQUIRED"});
    try {
      realtimeService.broadcastSyncUpdate(tenantId, "customers");
    } catch {}
    res.json({ success: true, message: "Customers synchronized successfully.", data: req.body });
  } catch (error: any) {
    handleApiError(res, error);
  }
});

router.post("/customers/:id/points",authMiddleware,requireRole("Owner","Manager"),idempotencyMiddleware,async(req,res)=>{
  try {
    const tenantId=(req as any).tenantId;
    const customer=await customerRepo.getById(tenantId,req.params.id);if(!customer) return res.status(404).json({success:false,error:"NOT_FOUND"});
    const delta=req.body.delta;
    if(!Number.isInteger(delta) || Math.abs(delta)>10000 || !req.body.reason?.trim()) return res.status(400).json({success:false,error:"INVALID_POINTS_ADJUSTMENT"});
    if(customer.loyaltyPoints+delta<0) return res.status(400).json({success:false,error:"INSUFFICIENT_POINTS"});
    const data=await customerRepo.update(tenantId,{...customer,loyaltyPoints:customer.loyaltyPoints+delta},req.body.version);
    await auditLogService.log(tenantId,"LOYALTY_ADJUSTED",(req as any).session.userName,req.body.reason,{customerId:customer.id,delta});
    res.json({success:true,data});
  } catch(error) {handleApiError(res,error);}
});

router.put("/customers/:id", authMiddleware, requirePermission("billing","reports"), idempotencyMiddleware, async (req, res) => {
  const tenantId = (req as any).tenantId;
  try {
    const existing=await customerRepo.getById(tenantId,req.params.id);
    if(!existing) return res.status(404).json({success:false,error:"NOT_FOUND"});
    const profile=customerProfile({...req.body,id:req.params.id},existing);
    const updatedCustomer = await customerRepo.update(tenantId, profile, req.body.version);
    try {
      realtimeService.broadcastToTenant(tenantId, "customer:updated", { entityId: req.params.id, slice: "customers" });
    } catch {}
    res.json({ success: true, message: "Customer profile updated.", data: customerView(updatedCustomer,(req as any).subscription) });
  } catch (error: any) {
    handleApiError(res, error);
  }
});

router.delete("/customers/:id", authMiddleware, requireRole("Owner"), async (req, res) => {
  const tenantId = (req as any).tenantId;
  try {
    await customerRepo.delete(tenantId, req.params.id);
    res.json({ success: true, message: "Customer profile deleted." });
  } catch (error: any) {
    handleApiError(res, error);
  }
});

// ============================================================================
// REST ENDPOINTS: SHIFTS
// ============================================================================
router.get("/shifts", authMiddleware, async (req, res) => {
  const tenantId = (req as any).tenantId;
  try {
    const shifts = await shiftRepo.getDutyLogs(tenantId, await staffRepo.getAll(tenantId) || []);
    const {role, userId} = (req as any).session;
    res.json({success:true, data:publicState({shifts}, role, [], userId).shifts});
  } catch (error: any) {
    handleApiError(res, error);
  }
});

router.post("/shifts", authMiddleware, idempotencyMiddleware, async (req, res) => {
  const tenantId = (req as any).tenantId;
  try {
    const session=(req as any).session;
    if(req.body.staffId!==session.userId && !["Owner","Manager"].includes(session.role)) return res.status(403).json({success:false,error:"FORBIDDEN"});
    if(typeof req.body.id !== "string" || !req.body.id.trim() || req.body.status!=="Active") return res.status(400).json({success:false,error:"INVALID_SHIFT"});
    finiteAmount(req.body.openingCash ?? 0,"Opening cash");
    if(!isCurrency(req.body.openingCash??0))return res.status(400).json({success:false,error:"INVALID_CASH_AMOUNT"});
    const savedShift = await Database.getInstance().runTransaction(tenantId, async trx => {
      const member = await staffRepo.getById(tenantId, req.body.staffId);
      if (!member || !isActiveStaff(member)) throw Object.assign(new Error("Staff member is inactive."), {status:409, code:"STAFF_INACTIVE"});
      const shifts = await shiftRepo.getAll(tenantId) || [];
      const same = shifts.find(s => s.id === req.body.id);
      if (same && same.staffId === member.id) return same;
      const active = shifts.find(s => s.staffId === member.id && s.status === "Active" && !s.endTime);
      if (active) {
        throw Object.assign(new Error("This staff member already has an active duty shift. Close it before starting another."), {status:409, code:"ACTIVE_SHIFT_EXISTS", shift:active});
      }
      const now = Date.now();
      const startTime = new Date(now).toISOString();
      const recorded = Date.parse(req.body.startTime);
      const superseding = shifts.find(s => s.staffId === member.id && s.endTime
        && Number.isFinite(recorded) && Date.parse(s.endTime) > Math.min(recorded, now));
      if (superseding) throw Object.assign(new Error("This clock-in predates a completed shift."), {code:"SHIFT_START_SUPERSEDED", shift:superseding});
      const schedules = await Database.getInstance().getObject<Record<string, DutySchedule>>(tenantId, "duty_schedules");
      await shiftRepo.add(tenantId, {
        id: req.body.id, staffId: member.id, staffName: member.name, role: member.role,
        status: "Active", startTime, openingCash: req.body.openingCash ?? 0,
        ...scheduledDuty(startTime, schedules?.[member.id]),
      }, trx);
      Database.getInstance().afterCommit(() => realtimeService.broadcastSyncUpdate(tenantId, "shifts"));
      return shiftRepo.getById(tenantId, req.body.id);
    });
    res.json({success:true, data:savedShift});
  } catch (error: any) {
    if (["STAFF_INACTIVE", "ACTIVE_SHIFT_EXISTS", "SHIFT_START_SUPERSEDED"].includes(error.code)) {
      return res.status(409).json({success:false, error:error.code, message:error.message, shift:error.shift});
    }
    handleApiError(res, error);
  }
});

router.post("/shifts/:id/end", authMiddleware, async (req, res) => {
  const {tenantId, session} = req as any;
  try {
    const shift = await Database.getInstance().runTransaction(tenantId, async trx => {
      const current = await shiftRepo.getById(tenantId, req.params.id);
      if (!current) throw Object.assign(new Error("Shift not found."), {status:404, code:"SHIFT_NOT_FOUND"});
      if (current.staffId !== session.userId && !["Owner", "Manager"].includes(session.role)) throw Object.assign(new Error("Forbidden."), {status:403});
      if (current.status === "Completed" && current.endTime) return current;
      if (current.status !== "Active") throw Object.assign(new Error("Use Edit Duty Log to supply the missing end time."), {status:400});
      if (current.role === "Cashier" || (current.staffId === session.userId && session.role === "Cashier")) throw Object.assign(new Error("Submit the drawer cash count to end this shift."), {status:400});
      const closed = await shiftRepo.update(tenantId, {...current, status:"Completed", endTime:current.endTime || new Date(Math.max(Date.now(), Date.parse(current.startTime) || 0)).toISOString()}, undefined, trx);
      Database.getInstance().afterCommit(() => realtimeService.broadcastSyncUpdate(tenantId, "shifts"));
      return closed;
    });
    res.json({success:true, shift});
  } catch (error) { handleApiError(res, error); }
});

router.get("/duty-schedules", authMiddleware, requireRole("Owner"), async (req, res) => {
  try {
    const schedules = await Database.getInstance().getObject<Record<string, DutySchedule>>((req as any).tenantId, "duty_schedules");
    res.json({success: true, data: schedules || {}});
  } catch (error) { handleApiError(res, error); }
});

router.put("/duty-schedules/:staffId", authMiddleware, requireRole("Owner"), async (req, res) => {
  const {tenantId} = req as any;
  const {staffId} = req.params;
  const {schedule} = req.body;
  if (schedule !== null && !validDutySchedule(schedule)) {
    return res.status(400).json({success: false, message: "Enter different scheduled start and end times, or clear both."});
  }
  const db = Database.getInstance();
  try {
    await db.runTransaction(tenantId, async () => {
      const member = await staffRepo.getById(tenantId, staffId);
      if (!member || !isActiveStaff(member)) throw Object.assign(new Error("Active staff member not found."), {status:404});
      const schedules = new Map(Object.entries(await db.getObject<Record<string, DutySchedule>>(tenantId, "duty_schedules") || {}));
      if (schedule === null) schedules.delete(staffId);
      else schedules.set(staffId, {start: schedule.start, end: schedule.end});
      await db.saveObject(tenantId, "duty_schedules", Object.fromEntries(schedules));
    });
    res.json({success: true, data: schedule});
  } catch (error) { handleApiError(res, error); }
});

router.patch("/shifts/:id/attendance", authMiddleware, requireRole("Owner"), async (req, res) => {
  const {tenantId, session} = req as any;
  const {startTime, endTime, scheduledStartTime, scheduledEndTime, version, reason} = req.body;
  const start = Date.parse(startTime), end = Date.parse(endTime);
  const plannedStart = Date.parse(scheduledStartTime), plannedEnd = Date.parse(scheduledEndTime);
  const hasSchedule = scheduledStartTime != null || scheduledEndTime != null;
  const now = Date.now();
  if (!Number.isInteger(version) || typeof reason !== "string" || !reason.trim() || reason.length > 500
    || typeof startTime !== "string" || !Number.isFinite(start) || start > now
    || (endTime !== null && (typeof endTime !== "string" || !(end >= start && end <= now)))
    || (hasSchedule && (typeof scheduledStartTime !== "string" || typeof scheduledEndTime !== "string" || !(plannedEnd > plannedStart)))) {
    return res.status(400).json({success:false, message:"Enter valid duty times, a complete schedule if applicable, and a reason. Actual times cannot be in the future."});
  }
  const db = Database.getInstance();
  try {
    const shift = await db.runTransaction(tenantId, async trx => {
      const shifts = await shiftRepo.getAll(tenantId) || [];
      const current = shifts.find(shift => shift.id === req.params.id);
      if (!current) throw Object.assign(new Error("Duty log not found."), {status:404});
      const startChanged = start !== Date.parse(current.startTime);
      const endChanged = endTime === null ? Boolean(current.endTime) : end !== Date.parse(current.endTime || "");
      if (!endTime && current.status === "Completed") throw Object.assign(new Error("Enter an end time for a closed duty log."), {status:400});
      if ((startChanged || endChanged) && shifts.some(other => other.id !== current.id && other.staffId === current.staffId
        && start < (other.endTime ? Date.parse(other.endTime) : other.status === "Active" ? Infinity : -Infinity)
        && Date.parse(other.startTime) < (endTime ? end : Infinity))) {
        throw Object.assign(new Error("These times overlap another duty log for this staff member."), {status:409});
      }
      const updated = await shiftRepo.update(tenantId, {
        ...current, startTime: new Date(start).toISOString(), endTime: endTime ? new Date(end).toISOString() : undefined,
        status: endTime ? "Completed" : "Active",
        scheduledStartTime: hasSchedule ? new Date(plannedStart).toISOString() : null,
        scheduledEndTime: hasSchedule ? new Date(plannedEnd).toISOString() : null,
        ...(current.role === "Cashier" && startChanged ? {cashLedgerStartTime: current.cashLedgerStartTime || current.startTime} : {}),
      }, version, trx);
      await auditLogService.log(tenantId, "DUTY_LOG_CORRECTED", session.userName, reason.trim(), {
        shiftId: current.id, staffId: current.staffId, editedBy: session.userId,
        before: {startTime: current.startTime, endTime: current.endTime, scheduledStartTime: current.scheduledStartTime, scheduledEndTime: current.scheduledEndTime},
        after: {startTime: updated.startTime, endTime: updated.endTime, scheduledStartTime: updated.scheduledStartTime, scheduledEndTime: updated.scheduledEndTime},
      });
      db.afterCommit(() => realtimeService.broadcastSyncUpdate(tenantId, "shifts"));
      return updated;
    });
    res.json({success:true, shift});
  } catch (error) { handleApiError(res, error); }
});

router.post("/shifts/bulk",authMiddleware,(_req,res)=>res.status(400).json({success:false,error:"BUSINESS_COMMAND_REQUIRED"}));
router.put("/shifts/:id",authMiddleware,(_req,res)=>res.status(400).json({success:false,error:"USE_BLIND_SHIFT_CLOSE"}));
router.delete("/shifts/:id",authMiddleware,(_req,res)=>res.status(400).json({success:false,error:"SHIFT_LEDGER_IMMUTABLE"}));

// ============================================================================
// OFFLINE SYNC ENGINE ENDPOINT: /sync/outbox
// 1. Validates tenant and branch (authMiddleware + branch extraction)
// 2. Enforces idempotency key (idempotencyMiddleware)
// 3. Performs transactional write via Database.runTransaction
// 4. Returns canonical entity and optimistic version
// 5. Broadcasts realtime sync event
// ============================================================================
// Reuse the real command routes so an offline envelope cannot bypass their
// permissions, validation, payment ledger or manager approval.
router.post("/sync/outbox",authMiddleware,(req,res,next)=>{
  const {operationId,entityType,entityId,operationType,payload}=req.body;
  if(!operationId || typeof entityId!=="string" || !payload || typeof payload!=="object" || !["CREATE","UPDATE","DELETE"].includes(operationType)) return res.status(422).json({success:false,error:"VALIDATION_ERROR"});
  const tenantId=(req as any).tenantId;
  if((payload.tenantId && payload.tenantId!==tenantId) || (payload.tenant_id && payload.tenant_id!==tenantId)) return res.status(403).json({success:false,error:"CROSS_TENANT_VIOLATION"});
  const paths:any={order:"orders",customer:"customers",shift:"shifts",purchase:"purchases",ingredient:"ingredients"};
  let path=paths[entityType],method=operationType==="CREATE"?"POST":operationType==="DELETE"?"DELETE":"PUT";
  if(entityType==="payment") {path=`orders/${encodeURIComponent(entityId)}/pay`;method="POST";}
  else if(path && operationType!=="CREATE") path+=`/${encodeURIComponent(entityId)}`;
  if(!path || (entityType==="payment" && operationType==="DELETE")) return res.status(422).json({success:false,error:"UNSUPPORTED_OPERATION"});
  req.headers["idempotency-key"]=String(req.headers["idempotency-key"] || req.body.idempotencyKey || operationId);
  req.url=`/${path}`;req.originalUrl=`/api/${path}`;req.method=method;req.body={...payload,id:entityId};
  const originalJson=res.json;
  res.json=function(body:any) {
    if(body.success) body={...body,status:"SYNCED",operationId,tenantId,branchId:"main",deviceId:req.headers["x-device-id"],idempotencyKey:req.headers["idempotency-key"],canonicalData:body.data || body.order};
    return originalJson.call(this,body);
  };
  const target=["purchase","ingredient"].includes(entityType)?inventoryRouter:router;
  (target as any).handle(req,res,next);
});

// ============================================================================
// SECURITY, FRAUD PREVENTION & AUDIT CONTROL ENDPOINTS
// ============================================================================

// Verify Manager/Owner PIN for Privileged Operations
router.post("/pos/verify-pin", authMiddleware, rateLimit({windowMs:15*60*1000,limit:20,standardHeaders:true,legacyHeaders:false}), async (req, res) => {
  const tenantId = (req as any).tenantId;
  const { pin, requiredPermission } = req.body;
  if (!pin) {
    return res.status(400).json({ success: false, error: "PIN is required" });
  }

  try {
    const staffList = (await staffRepo.getAll(tenantId)) || [];
    const matchingStaff = await findStaffByPinConstantTime(staffList, pin);

    if (!matchingStaff) {
      return res.status(401).json({ success: false, error: "INVALID_PIN", message: "Invalid Manager/Owner PIN code entered." });
    }

    const isOwnerOrManager = matchingStaff.role === "Owner" || matchingStaff.role === "Manager";
    const hasPermission = requiredPermission ? matchingStaff.permissions?.includes(requiredPermission) : true;

    if (!isOwnerOrManager && !hasPermission) {
      return res.status(403).json({ success: false, error: "INSUFFICIENT_PERMISSIONS", message: "This PIN does not have authorization for this privilege." });
    }

    res.json({
      success: true,
      staff: {
        id: matchingStaff.id,
        name: matchingStaff.name,
        role: matchingStaff.role,
        permissions: matchingStaff.permissions
      }
    });
  } catch (error: any) {
    handleApiError(res, error);
  }
});

router.get('/orders/:id/cancellation-stock',authMiddleware,requireRole('Owner','Manager'),async(req,res)=>{
 try {
  const tenant=(req as any).tenantId,order=await orderRepo.getById(tenant,req.params.id);if(!order)return res.status(404).json({success:false});
  const state=await inventoryAccounting(tenant),ingredients=await ingredientRepo.getAll(tenant)||[],movements=await financialTransactionService.getInventoryMovementRepo().getAll(tenant)||[];
  const rows=new Map<string,any>();
  for(const movement of movements.filter(m=>m.referenceId===order.id&&m.movementType==='SALE_DEDUCTION')){
   const ingredient=ingredients.find(i=>i.id===movement.ingredientId),issue=state.issues[movement.id];
   const row=rows.get(movement.ingredientId)||{ingredientId:movement.ingredientId,name:ingredient?.name||movement.ingredientId,unit:issue?.unit||ingredient?.unit||'',issued:0,costBasisKnown:true};
   row.issued=quantity(row.issued-movement.quantityDelta);row.costBasisKnown&&=Boolean(issue);rows.set(movement.ingredientId,row);
  }
  const prepared=order.running?order.running.batches.some(b=>b.status!=='Pending'):order.status!=='Pending';
  res.json({success:true,data:{version:order.version,prepared,ingredients:[...rows.values()]}});
 }catch(e){handleApiError(res,e);}
});

// Problem 1: Order Cancellation with Manager PIN & Required Reason
router.post("/orders/:id/cancel", authMiddleware, requireRole("Owner", "Manager"), idempotencyMiddleware, async (req, res) => {
  const tenantId = (req as any).tenantId;
  const orderId = req.params.id;
  const { managerPin, reason, staffName = "Staff" } = req.body;

  if (!reason || !reason.trim()) {
    return res.status(400).json({ success: false, error: "REASON_REQUIRED", message: "Cancellation reason is mandatory and cannot be left empty." });
  }

  if (!managerPin) {
    return res.status(401).json({ success: false, error: "PIN_REQUIRED", message: "Manager/Owner PIN code is required to authorize order cancellation." });
  }

  try {
    const staffList = (await staffRepo.getAll(tenantId)) || [];
    const authorizedStaff = staffList.filter((s) => s.role === "Owner" || s.role === "Manager" || s.permissions?.includes("cancel_order" as any));
    const manager = await findStaffByPinConstantTime(authorizedStaff, managerPin);

    if (!manager) {
      return res.status(403).json({ success: false, error: "UNAUTHORIZED_PIN", message: "Invalid Manager PIN or insufficient authorization for order cancellation." });
    }

    const targetOrder = await financialTransactionService.executeOrderCancellation(
      tenantId,
      orderId,
      {
        cancelledBy: manager.name,
        reason: reason.trim(),expectedVersion:req.body.version,stockRecovery:req.body.stockRecovery,refundConfirmed:req.body.refundConfirmed===true,staffId:(req as any).session.userId
      }
    );

    try {
      realtimeService.broadcastToTenant(tenantId, "order:updated", { entityId: targetOrder.id, slice: "orders" });
      realtimeService.broadcastToTenant(tenantId, "inventory:updated", { slice: "ingredients" });
    } catch {}

    res.json({
      success: true,
      message: `Order #${targetOrder.orderNumber} successfully cancelled. Audit entry recorded and stock returned.`,
      order: targetOrder
    });
  } catch (error: any) {
    handleApiError(res, error);
  }
});

// Problem 2: Audit Discount Application & Custom Price Edits with Robust Validation
router.post("/orders/audit-discount", authMiddleware, discountApprovalLimiter, idempotencyMiddleware, async (req, res) => {
  const tenantId = (req as any).tenantId;
  const { orderId, originalAmount, discountAmount, finalAmount, managerPin, reason = "Custom Discount" } = req.body;

  // 1. Validate Manager PIN presence
  if (!managerPin || typeof managerPin !== "string" || managerPin.trim().length === 0) {
    return res.status(401).json({ success: false, error: "PIN_REQUIRED", message: "Owner/Manager PIN is required to authorize discounts." });
  }

  // 2. Validate original amount
  const numOrig = Number(originalAmount);
  if (isNaN(numOrig) || !isFinite(numOrig) || numOrig <= 0) {
    return res.status(400).json({
      success: false,
      error: "INVALID_ORIGINAL_AMOUNT",
      message: "Original order amount must be a positive finite number."
    });
  }

  // 3. Validate discount amount
  const numDiscount = Number(discountAmount);
  if (isNaN(numDiscount) || !isFinite(numDiscount) || numDiscount <= 0) {
    return res.status(400).json({
      success: false,
      error: "INVALID_DISCOUNT_AMOUNT",
      message: "Discount amount must be a positive finite number greater than 0."
    });
  }

  // 4. Ceiling check: discount cannot exceed original order amount
  if (numDiscount > numOrig) {
    return res.status(400).json({
      success: false,
      error: "DISCOUNT_EXCEEDS_TOTAL",
      message: `Discount amount (₹${numDiscount}) cannot exceed original order amount (₹${numOrig}).`
    });
  }

  // 5. Final amount calculation check (if supplied by client)
  const expectedFinal = Number((numOrig - numDiscount).toFixed(2));
  if (finalAmount !== undefined && finalAmount !== null) {
    const numFinal = Number(finalAmount);
    if (isNaN(numFinal) || Math.abs(numFinal - expectedFinal) > 0.05) {
      return res.status(400).json({
        success: false,
        error: "INVALID_FINAL_AMOUNT",
        message: `Final amount (₹${numFinal}) does not match original minus discount (₹${expectedFinal}).`
      });
    }
  }

  // 6. Mandatory reason check
  const cleanReason = typeof reason === "string" ? reason.trim() : "";
  if (!cleanReason) {
    return res.status(400).json({
      success: false,
      error: "REASON_REQUIRED",
      message: "A valid business reason is mandatory for auditing discount approvals."
    });
  }

  try {
    await Database.getInstance().runTransaction(tenantId,async()=>{
    // 7. Check restaurant maximum discount percentage policy
    const settings = (await settingsRepo.get(tenantId)) || ({} as any);
    if (settings.maxDiscountPercentage !== undefined && settings.maxDiscountPercentage > 0 && settings.maxDiscountPercentage < 100) {
      const maxPolicyDiscount = Number((numOrig * (settings.maxDiscountPercentage / 100)).toFixed(2));
      if (numDiscount > maxPolicyDiscount) {
        return res.status(400).json({
          success: false,
          error: "DISCOUNT_EXCEEDS_MAX_PERCENTAGE",
          message: `Discount (₹${numDiscount}) exceeds restaurant maximum discount policy of ${settings.maxDiscountPercentage}% (₹${maxPolicyDiscount}).`
        });
      }
    }

    // 8. Constant-time Manager/Owner PIN verification
    const staffList = (await staffRepo.getAll(tenantId)) || [];
    const authorizedStaff = staffList.filter((s) => isActiveStaff(s) && (s.role === "Owner" || s.role === "Manager" || s.permissions?.includes("apply_discount" as any)));
    const manager = await findStaffByPinConstantTime(authorizedStaff, managerPin.trim());

    if (!manager) {
      return res.status(403).json({
        success: false,
        error: "UNAUTHORIZED_PIN",
        message: "Invalid Owner/Manager PIN or insufficient privilege to apply discounts."
      });
    }

    // 9. If orderId is provided, validate order lifecycle state and update if active
    let targetOrder: any = null;
    if (orderId && orderId !== "cart" && !String(orderId).startsWith("temp")) {
      targetOrder = await orderRepo.get(tenantId, orderId);
      if (targetOrder) {
        if(targetOrder.running)throw Object.assign(new Error("Apply the running bill discount during settlement."),{status:400});
        await assertKotMutable(tenantId,targetOrder.id);
        if (targetOrder.status === "Cancelled") {
          return res.status(400).json({
            success: false,
            error: "ORDER_CANCELLED",
            message: "Cannot apply discount to a cancelled order."
          });
        }
        if (targetOrder.status === "Completed" && targetOrder.paidAt) {
          return res.status(400).json({
            success: false,
            error: "ORDER_ALREADY_PAID",
            message: "Cannot apply discount to an already paid and completed order."
          });
        }

        if(!isCurrency(numOrig)||!isCurrency(numDiscount)||numOrig!==targetOrder.total)throw Object.assign(new Error('Refresh the bill. Original amount must match the saved unpaid bill.'),{status:409,code:'AMOUNT_CHANGED'});
        if(sumMoney([targetOrder.subtotal,targetOrder.tax,-(targetOrder.discount||0)])!==targetOrder.total)throw Object.assign(new Error('Historical bill totals need reconciliation before another discount.'),{status:409});
        const cumulative=sumMoney([targetOrder.discount||0,numDiscount]);
        const manual=sumMoney([cumulative,-(targetOrder.redeemedPoints||0)]);
        if(settings.maxDiscountPercentage>0 && manual>percentOf(sumMoney([targetOrder.subtotal,targetOrder.tax]),settings.maxDiscountPercentage))throw Object.assign(new Error('Combined discount exceeds the restaurant limit.'),{status:400});
        // Preserve previous manual discounts and loyalty credit in saved totals.
        targetOrder.discount = cumulative;
        targetOrder.total = expectedFinal;
        targetOrder.updated_at = new Date().toISOString();
        await orderRepo.update(tenantId, targetOrder,targetOrder.version);
        try {
          realtimeService.broadcastToTenant(tenantId, "order:updated", { entityId: targetOrder.id, slice: "orders" });
        } catch (e) {}
      } else throw Object.assign(new Error("Bill not found."),{status:404});
    }

    // 10. Audit log recording
    await auditLogService.log(
      tenantId,
      "DISCOUNT_APPLIED",
      manager.name,
      `Discount of INR ${numDiscount.toFixed(2)} applied by ${manager.name} (Original: INR ${numOrig.toFixed(2)} -> Final: INR ${expectedFinal.toFixed(2)}). Reason: "${cleanReason}"`,
      {
        orderId: targetOrder?.id || orderId || "cart",
        originalAmount: numOrig,
        discountAmount: numDiscount,
        finalAmount: expectedFinal,
        reason: cleanReason,
        authorizer: manager.name
      }
    );

    res.json({
      success: true,
      message: "Discount authorization audit recorded successfully.",
      authorizer: manager.name,
      originalAmount: numOrig,
      discountAmount: numDiscount,
      finalAmount: expectedFinal
    });
    });
  } catch (error: any) {
    handleApiError(res, error);
  }
});

// Problem 2: Audit Price Freeze / Menu Price Change
router.post("/menu/audit-price-change", authMiddleware, async (req, res) => {
  const tenantId = (req as any).tenantId;
  const { itemId, itemName, oldPrice, newPrice, managerPin, reason = "Price Update" } = req.body;

  if (!managerPin) {
    return res.status(401).json({ success: false, error: "PIN_REQUIRED", message: "Owner PIN is required to change menu prices." });
  }

  try {
    const staffList = (await staffRepo.getAll(tenantId)) || [];
    const authorizedStaff = staffList.filter((s) => s.role === "Owner" || s.permissions?.includes("edit_prices" as any));
    const owner = await findStaffByPinConstantTime(authorizedStaff, managerPin);

    if (!owner) {
      return res.status(403).json({ success: false, error: "UNAUTHORIZED_PIN", message: "Only Restaurant Owner PIN can modify item prices." });
    }

    await auditLogService.log(
      tenantId,
      "PRICE_CHANGE",
      owner.name,
      `Item price modified for "${itemName}" (ID: ${itemId}) from INR ${oldPrice} to INR ${newPrice} by ${owner.name}. Reason: "${reason}"`,
      { itemId, itemName, oldPrice, newPrice, authorizer: owner.name }
    );

    res.json({ success: true, message: "Price change authorized and audit entry created.", authorizer: owner.name });
  } catch (error: any) {
    handleApiError(res, error);
  }
});

// Problem 3 Solution 2: Cash Drawer Open Audit Log & Alert
router.post("/pos/open-cash-drawer", authMiddleware, requirePermission("billing"), idempotencyMiddleware, async (req, res) => {
  const tenantId = (req as any).tenantId;
  const { staffName = "Cashier", reason } = req.body;

  if (!reason || !reason.trim()) {
    return res.status(400).json({ success: false, error: "REASON_REQUIRED", message: "Reason for opening cash drawer without sale is mandatory." });
  }

  try {
    await auditLogService.log(
      tenantId,
      "CASH_DRAWER_OPENED",
      staffName,
      `Cash drawer popped manually without sale by ${staffName}. Reason: "${reason.trim()}"`,
      { staffName, reason: reason.trim(), timestamp: new Date().toISOString() }
    );

    res.json({ success: true, message: "Cash drawer request recorded. Open the physical drawer manually; no hardware connection is configured." });
  } catch (error: any) {
    handleApiError(res, error);
  }
});

// Problem 3 Solution 1 & 3: Blind Cash Drop & Manager Override for Cash Variance
router.post("/shifts/:id/close-blind", authMiddleware, rateLimit({windowMs:15*60*1000,limit:20,standardHeaders:true,legacyHeaders:false}), idempotencyMiddleware, async (req, res) => {
  const tenantId = (req as any).tenantId;
  const shiftId = req.params.id;
  const { physicalCashCount, managerPin, closingNotes = "" } = req.body;

  if (physicalCashCount === undefined || physicalCashCount === null || isNaN(Number(physicalCashCount))) {
    return res.status(400).json({ success: false, error: "INVALID_CASH_COUNT", message: "Physical cash count is required for blind shift close." });
  }

  try {
    const result = await Database.getInstance().runTransaction(tenantId,async () => {
    const shifts = (await shiftRepo.getAll(tenantId)) || [];
    const activeShift = shifts.find((s) => s.id === shiftId);

    if (!activeShift) {
      return {status:404,body:{ success: false, error: "SHIFT_NOT_FOUND", message: "No active shift found to close." }};
    }

    if(activeShift.staffId!==(req as any).session.userId && !["Owner","Manager"].includes((req as any).session.role)) return {status:403,body:{success:false,error:"FORBIDDEN"}};
    if(activeShift.status!=="Active") return {status:400,body:{success:false,error:"SHIFT_ALREADY_CLOSED"}};
    finiteAmount(Number(physicalCashCount),"Physical cash count");
    // Count settlements received during the shift, including older pending orders.
    const payments = await financialTransactionService.getPaymentRepo().getAll(tenantId);
    const shiftStartTime = Date.parse(activeShift.cashLedgerStartTime || activeShift.startTime);
    const ledger=await settlementLedger(tenantId);
    const shiftCashPayments = payments.filter((p) => {
      const settlementTime = new Date(p.created_at).getTime();
      return settlementTime >= shiftStartTime && p.cashierId===activeShift.staffId && p.paymentMethod === "Cash" && (p.status === "Completed" || (p.status === "Refunded" && Boolean(ledger.refunds[p.id])));
    });

    const totalCashCollected = shiftCashPayments.reduce((sum, p) => sum + p.amount, 0);
    const openingCash = (activeShift as any).openingCash ?? 0; // default initial drawer float
    const refundedCash=sumMoney(Object.values(ledger.refunds).filter(r=>r.method==='Cash'&&r.staffId===activeShift.staffId&&Date.parse(r.at)>=shiftStartTime).map(r=>r.amount));
    const expectedCash = sumMoney([openingCash,totalCashCollected,-refundedCash]);
    const physicalCount = Number(physicalCashCount);
    const variance = Number((physicalCount - expectedCash).toFixed(2));

    // If variance exists (> ±0), require Manager PIN override
    let managerName = "";
    if (Math.abs(variance) > 0) {
      if (!managerPin) {
        return {status:200,body:{
          success: false,
          requireManagerOverride: true,
          variance,
          expectedCash,
          physicalCashCount: physicalCount,
          message: `Discrepancy detected! Blind Cash Count (INR ${physicalCount}) differs from Expected Cash (INR ${expectedCash}) by INR ${variance > 0 ? "+" : ""}${variance}. Manager PIN override required.`
        }};
      }

      const staffList = (await staffRepo.getAll(tenantId)) || [];
      const authorizedStaff = staffList.filter((s) => s.status!=="inactive" && s.status!=="suspended" && (s.role === "Owner" || s.role === "Manager" || s.permissions?.includes("close_shift" as any)));
      const manager = await findStaffByPinConstantTime(authorizedStaff, managerPin);

      if (!manager) {
        return {status:403,body:{
          success: false,
          error: "UNAUTHORIZED_PIN",
          message: "Invalid Manager PIN code. Override failed."
        }};
      }
      managerName = manager.name;
    }

    // Finalize shift closure
    activeShift.status = "Completed";
    activeShift.endTime = new Date().toISOString();
    (activeShift as any).openingCash = openingCash;
    (activeShift as any).expectedCash = expectedCash;
    (activeShift as any).physicalCashCount = physicalCount;
    (activeShift as any).variance = variance;
    (activeShift as any).closingNotes = closingNotes;
    if (managerName) {
      (activeShift as any).managerOverrideBy = managerName;
    }

    const closed = await shiftRepo.update(tenantId, activeShift);
    Database.getInstance().afterCommit(() => realtimeService.broadcastSyncUpdate(tenantId, "shifts"));

    // Log Audit Trail Entry
    if (variance !== 0) {
      await auditLogService.log(
        tenantId,
        "SHIFT_VARIANCE_OVERRIDE",
        managerName || activeShift.staffName,
        `Shift close completed for ${activeShift.staffName} with Cash Variance of INR ${variance} (Expected: INR ${expectedCash}, Counted: INR ${physicalCount}). Override authorized by: ${managerName || "System"}`,
        {
          shiftId: activeShift.id,
          staffName: activeShift.staffName,
          openingCash,
          expectedCash,
          physicalCashCount: physicalCount,
          variance,
          managerOverrideBy: managerName,
          notes: closingNotes
        }
      );
    } else {
      await auditLogService.log(
        tenantId,
        "SHIFT_CLOSED",
        activeShift.staffName,
        `Shift close completed cleanly for ${activeShift.staffName}. Cash matched perfectly (INR ${physicalCount}).`,
        { shiftId: activeShift.id, expectedCash, physicalCashCount: physicalCount }
      );
    }

    return {status:200,body:{
      success: true,
      message: `Shift closed successfully! ${variance !== 0 ? `Cash Variance (INR ${variance}) override recorded.` : "Drawer cash balanced perfectly."}`,
      shift: closed,
      expectedCash,
      physicalCashCount: physicalCount,
      variance
    }};
    });
    res.status(result.status).json(result.body);
  } catch (error: any) {
    handleApiError(res, error);
  }
});

export default router;
