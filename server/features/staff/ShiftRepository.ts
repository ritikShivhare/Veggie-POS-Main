import { BaseRepository } from "../shared/BaseRepository";
import type { DatabaseTransaction } from "../shared/database";
import { isActiveStaff } from "../../../src/features/shared/staffStatus";
import { StaffMember, Shift } from "../../../src/features/shared/types";

export class ShiftRepository extends BaseRepository<Shift> {
  async closeInactive(tenantId: string, staff: StaffMember[], trx: DatabaseTransaction) {
    const inactive = new Map(staff.filter(s => !isActiveStaff(s)).map(s => [s.id, s]));
    const closed: Shift[] = [];
    if (!inactive.size) return closed;
    for (const shift of await this.getAll(tenantId) || []) {
      const member = inactive.get(shift.staffId);
      if (member && shift.status === "Active") {
        const ended = Date.parse(member.updated_at || "");
        const endTime = shift.endTime || new Date(Math.max(Date.parse(shift.startTime) || 0, ended || Date.now())).toISOString();
        closed.push(await this.update(tenantId, {...shift, status: "Completed", endTime}, undefined, trx));
      }
    }
    return closed;
  }

  protected sliceKey = "shifts";
}

