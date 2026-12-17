/** Grouped permission catalog used by the staff permission matrix UI (pure). */
import { STORE_PERMISSIONS, type Permission } from "@/lib/auth/permissions";

export const PERMISSION_GROUPS: { label: string; perms: Permission[] }[] = [
  { label: "Members", perms: ["members.view", "members.create", "members.edit", "members.delete"] },
  { label: "Billing & Plans", perms: ["billing.collect", "billing.refund", "plans.manage"] },
  { label: "Reports & Audit", perms: ["reports.view", "reports.revenue", "audit.view"] },
  {
    label: "Operations",
    perms: ["attendance.manage", "training.assign", "crm.manage", "inventory.manage"],
  },
  { label: "Staff & Settings", perms: ["staff.manage", "settings.manage"] },
  { label: "Store", perms: STORE_PERMISSIONS },
];
