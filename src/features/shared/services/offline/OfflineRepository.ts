import {batchProgress,projectAddon,kotReached} from '../../../../../shared/runningOrder';
/**
 * Veggie POS - Tenant-Scoped Offline Repository
 * 
 * Provides transactional, strongly-typed access to IndexedDB stores.
 * Enforces mandatory tenantId, branchId, deviceId, updatedAt, and version on all records.
 */

import { localDb, VeggiePOSLocalDatabase } from "./database";
import {
  OfflineMenuItem,
  OfflineIngredient,
  OfflineRecipe,
  OfflineStaff,
  OfflineOrder,
  OfflineOrderItem,
  OfflineCustomer,
  OfflineShift,
  OfflineSetting,
  OfflineOutboxItem,
  OfflineSyncMetadata,
  OutboxActionType,
  OutboxStatus
} from "./types";
import { getDeviceId, getBranchId } from "./deviceId";

export const PAID_REVIEW = 'Server already paid. Local change saved for review. Do not collect again.';

export class OfflineRepository {
  public db: VeggiePOSLocalDatabase;

  constructor(customDb?: VeggiePOSLocalDatabase) {
    this.db = customDb || localDb;
  }

  /**
   * Enriches an entity with mandatory tenant, branch, device, and audit timestamps.
   */
  private enrichRecord<T extends { id: string; version?: number }>(
    tenantId: string,
    record: T,
    explicitBranchId?: string
  ): T & {
    tenantId: string;
    branchId: string;
    deviceId: string;
    updatedAt: string;
    version: number;
  } {
    if (!tenantId || ((record as any).tenantId && (record as any).tenantId !== tenantId)) throw new Error("Tenant boundary mismatch.");
    const now = new Date().toISOString();
    const {pin,passwordHash,password,managerPin,...safe} = record as any;
    return {
      ...safe,
      tenantId,
      branchId: explicitBranchId || (record as any).branchId || getBranchId(tenantId),
      deviceId: (record as any).deviceId || getDeviceId(),
      updatedAt: (record as any).updatedAt || now,
      version: typeof record.version === "number" ? record.version : 1
    };
  }

  // =========================================================================
  // Menu Items Store
  // =========================================================================
  public async getMenuItems(tenantId: string): Promise<OfflineMenuItem[]> {
    return this.db.menuItems.where("tenantId").equals(tenantId).toArray();
  }

  public async saveMenuItems(tenantId: string, items: any[]): Promise<void> {
    const enriched = items.map((item) => this.enrichRecord(tenantId, item));
    await this.db.transaction("rw", this.db.menuItems, async () => {
      // Clear old tenant items and bulk put fresh state
      await this.db.menuItems.where("tenantId").equals(tenantId).delete();
      await this.db.menuItems.bulkPut(enriched);
    });
  }

  public async putMenuItem(tenantId: string, item: any): Promise<void> {
    const enriched = this.enrichRecord(tenantId, item);
    await this.db.menuItems.put(enriched);
  }

  // =========================================================================
  // Ingredients Store
  // =========================================================================
  public async getIngredients(tenantId: string): Promise<OfflineIngredient[]> {
    return this.db.ingredients.where("tenantId").equals(tenantId).toArray();
  }

  public async saveIngredients(tenantId: string, items: any[]): Promise<void> {
    const enriched = items.map((item) => this.enrichRecord(tenantId, item));
    await this.db.transaction("rw", this.db.ingredients, async () => {
      await this.db.ingredients.where("tenantId").equals(tenantId).delete();
      await this.db.ingredients.bulkPut(enriched);
    });
  }

  public async putIngredient(tenantId: string, item: any): Promise<void> {
    const enriched = this.enrichRecord(tenantId, item);
    await this.db.ingredients.put(enriched);
  }

  // =========================================================================
  // Recipes Store
  // =========================================================================
  public async getRecipes(tenantId: string): Promise<OfflineRecipe[]> {
    return this.db.recipes.where("tenantId").equals(tenantId).toArray();
  }

  public async saveRecipes(tenantId: string, items: any[]): Promise<void> {
    const enriched = items.map((item) => {
      const record = {
        ...item,
        id: item.id || `rec_${item.menuItemId || Math.random().toString(36).substring(2, 9)}`
      };
      return this.enrichRecord(tenantId, record);
    });
    await this.db.transaction("rw", this.db.recipes, async () => {
      await this.db.recipes.where("tenantId").equals(tenantId).delete();
      await this.db.recipes.bulkPut(enriched);
    });
  }

  // =========================================================================
  // Staff Store
  // =========================================================================
  public async getStaff(tenantId: string): Promise<OfflineStaff[]> {
    return this.db.staff.where("tenantId").equals(tenantId).toArray();
  }

  public async saveStaff(tenantId: string, items: any[]): Promise<void> {
    const enriched = items.map((item) => this.enrichRecord(tenantId, item));
    await this.db.transaction("rw", this.db.staff, async () => {
      await this.db.staff.where("tenantId").equals(tenantId).delete();
      await this.db.staff.bulkPut(enriched);
    });
  }

  // =========================================================================
  // Orders & Order Items Stores
  // =========================================================================
  public async getOrders(tenantId: string): Promise<OfflineOrder[]> {
    const [orders,commands]=await Promise.all([this.db.orders.where("tenantId").equals(tenantId).toArray(),this.getAllOutbox(tenantId)]);
    const pending=commands.filter(q=>q.entityType==='order' && !['SYNCED','completed'].includes(q.status))
      .sort((a,b)=>a.clientTimestamp-b.clientTimestamp);
    // Replay outstanding commands over the last server snapshot. Acknowledging
    // Preparing must never undo a later Ready or Served on this terminal.
    return orders.map(order=>pending.filter(q=>q.entityId===order.id).reduce((current:any,q)=>{
      if(current.paidAt && q.operationType!=='KOT_STATUS') return current;
      if(q.endpoint.endsWith('/add-items')) return projectAddon(current,{...q.payload,createdAt:q.createdAt});
      if(['conflict','validation_error'].includes(q.status)) return current;
      if(q.operationType==='SERVE') return {...current,servedAt:q.createdAt};
      if(q.operationType==='KITCHEN') return {...current,status:q.payload.status,version:q.payload.version+1};
      if(q.operationType!=='KOT_STATUS' || !current.running) return current;
      const batches=current.running.batches.map((b:any)=>
        q.endpoint.endsWith('/kot/'+encodeURIComponent(b.id)+'/status') && b.version===q.payload.version
          ? {...b,status:q.payload.status,version:b.version+1} : b);
      return {...current,running:{...current.running,batches},status:current.paidAt?'Completed':batchProgress(batches)};
    },order));
  }

  public async recordKitchen(tenantId:string,id:string,batchId:string|undefined,status:'Preparing'|'Ready'|'Served',version:number) {
    return this.db.transaction('rw',[this.db.orders,this.db.outbox],async()=>{
      const bill:any=(await this.getOrders(tenantId)).find(o=>o.id===id);
      const ticket=batchId ? bill?.running?.batches.find((b:any)=>b.id===batchId) : bill;
      const prior={Preparing:'Pending',Ready:'Preparing',Served:'Ready'}[status];
      if(!ticket || bill.status==='Cancelled' || ticket.servedAt || ticket.status!==prior ||
        (ticket.version || 1)!==version || Boolean(batchId)!==Boolean(bill.running))
        throw new Error('Ticket changed or unavailable. Check the kitchen list before retrying.');
      const path='/api/orders/'+encodeURIComponent(id);
      const serve=status==='Served';
      return this.enqueueOutbox(tenantId,{
        entityType:'order',entityId:id,operationType:batchId?'KOT_STATUS':serve?'SERVE':'KITCHEN',
        endpoint:batchId?path+'/kot/'+encodeURIComponent(batchId)+'/status':serve?path+'/serve':path,
        method:batchId || serve?'POST':'PUT',payload:serve && !batchId?{version}:{status,version}
      });
    });
  }

  private async assertUnpaid(tenantId:string,id:string) {
    const pending=(await this.getAllOutbox(tenantId)).some(q=>q.entityId===id && q.entityType==='payment' && !['SYNCED','completed'].includes(q.status));
    if(pending) throw new Error('Payment already recorded. Check sync before collecting again.');
  }

  public async getOrderItems(tenantId: string, orderId?: string): Promise<OfflineOrderItem[]> {
    if (orderId) {
      return this.db.orderItems
        .where("[tenantId+orderId]")
        .equals([tenantId, orderId])
        .toArray();
    }
    return this.db.orderItems.where("tenantId").equals(tenantId).toArray();
  }

  public async saveOrders(tenantId:string,items:any[],partial=false):Promise<void> {
    await this.db.transaction("rw",[this.db.orders,this.db.orderItems,this.db.outbox],async()=>{
      const queued=(await this.getAllOutbox(tenantId)).filter(q=>!["SYNCED","completed"].includes(q.status) && ["order","payment"].includes(q.entityType));
      const local = await this.db.orders.where("tenantId").equals(tenantId).toArray();
      const previous = new Map(local.map(o => [o.id, o]));
      const merged = new Map<string, any>();
      const byOrder = new Map<string,OfflineOutboxItem[]>();
      for (const q of queued) {
        const list = byOrder.get(q.entityId) || [];
        list.push(q);
        byOrder.set(q.entityId,list);
      }
      for (const old of local) if (partial || byOrder.has(old.id)) merged.set(old.id, old);
      for (const snapshot of items) {
        if (snapshot.tenantId && snapshot.tenantId !== tenantId) throw new Error("Tenant boundary mismatch.");
        const old = previous.get(snapshot.id);
        const paid = snapshot.status === "Completed" && Boolean(snapshot.paidAt);
        if (old?.paidAt && !paid) {
          merged.set(snapshot.id, old);
          continue;
        }
        if (old && (!paid || old.paidAt) && old.version > snapshot.version) {
          merged.set(snapshot.id, old);
          continue;
        }
        const commands = byOrder.get(snapshot.id) || [];
        // Non-batch legacy edits can be optimistic writes to the base row.
        let preserve = false;
        for (const q of commands) {
          if (q.operationType === 'KOT_STATUS' && q.entityType === 'order' && q.method === 'POST') {
            const batch = snapshot.running?.batches?.find((b:any) =>
              q.endpoint === '/api/orders/'+encodeURIComponent(snapshot.id)+'/kot/'+encodeURIComponent(b.id)+'/status');
            if (snapshot.status !== 'Cancelled' && batch && kotReached(batch.status, q.payload?.status)) {
              await this.db.outbox.update([tenantId,q.id] as any, {
                status:'SYNCED', lastError:undefined, updatedAt:new Date().toISOString()
              });
            }
          } else if (paid && (q.entityType === 'payment' || q.endpoint.endsWith('/add-items'))) {
            // A receipt proves settlement, not which terminal collected the money.
            // Keep the original payload and key for explicit financial review.
            if (q.lastError !== PAID_REVIEW) {
              await this.db.outbox.update([tenantId,q.id] as any, {status:'conflict',lastError:PAID_REVIEW});
            }
          } else if (!q.endpoint.endsWith('/add-items')) preserve = true;
        }
        if (paid || !preserve || !old) merged.set(snapshot.id, snapshot);
      }
      if (partial) {
        for (const item of items) await this.putOrder(tenantId,merged.get(item.id));
        return;
      }
      await this.db.orders.where("tenantId").equals(tenantId).delete();
      await this.db.orderItems.where("tenantId").equals(tenantId).delete();
      for (const order of merged.values()) await this.putOrder(tenantId,order);
    });
  }

  public async putOrder(tenantId: string, order: any): Promise<void> {
    const enrichedOrder = this.enrichRecord(tenantId, order);
    const orderItems: OfflineOrderItem[] = [];
    if (Array.isArray(order.items)) {
      order.items.forEach((ci: any, index: number) => {
        const mItem = ci.menuItem || {};
        orderItems.push(
          this.enrichRecord(tenantId, {
            id: ci.id || `oi_${order.id}_${index}`,
            orderId: order.id,
            menuItemId: mItem.id,
            name: mItem.name || "Item",
            quantity: ci.quantity || 1,
            unitPrice: mItem.price || 0,
            subtotal: (mItem.price || 0) * (ci.quantity || 1),
            notes: ci.note,
            version: 1
          })
        );
      });
    }

    await this.db.transaction("rw", [this.db.orders, this.db.orderItems], async () => {
      await this.db.orders.put(enrichedOrder);
      if (orderItems.length > 0) {
        await this.db.orderItems.bulkPut(orderItems);
      }
    });
  }

  // =========================================================================
  // Customers Store
  // =========================================================================
  public async getCustomers(tenantId: string): Promise<OfflineCustomer[]> {
    return this.db.customers.where("tenantId").equals(tenantId).toArray();
  }

  public async saveCustomers(tenantId: string, items: any[]): Promise<void> {
    const enriched = items.map((item) => this.enrichRecord(tenantId, item));
    await this.db.transaction("rw", [this.db.customers, this.db.outbox], async () => {
      const pending = (await this.getAllOutbox(tenantId)).filter(item =>
        item.entityType === "customer" && !["SYNCED", "completed"].includes(item.status));
      const pendingIds = new Set(pending.map(item => item.entityId));
      const local = (await this.getCustomers(tenantId)).filter(item => pendingIds.has(item.id));
      const merged = new Map(enriched.map(item => [item.id, item]));
      for (const item of local) merged.set(item.id, item);
      await this.db.customers.where("tenantId").equals(tenantId).delete();
      await this.db.customers.bulkPut([...merged.values()]);
    });
  }

  public async putCustomer(tenantId: string, customer: any): Promise<void> {
    const enriched = this.enrichRecord(tenantId, customer);
    await this.db.customers.put(enriched);
  }

  // =========================================================================
  // Shifts Store
  // =========================================================================
  public async getShifts(tenantId: string): Promise<OfflineShift[]> {
    return this.db.shifts.where("tenantId").equals(tenantId).toArray();
  }

  public async saveShifts(tenantId: string, items: Omit<OfflineShift, "tenantId" | "updatedAt">[], staff?: {id:string}[]): Promise<void> {
    await this.db.transaction("rw", [this.db.shifts, this.db.outbox], async () => {
      const retained = new Map(items.map(s => [s.id, s]));
      // A poll started before clock-out can return after its confirmation.
      for (const previous of await this.getShifts(tenantId)) {
        const incoming = retained.get(previous.id);
        if (incoming && ((previous.version || 0) > (incoming.version || 0)
          || (previous.status === "Completed" && incoming.status === "Active"))) {
          retained.set(previous.id, previous);
        }
      }
      for (const command of await this.getAllOutbox(tenantId)) {
        if (command.entityType !== "shift" || ["SYNCED", "completed"].includes(command.status)) continue;
        const start = command.payload;
        const same = items.find(s => s.id === command.entityId);
        const obsoleteStart = command.endpoint === "/api/shifts" && (
          same || (staff && !staff.some(s => s.id === start.staffId)) ||
          items.some(s => s.staffId === start.staffId && (s.status === "Active" || Date.parse(s.endTime || "") >= Date.parse(start.startTime)))
        );
        if (same?.status === "Completed" || obsoleteStart) {
          await this.db.outbox.delete([tenantId, command.id] as any);
        } else if (command.endpoint === "/api/shifts" && start.id && !retained.has(start.id)) {
          retained.set(start.id, start);
        }
      }
      await this.db.shifts.where("tenantId").equals(tenantId).delete();
      await this.db.shifts.bulkPut([...retained.values()].map(s => this.enrichRecord(tenantId, s)));
    });
  }

  public async applyShiftClosure(tenantId: string, closed: OfflineShift[], retiredStaffId?: string) {
    await this.db.transaction("rw", [this.db.shifts, this.db.outbox, this.db.staff], async () => {
      const affected = new Set(closed.map(s => s.id));
      if (retiredStaffId) {
        for (const shift of await this.getShifts(tenantId)) {
          if (shift.staffId === retiredStaffId && shift.status === "Active") affected.add(shift.id);
        }
        await this.db.staff.delete([tenantId, retiredStaffId] as any);
      }
      for (const q of await this.getAllOutbox(tenantId)) {
        if (q.entityType !== "shift" || ["SYNCED", "completed"].includes(q.status)) continue;
        if (affected.has(q.entityId) || (retiredStaffId && q.payload?.staffId === retiredStaffId) ||
            (q.endpoint === "/api/shifts" && closed.some(s => s.staffId === q.payload?.staffId && Date.parse(q.payload.startTime) <= Date.parse(s.endTime || "")))) {
          affected.add(q.entityId);
          await this.db.outbox.delete([tenantId, q.id] as any);
        }
      }
      const savedIds = new Set(closed.map(shift => shift.id));
      for (const id of affected) {
        if (savedIds.has(id)) continue;
        const key = [tenantId, id] as any;
        if ((await this.db.shifts.get(key))?.status === "Active") await this.db.shifts.delete(key);
      }
      for (const shift of closed) await this.putShift(tenantId, shift);
    });
    if (typeof window !== "undefined") window.dispatchEvent(new CustomEvent("veggiepos_realtime_event", {detail:{tenantId, entityType:"shift"}}));
  }

  public async putShift(tenantId: string, shift: any): Promise<void> {
    const enriched = this.enrichRecord(tenantId, shift);
    await this.db.transaction("rw", this.db.shifts, async () => {
      const previous = await this.db.shifts.get([tenantId, shift.id] as any);
      if (previous && ((previous.version || 0) > (shift.version || 0)
        || (previous.status === "Completed" && shift.status === "Active"))) return;
      await this.db.shifts.put(enriched);
    });
  }

  // =========================================================================
  // Settings Store
  // =========================================================================
  public async getSettings(tenantId: string): Promise<Record<string, any>> {
    const records = await this.db.settings.where("tenantId").equals(tenantId).toArray();
    const result: Record<string, any> = {};
    for (const rec of records) {
      result[rec.key] = rec.value;
    }
    return result;
  }

  public async saveSettings(tenantId: string, settingsObj: Record<string, any>): Promise<void> {
    const records: OfflineSetting[] = Object.keys(settingsObj).filter(key=>!['managerPin','pin','password','passwordHash','slackWebhookUrl','sentryDsn','emailAlertAddress'].includes(key)).map((key) => {
      return this.enrichRecord(tenantId, {
        id: `${tenantId}_${key}`,
        key,
        value: settingsObj[key],
        version: 1
      });
    });

    await this.db.transaction("rw", this.db.settings, async () => {
      await this.db.settings.where("tenantId").equals(tenantId).delete();
      await this.db.settings.bulkPut(records);
    });
  }

  public async putRecipe(tenantId: string, recipe: any): Promise<void> {
    const enriched = this.enrichRecord(tenantId, recipe);
    await this.db.recipes.put(enriched);
  }

  public async putStaff(tenantId: string, staff: any): Promise<void> {
    const enriched = this.enrichRecord(tenantId, staff);
    await this.db.staff.put(enriched);
  }

  public async putSetting(tenantId: string, key: string, value: any): Promise<void> {
    if (['managerPin','pin','password','passwordHash','slackWebhookUrl','sentryDsn','emailAlertAddress'].includes(key)) throw new Error('Do not store server credentials on the device.');
    const enriched = this.enrichRecord(tenantId, {
      id: `${tenantId}_${key}`,
      key,
      value,
      version: 1
    });
    await this.db.settings.put(enriched);
  }

  // =========================================================================
  // Outbox Store (Durable Offline Queue)
  // Every mutation creates an outbox operation containing:
  // operationId, tenantId, branchId, deviceId, entityType, entityId,
  // operationType, payload, createdAt, retryCount, status.
  // Uses client-generated UUIDs and reuses server idempotency keys.
  // =========================================================================
  public async enqueueOutbox(
    tenantId: string,
    actionOrOptions: OutboxActionType | string | {
      entityType: string;
      entityId: string;
      operationType: string;
      payload: any;
      endpoint: string;
      method: "POST" | "PUT" | "PATCH" | "DELETE";
      idempotencyKey?: string;
      operationId?: string;
      branchId?: string;
      deviceId?: string;
      action?: string;
    },
    endpoint?: string,
    method?: "POST" | "PUT" | "PATCH" | "DELETE",
    payload?: any,
    idempotencyKey?: string
  ): Promise<OfflineOutboxItem> {
    const now = Date.now();
    const isoNow = new Date().toISOString();

    let entityType = "order";
    let entityId = "";
    let operationType = "CREATE";
    let actualPayload = payload;
    let actualEndpoint = endpoint || "/api/orders";
    let actualMethod = method || "POST";
    let actualAction = typeof actionOrOptions === "string" ? actionOrOptions : "CREATE_ORDER";
    let explicitOpId: string | undefined;
    let explicitBranchId: string | undefined;
    let explicitDeviceId: string | undefined;
    let explicitIdempotencyKey: string | undefined = idempotencyKey;

    if (typeof actionOrOptions === "object" && actionOrOptions !== null) {
      entityType = actionOrOptions.entityType;
      entityId = actionOrOptions.entityId;
      operationType = actionOrOptions.operationType;
      actualPayload = actionOrOptions.payload;
      actualEndpoint = actionOrOptions.endpoint;
      actualMethod = actionOrOptions.method;
      actualAction = actionOrOptions.action || `${operationType}_${entityType.toUpperCase()}`;
      explicitOpId = actionOrOptions.operationId;
      explicitBranchId = actionOrOptions.branchId;
      explicitDeviceId = actionOrOptions.deviceId;
      explicitIdempotencyKey = actionOrOptions.idempotencyKey;
    } else {
      // Legacy signature fallback
      actualAction = actionOrOptions as string;
      if (actualAction.includes("ORDER")) entityType = "order";
      else if (actualAction.includes("INVENTORY")) entityType = "inventory";
      else if (actualAction.includes("CUSTOMER")) entityType = "customer";
      else if (actualAction.includes("SHIFT")) entityType = "shift";
      else if (actualAction.includes("PURCHASE")) entityType = "purchase";
      else entityType = "sync";

      entityId = actualPayload?.id || `ent_${now}_${Math.random().toString(36).substring(2, 7)}`;
      operationType = actualMethod === "POST" ? "CREATE" : actualMethod === "DELETE" ? "DELETE" : "UPDATE";
    }

    // Client-generated UUID for the outbox operation
    const operationId = explicitOpId || (
      typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
        ? crypto.randomUUID()
        : `op_${now}_${Math.random().toString(36).substring(2, 9)}`
    );

    // Reuse server idempotency-key system: deterministic key per entity mutation
    const ik = explicitIdempotencyKey || `ik_${operationId}`;

    const outboxItem: OfflineOutboxItem = {
      id: operationId,
      operationId,
      tenantId,
      branchId: explicitBranchId || getBranchId(tenantId),
      deviceId: explicitDeviceId || getDeviceId(),
      entityType,
      entityId: entityId || operationId,
      operationType,
      payload: actualPayload,
      createdAt: isoNow,
      retryCount: 0,
      status: "pending",
      endpoint: actualEndpoint,
      method: actualMethod,
      idempotencyKey: ik,
      nextRetryAt: now,
      clientTimestamp: now,
      action: actualAction,
      updatedAt: isoNow,
      version: 1
    };

    return this.db.transaction("rw", this.db.outbox, async () => {
      // Two commands recorded in the same millisecond must still have an
      // unambiguous FIFO order. Otherwise each can block on the other.
      const previous = await this.getAllOutbox(tenantId);
      outboxItem.clientTimestamp = previous.reduce((next, item) =>
        Math.max(next, (item.clientTimestamp || 0) + 1), now);
      await this.db.outbox.put(outboxItem);
      return outboxItem;
    });
  }

  /**
   * Retrieves pending and retryable failed outbox operations for a tenant.
   * Only returns operations whose exponential backoff delay (nextRetryAt) has expired.
   */
  public async resumeAuthOperations(tenantId:string):Promise<void> {
    await this.db.outbox.where("tenantId").equals(tenantId).and(i=>i.status==="auth_error").modify({status:"pending",nextRetryAt:0,lastError:undefined});
  }
  public async retryOperation(tenantId:string,id:string,payload?:any):Promise<void> {
    const item=await this.db.outbox.get([tenantId,id] as any);if(!item) throw new Error("Operation not found.");
    if (item.status === "SYNCED" || item.status === "completed") throw new Error("Already synchronized operations cannot be retried.");
    if (item.lastError === PAID_REVIEW) throw new Error(PAID_REVIEW);
    const changed = payload !== undefined && JSON.stringify(payload) !== JSON.stringify(item.payload);
    if (changed) {
      // Compatibility recovery for legacy Kitchen "Completed" clears that the
      // server correctly rejects. Revert the command to Ready (not a payment).
      // All other changed commands, especially financial ones, stay blocked.
      const legacyKitchenRepair =
        item.entityType === "order" && item.operationType === "UPDATE" &&
        item.status === "validation_error" && item.payload?.status === "Completed" &&
        item.lastError?.includes("BUSINESS_COMMAND_REQUIRED") &&
        payload?.status === "Ready" && Number.isInteger(payload?.version) &&
        Object.keys(payload).every(k => k === "status" || k === "version");
      if (!legacyKitchenRepair) throw new Error("Changed operation requires server reconciliation before retry.");
      await this.db.outbox.update([tenantId,id] as any,{
        payload, idempotencyKey: `ik_${crypto.randomUUID()}`,
        status:"pending", nextRetryAt:0, lastError:undefined
      });
      return;
    }
    // Identical retries preserve the operationId and server idempotency key.
    await this.db.outbox.update([tenantId,id] as any,{status:"pending",nextRetryAt:0,lastError:undefined});
  }
  public async getPendingOutbox(tenantId: string): Promise<OfflineOutboxItem[]> {
    const now = Date.now();
    const items = await this.db.outbox
      .where("tenantId")
      .equals(tenantId)
      .toArray();

    return items
      .filter((item) => {
        if (item.status === "completed" || item.status === "SYNCED") return false;
        if (item.status === "conflict" || item.status === "auth_error" || item.status === "validation_error") return false;
        // status is "pending", "failed", or "syncing" (recovered after crash/reload)
        if (item.nextRetryAt && item.nextRetryAt > now) {
          return false; // Still within exponential backoff delay
        }
        return true;
      })
      .sort((a, b) => (a.clientTimestamp || 0) - (b.clientTimestamp || 0));
  }

  public async getAllOutbox(tenantId: string): Promise<OfflineOutboxItem[]> {
    return this.db.outbox.where("tenantId").equals(tenantId).toArray();
  }

  public async updateOutboxStatus(
    id: string,
    status: OutboxStatus,
    lastError?: string
  ): Promise<void> {
    const existing = await this.getOutboxItem(id);
    if (!existing) return;

    await this.db.outbox.update([existing.tenantId,id] as any, {
      status,
      lastError,
      updatedAt: new Date().toISOString()
    });
  }

  /**
   * Updates a local entity with the canonical version and attributes returned by the server.
   * Also updates the slice's syncMetadata in IndexedDB.
   */
  public async updateEntityWithCanonical(
    tenantId: string,
    entityType: string,
    entityId: string,
    canonicalData: any
  ): Promise<void> {
    if (!canonicalData || typeof canonicalData !== "object") return;

    try {
      switch (entityType) {
        case "order": {
          const existing = await this.db.orders.get([tenantId,entityId] as any);
          if (existing?.paidAt && (!canonicalData.paidAt || existing.version > canonicalData.version)) break;
          if (existing && existing.version > canonicalData.version && !canonicalData.paidAt) break;
          if (existing) {
            await this.db.orders.update([tenantId,entityId] as any, {
              ...existing,
              ...canonicalData,
              version: canonicalData.version || (existing.version || 1) + 1,
              updatedAt: canonicalData.updated_at || canonicalData.updatedAt || new Date().toISOString()
            });
          } else {
            await this.putOrder(tenantId, canonicalData);
          }
          break;
        }
        case "payment": {
          const existing = await this.db.orders.get([tenantId,entityId] as any);
          if (existing) {
            await this.db.orders.update([tenantId,entityId] as any, {
              ...existing,
              ...canonicalData,
              status: canonicalData.status || existing.status,
              paymentMethod: canonicalData.paymentMethod || existing.paymentMethod,
              paidAt: canonicalData.paidAt || existing.paidAt,
              version: canonicalData.version || (existing.version || 1) + 1,
              updatedAt: canonicalData.updated_at || canonicalData.updatedAt || new Date().toISOString()
            });
          } else {
            await this.putOrder(tenantId, canonicalData);
          }
          break;
        }
        case "customer": {
          const existing = await this.db.customers.get([tenantId,entityId] as any);
          if (existing) {
            await this.db.customers.update([tenantId,entityId] as any, {
              ...existing,
              ...canonicalData,
              version: canonicalData.version || (existing.version || 1) + 1,
              updatedAt: canonicalData.updated_at || canonicalData.updatedAt || new Date().toISOString()
            });
          } else {
            await this.putCustomer(tenantId, canonicalData);
          }
          break;
        }
        case "shift": {
          const existing = await this.db.shifts.get([tenantId,entityId] as any);
          if (existing) {
            await this.db.shifts.update([tenantId,entityId] as any, {
              ...existing,
              ...canonicalData,
              version: canonicalData.version || (existing.version || 1) + 1,
              updatedAt: canonicalData.updated_at || canonicalData.updatedAt || new Date().toISOString()
            });
          } else {
            await this.putShift(tenantId, canonicalData);
          }
          break;
        }
        case "inventory":
        case "ingredient": {
          if (Array.isArray(canonicalData)) {
            await this.saveIngredients(tenantId, canonicalData);
          } else if (canonicalData.id) {
            await this.putIngredient(tenantId, canonicalData);
          }
          break;
        }
        case "menu":
        case "menuItem": {
          if (Array.isArray(canonicalData)) {
            await this.saveMenuItems(tenantId, canonicalData);
          } else if (canonicalData.id) {
            await this.putMenuItem(tenantId, canonicalData);
          }
          break;
        }
        case "recipe": {
          if (Array.isArray(canonicalData)) {
            await this.saveRecipes(tenantId, canonicalData);
          } else if (canonicalData.id) {
            await this.putRecipe(tenantId, canonicalData);
          }
          break;
        }
        case "staff": {
          if (Array.isArray(canonicalData)) {
            await this.saveStaff(tenantId, canonicalData);
          } else if (canonicalData.id) {
            await this.putStaff(tenantId, canonicalData);
          }
          break;
        }
        case "settings": {
          if (canonicalData.key) {
            await this.putSetting(tenantId, canonicalData.key, canonicalData.value);
          }
          break;
        }
        default:
          break;
      }

      // Update syncMetadata for this slice in IndexedDB
      const sliceName = this.resolveSliceName(entityType);
      const canonicalVersion = typeof canonicalData.version === "number" ? canonicalData.version : 1;
      await this.updateSyncMetadata(tenantId, sliceName, {
        serverVersion: canonicalVersion,
        clientVersion: canonicalVersion,
        status: "synced"
      });
    } catch (err) { throw err; }
  }

  private resolveSliceName(entityType: string): string {
    switch (entityType) {
      case "order":
      case "payment":
        return "orders";
      case "inventory":
      case "ingredient":
        return "ingredients";
      case "recipe":
        return "recipes";
      case "customer":
        return "customers";
      case "shift":
        return "shifts";
      case "menu":
      case "menuItem":
        return "menuItems";
      case "staff":
        return "staff";
      case "settings":
        return "settings";
      default:
        return entityType.endsWith("s") ? entityType : `${entityType}s`;
    }
  }

  public async getOutboxItem(id: string): Promise<OfflineOutboxItem | undefined> {
    const rows = await this.db.outbox.where("id").equals(id).toArray();
    if (rows.length > 1) throw new Error("Ambiguous operation: tenant required.");
    return rows[0];
  }

  /**
   * Records a failed outbox mutation with exponential backoff and jitter.
   * Prevents duplicate requests and thundering herds upon reconnection.
   */
  public async recordOutboxFailure(
    id: string,
    lastError: string,
    statusOverride: OutboxStatus = "failed",
    delayMs?: number
  ): Promise<void> {
    const existing = await this.getOutboxItem(id);
    if (!existing || existing.status==='SYNCED' || existing.lastError===PAID_REVIEW) return;

    const newRetryCount = (existing.retryCount || 0) + 1;
    let nextRetryAt: number;

    if (delayMs !== undefined) {
      nextRetryAt = Date.now() + delayMs;
    } else {
      // Exponential backoff: base 1s, 2s, 4s, 8s, 16s, 32s, max 60s
      // with 0-500ms jitter to prevent synchronized retry bursts
      const baseDelayMs = 1000;
      const maxDelayMs = 60000;
      const exponentialDelay = Math.min(maxDelayMs, baseDelayMs * Math.pow(2, newRetryCount));
      const jitter = Math.floor(Math.random() * 500);
      nextRetryAt = Date.now() + exponentialDelay + jitter;
    }

    await this.db.outbox.update([existing.tenantId,id] as any, {
      status: statusOverride,
      lastError,
      retryCount: newRetryCount,
      nextRetryAt,
      updatedAt: new Date().toISOString()
    });
  }

  public async removeOutboxItem(id: string): Promise<void> {
    const item=await this.getOutboxItem(id);
    if (item) await this.db.outbox.delete([item.tenantId,id] as any);
  }

  // =========================================================================
  // POS Write Operations (Committed to IndexedDB first, non-blocking UI)
  // =========================================================================

  /**
   * Records a new order offline:
   * 1. Commits order and order items directly to IndexedDB
   * 2. Enqueues an outbox operation with client UUID and idempotency key
   * 3. UI does NOT wait for the cloud API
   */
  public async recordOrderOffline(tenantId: string, order: any): Promise<OfflineOutboxItem> {
    return this.db.transaction("rw",[this.db.orders,this.db.orderItems,this.db.outbox],async()=>{
    await this.putOrder(tenantId, order);
    const idempotencyKey = `ik_order_${order.id}`;
    const {managerPin,...safeOrder}=order;
    if (managerPin) throw new Error("Discounts requiring a manager PIN must be submitted online.");
    return this.enqueueOutbox(tenantId, {
      entityType: "order",
      entityId: order.id,
      operationType: "CREATE",
      payload: safeOrder,
      endpoint: "/api/orders",
      method: "POST",
      idempotencyKey
    });
    });
  }

  public async recordAddonOffline(tenantId:string,orderId:string,operationId:string,items:any[],expectedVersion:number):Promise<OfflineOutboxItem> {
    return this.db.transaction('rw',[this.db.orders,this.db.outbox],async()=>{
      await this.assertUnpaid(tenantId,orderId);
      const existing=await this.db.orders.get([tenantId,orderId] as any);
      if(!existing || existing.paidAt || ['Completed','Cancelled'].includes(existing.status))throw new Error('Choose an unpaid running bill.');
      return this.enqueueOutbox(tenantId,{entityType:'order',entityId:orderId,operationType:'APPEND',payload:{operationId,items,expectedVersion},endpoint:`/api/orders/${encodeURIComponent(orderId)}/add-items`,method:'POST',idempotencyKey:`ik_addon_${operationId}`});
    });
  }

  /**
   * Records an order payment / status update offline:
   * 1. Commits status change directly to IndexedDB
   * 2. Enqueues an outbox operation with idempotency key
   */
  public async recordPaymentOffline(
    tenantId: string,
    orderId: string,
    updateData: { status: string; paymentMethod?: string; paidAt?: string;cashReceived?:number;expectedTotal?:number }
  ): Promise<OfflineOutboxItem> {
    if (!updateData.paymentMethod && !["Preparing", "Ready"].includes(updateData.status)) {
      throw new Error("Kitchen updates must be Preparing or Ready. Use cashier settlement to complete an order.");
    }
    return this.db.transaction("rw",[this.db.orders,this.db.outbox],async()=>{
    // 1. Update in local IndexedDB
    const existing = updateData.paymentMethod
      ? (await this.getOrders(tenantId)).find(o=>o.id===orderId)
      : await this.db.orders.get([tenantId,orderId] as any);
    if(updateData.paymentMethod) {
      await this.assertUnpaid(tenantId,orderId);
      if(updateData.expectedTotal!==undefined && existing?.total!==updateData.expectedTotal)
        throw new Error('Bill changed. Check the total and retry.');
      if(existing?.paidAt || ['Completed','Cancelled'].includes(existing?.status || '')) throw new Error('Bill is closed.');
      if(updateData.cashReceived!==undefined && (!existing || !Number.isFinite(updateData.cashReceived) || updateData.cashReceived<existing.total))
        throw new Error('Check the latest bill total before collecting cash.');
    }
    if (existing && !updateData.paymentMethod) {
      // Kitchen transitions may be shown optimistically; a payment must not
      // become locally Paid before the authoritative server ledger commits.
      await this.db.orders.update([tenantId,orderId] as any, {
        ...updateData,
        updatedAt: new Date().toISOString()
      });
    }

    // 2. Enqueue in durable outbox
    // Each Kitchen state transition is a distinct command; retries retain its key.
    // Payment retries retain their existing stable key to prevent duplicate settlement.
    const idempotencyKey = updateData.paymentMethod
      ? `ik_pay_${orderId}_${updateData.status || "Completed"}`
      : `ik_order_status_${crypto.randomUUID()}`;
    return this.enqueueOutbox(tenantId, {
      entityType: updateData.paymentMethod ? "payment" : "order",
      entityId: orderId,
      operationType: "UPDATE",
      payload: updateData.paymentMethod ? {paymentMethod:updateData.paymentMethod,amount:existing?.total,...(updateData.cashReceived===undefined?{}:{cashReceived:updateData.cashReceived}),...((existing as any)?.running?{expectedVersion:(existing as any)?.running?.billVersion ?? existing?.version,discountPercent:0,customDiscount:false,cashReceived:updateData.cashReceived??existing?.total}: {})} : {status:updateData.status},
      endpoint: `/api/orders/${encodeURIComponent(orderId)}${updateData.paymentMethod ? "/pay" : ""}`,
      method: updateData.paymentMethod ? "POST" : "PUT",
      idempotencyKey
    });
    });
  }

  /**
   * Records a new or updated customer offline:
   * 1. Commits customer to IndexedDB
   * 2. Enqueues an outbox operation with idempotency key
   */
  public async recordCustomerOffline(tenantId: string, customer: any): Promise<OfflineOutboxItem> {
    return this.db.transaction("rw", [this.db.customers, this.db.outbox], async () => {
    await this.putCustomer(tenantId, customer);

    const idempotencyKey = `ik_cust_${customer.id}`;
    return this.enqueueOutbox(tenantId, {
      entityType: "customer",
      entityId: customer.id,
      operationType: "CREATE",
      payload: customer,
      endpoint: "/api/customers",
      method: "POST",
      idempotencyKey
    });
    });
  }

  /**
   * Records ingredient inventory deductions / adjustments offline:
   * 1. Commits updated stock levels to IndexedDB
   * 2. Enqueues an outbox operation with idempotency key
   */
  public async recordInventoryOffline(tenantId: string, ingredients: any[]): Promise<OfflineOutboxItem> {
    await this.saveIngredients(tenantId, ingredients);

    const idempotencyKey = `ik_inv_${tenantId}_${Date.now()}`;
    return this.enqueueOutbox(tenantId, {
      entityType: "inventory",
      entityId: ingredients[0]?.id || `inv_${Date.now()}`,
      operationType: "UPDATE",
      payload: ingredients,
      endpoint: "/api/ingredients/bulk",
      method: "POST",
      idempotencyKey
    });
  }

  /**
   * Records a purchase invoice offline:
   * 1. Commits purchase and enqueues outbox operation
   */
  public async recordPurchaseOffline(tenantId: string, purchase: any): Promise<OfflineOutboxItem> {
    const idempotencyKey = `ik_purch_${purchase.id}`;
    return this.enqueueOutbox(tenantId, {
      entityType: "purchase",
      entityId: purchase.id,
      operationType: "CREATE",
      payload: purchase,
      endpoint: "/api/purchases",
      method: "POST",
      idempotencyKey
    });
  }

  /**
   * Records shift details offline:
   * 1. Commits shift to IndexedDB
   * 2. Enqueues an outbox operation with idempotency key
   */
  public async recordShiftOffline(tenantId: string, shift: any): Promise<OfflineOutboxItem> {
    return this.db.transaction("rw", [this.db.shifts, this.db.outbox], async () => {
      await this.putShift(tenantId, shift);
      const idempotencyKey = `ik_shift_${shift.id}`;
      return this.enqueueOutbox(tenantId, {
        entityType: "shift",
        entityId: shift.id,
        operationType: "CREATE",
        payload: shift,
        endpoint: "/api/shifts",
        method: "POST",
        idempotencyKey
      });
    });
  }

  // =========================================================================
  // Sync Metadata Store
  // =========================================================================
  public async getSyncMetadata(
    tenantId: string,
    sliceName: string
  ): Promise<OfflineSyncMetadata | undefined> {
    const id = `${tenantId}_${sliceName}`;
    return this.db.syncMetadata.get([tenantId,id] as any);
  }

  public async getAllSyncMetadata(tenantId: string): Promise<OfflineSyncMetadata[]> {
    return this.db.syncMetadata.where("tenantId").equals(tenantId).toArray();
  }

  public async updateSyncMetadata(
    tenantId: string,
    sliceName: string,
    meta: {
      serverVersion?: number;
      clientVersion?: number;
      status?: "synced" | "pending" | "conflict";
    }
  ): Promise<void> {
    const id = `${tenantId}_${sliceName}`;
    const existing = await this.db.syncMetadata.get([tenantId,id] as any);
    const now = new Date().toISOString();

    const record: OfflineSyncMetadata = this.enrichRecord(tenantId, {
      id,
      sliceName,
      lastSyncedAt: now,
      serverVersion: meta.serverVersion ?? existing?.serverVersion ?? 1,
      clientVersion: meta.clientVersion ?? existing?.clientVersion ?? 1,
      status: meta.status ?? existing?.status ?? "synced",
      version: (existing?.version ?? 0) + 1
    });

    await this.db.syncMetadata.put(record);
  }

  // =========================================================================
  // Complete Full State Tenant Save & Load
  // =========================================================================
  public async saveFullTenantState(
    tenantId: string,
    data: {
      menuItems?: any[];
      ingredients?: any[];
      recipes?: any[];
      staffList?: any[];
      orders?: any[];
      customers?: any[];
      shifts?: any[];
      settings?: any;
    }
  ): Promise<void> {
    await this.db.transaction("rw",this.db.tables,async()=>{
    if (data.menuItems) await this.saveMenuItems(tenantId, data.menuItems);
    if (data.ingredients) await this.saveIngredients(tenantId, data.ingredients);
    if (data.recipes) await this.saveRecipes(tenantId, data.recipes);
    if (data.staffList) await this.saveStaff(tenantId, data.staffList);
    if (data.orders) await this.saveOrders(tenantId, data.orders);
    if (data.customers) await this.saveCustomers(tenantId, data.customers);
    if (data.shifts) await this.saveShifts(tenantId, data.shifts, data.staffList);
    if (data.settings) await this.saveSettings(tenantId, data.settings);

    await this.updateSyncMetadata(tenantId, "all", { status: "synced" });
    });
  }

  public async getFullTenantState(tenantId: string): Promise<{
    menuItems: OfflineMenuItem[];
    ingredients: OfflineIngredient[];
    recipes: OfflineRecipe[];
    staffList: OfflineStaff[];
    orders: OfflineOrder[];
    customers: OfflineCustomer[];
    shifts: OfflineShift[];
    settings: Record<string, any>;
  }> {
    const [
      menuItems,
      ingredients,
      recipes,
      staffList,
      orders,
      customers,
      shifts,
      settings
    ] = await Promise.all([
      this.getMenuItems(tenantId),
      this.getIngredients(tenantId),
      this.getRecipes(tenantId),
      this.getStaff(tenantId),
      this.getOrders(tenantId),
      this.getCustomers(tenantId),
      this.getShifts(tenantId),
      this.getSettings(tenantId)
    ]);

    return {
      menuItems,
      ingredients,
      recipes,
      staffList,
      orders,
      customers,
      shifts,
      settings
    };
  }

  /**
   * Purge tenant offline storage completely
   */
  public async clearTenantOfflineData(tenantId: string): Promise<void> {
    await this.db.transaction(
      "rw",
      [
        this.db.menuItems,
        this.db.ingredients,
        this.db.recipes,
        this.db.staff,
        this.db.orders,
        this.db.orderItems,
        this.db.customers,
        this.db.shifts,
        this.db.settings,
        this.db.outbox,
        this.db.syncMetadata
      ],
      async () => {
        await Promise.all([
          this.db.menuItems.where("tenantId").equals(tenantId).delete(),
          this.db.ingredients.where("tenantId").equals(tenantId).delete(),
          this.db.recipes.where("tenantId").equals(tenantId).delete(),
          this.db.staff.where("tenantId").equals(tenantId).delete(),
          this.db.orders.where("tenantId").equals(tenantId).delete(),
          this.db.orderItems.where("tenantId").equals(tenantId).delete(),
          this.db.customers.where("tenantId").equals(tenantId).delete(),
          this.db.shifts.where("tenantId").equals(tenantId).delete(),
          this.db.settings.where("tenantId").equals(tenantId).delete(),
          this.db.outbox.where("tenantId").equals(tenantId).delete(),
          this.db.syncMetadata.where("tenantId").equals(tenantId).delete()
        ]);
      }
    );
  }
}

// Global Singleton Repository
export const offlineRepository = new OfflineRepository();
