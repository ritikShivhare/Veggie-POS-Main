import { BaseRepository } from "../shared/BaseRepository";
import type { DatabaseTransaction } from "../shared/database";
import { isActiveStaff } from "../../../src/features/shared/staffStatus";
import { StaffMember, Shift } from "../../../src/features/shared/types";

export class ShiftRepository extends BaseRepository<Shift> {
  async closeInactive(tenantId: string, staff: StaffMember[], trx: DatabaseTransaction, fullRoster = false) {
    const inactive = new Map(staff.filter(s => !isActiveStaff(s)).map(s => [s.id, s]));
    const closed: Shift[] = [];
    if (!inactive.size && !fullRoster) return closed;
    const known = new Set(staff.map(member => member.id));
    for (const shift of await this.getAll(tenantId) || []) {
      const member = inactive.get(shift.staffId);
      if (shift.status === "Active" && (member || (fullRoster && !known.has(shift.staffId)))) {
        const ended = Date.parse(member?.updated_at || "");
        // A legacy hard deletion has no reliable end time. Let the owner correct it.
        const endTime = shift.endTime || (member && new Date(Math.max(Date.parse(shift.startTime) || 0, ended || Date.now())).toISOString());
        closed.push(await this.update(tenantId, {...shift, status: "Completed", endTime}, undefined, trx));
      }
    }
    return closed;
  }

  async getDutyLogs(tenantId: string, roster: StaffMember[]) {
    const shifts = await this.getAll(tenantId) || [];
    const active = new Set(roster.filter(isActiveStaff).map(member => member.id));
    if (!shifts.some(shift => shift.status === "Active" && !active.has(shift.staffId))) return shifts;
    return this.db.runTransaction(tenantId, async trx => {
      const latestRoster = await this.db.getSlice<StaffMember>(tenantId, "staffList") || [];
      await this.closeInactive(tenantId, latestRoster, trx, true);
      return await this.getAll(tenantId) || [];
    });
  }

  protected sliceKey = "shifts";
}

