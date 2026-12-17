/**
 * RBAC for FREAK OS.
 *
 * Roles: owner > staff (preset + custom permissions) > member.
 * Staff presets are defaults; the owner can override permissions per staff
 * (stored in `staff.permissions_json`).
 */

export const PERMISSIONS = [
  "members.view",
  "members.create",
  "members.edit",
  "members.delete",
  "plans.manage",
  "billing.collect",
  "billing.refund",
  "reports.view",
  "reports.revenue",
  "attendance.manage",
  "training.assign",
  "crm.manage",
  "inventory.manage",
  "staff.manage",
  "settings.manage",
  "audit.view",
  // ---- Store module ----
  "store.dashboard",
  "store.pos",
  "store.orders.manage",
  "store.orders.verify",
  "store.products",
  "store.cost.view",
  "store.discount",
  "store.stock.adjust",
  "store.stock.count",
  "store.purchase",
  "store.sales.cancel",
  "store.sales.refund",
  "store.dues.collect",
  "store.suppliers",
  "store.customers",
  "store.expenses",
  "store.reports",
  "store.profit.view",
  "store.export",
  "store.settings",
] as const;

export type Permission = (typeof PERMISSIONS)[number];
export type Role = "owner" | "staff" | "member";
export type StaffPreset = "manager" | "trainer" | "receptionist" | "accountant";
export type AccessLevel = "full" | "add_only" | "edit_only" | "no_delete";

export const PERMISSION_LABELS: Record<Permission, string> = {
  "members.view": "Members dekhna",
  "members.create": "new member add",
  "members.edit": "Member edit",
  "members.delete": "Member delete",
  "plans.manage": "Plans & pricing",
  "billing.collect": "Payment collect",
  "billing.refund": "Refund",
  "reports.view": "Reports",
  "reports.revenue": "Revenue reports",
  "attendance.manage": "Attendance",
  "training.assign": "Diet/workout assign",
  "crm.manage": "CRM / enquiries",
  "inventory.manage": "Inventory / POS",
  "staff.manage": "Staff manage",
  "settings.manage": "Settings",
  "audit.view": "Audit log",
  // Store
  "store.dashboard": "Store dashboard",
  "store.pos": "Store POS billing",
  "store.orders.manage": "Online orders manage (reject/cancel/edit)",
  "store.orders.verify": "Verify order payments / handover",
  "store.products": "Store products & stock",
  "store.cost.view": "Purchase cost dekhna",
  "store.discount": "Store discount dena",
  "store.stock.adjust": "Stock adjust do",
  "store.stock.count": "Physical stock count",
  "store.purchase": "Purchase entry / PO",
  "store.sales.cancel": "Store invoice cancel",
  "store.sales.refund": "Store return / refund",
  "store.dues.collect": "Store due collect",
  "store.suppliers": "Store suppliers",
  "store.customers": "Store customers",
  "store.expenses": "Store expenses",
  "store.reports": "Store reports",
  "store.profit.view": "Store profit / P&L",
  "store.export": "Store data export",
  "store.settings": "Store settings",
};

export const STORE_PERMISSIONS: Permission[] = [
  "store.dashboard",
  "store.pos",
  "store.orders.manage",
  "store.orders.verify",
  "store.products",
  "store.cost.view",
  "store.discount",
  "store.stock.adjust",
  "store.stock.count",
  "store.purchase",
  "store.sales.cancel",
  "store.sales.refund",
  "store.dues.collect",
  "store.suppliers",
  "store.customers",
  "store.expenses",
  "store.reports",
  "store.profit.view",
  "store.export",
  "store.settings",
];

export const PRESET_PERMISSIONS: Record<StaffPreset, Permission[]> = {
  manager: [
    "members.view",
    "members.create",
    "members.edit",
    "members.delete",
    "plans.manage",
    "billing.collect",
    "reports.view",
    "attendance.manage",
    "crm.manage",
    "inventory.manage",
    "store.dashboard",
    "store.pos",
    "store.orders.manage",
    "store.orders.verify",
    "store.products",
    "store.cost.view",
    "store.discount",
    "store.stock.adjust",
    "store.stock.count",
    "store.purchase",
    "store.sales.cancel",
    "store.sales.refund",
    "store.dues.collect",
    "store.suppliers",
    "store.customers",
    "store.expenses",
    "store.reports",
    "store.export",
  ],
  trainer: ["members.view", "attendance.manage", "training.assign"],
  receptionist: [
    "members.view",
    "members.create",
    "members.edit",
    "billing.collect",
    "attendance.manage",
    "crm.manage",
    "inventory.manage",
    "store.pos",
    "store.orders.verify",
    "store.dues.collect",
  ],
  accountant: [
    "members.view",
    "billing.collect",
    "reports.view",
    "reports.revenue",
    "inventory.manage",
    "store.reports",
    "store.export",
    "store.expenses",
    "store.cost.view",
  ],
};

/** Default max discount % per preset (owner is always 100%). */
export const PRESET_DISCOUNT_LIMIT: Record<StaffPreset, number> = {
  manager: 20,
  receptionist: 5,
  trainer: 0,
  accountant: 0,
};

const ALL: Permission[] = [...PERMISSIONS];

/**
 * Apply an access level on top of a permission set.
 * - add_only : can view/create, cannot edit/delete
 * - edit_only: can view/edit, cannot create/delete
 * - no_delete: everything except delete
 */
export function applyAccessLevel(
  perms: Permission[],
  level: AccessLevel = "full"
): Permission[] {
  const blocked = new Set<Permission>();
  if (level === "add_only") {
    blocked.add("members.edit");
    blocked.add("members.delete");
    blocked.add("billing.refund");
    blocked.add("store.sales.cancel");
    blocked.add("store.sales.refund");
  }
  if (level === "edit_only") {
    blocked.add("members.create");
    blocked.add("members.delete");
    blocked.add("billing.refund");
    blocked.add("store.sales.cancel");
    blocked.add("store.sales.refund");
  }
  if (level === "no_delete") {
    blocked.add("members.delete");
    blocked.add("store.sales.cancel");
    blocked.add("store.sales.refund");
  }
  return perms.filter((p) => !blocked.has(p));
}

export function permissionsForStaff(
  preset: StaffPreset,
  level: AccessLevel = "full",
  overrides?: Permission[] | null
): Permission[] {
  // `null`/`undefined` overrides = use preset defaults. An explicit empty
  // array means "no permissions" and must NOT fall back to the preset.
  const base = overrides != null ? overrides : PRESET_PERMISSIONS[preset] ?? [];
  return applyAccessLevel(base, level);
}

export function permissionsForRole(
  role: Role,
  staff?: { preset: StaffPreset; level: AccessLevel; overrides?: Permission[] | null }
): Permission[] {
  if (role === "owner") return ALL;
  if (role === "member") return [];
  if (!staff) return [];
  return permissionsForStaff(staff.preset, staff.level, staff.overrides);
}

export function hasPermission(
  claims: { role: Role; perms: Permission[] } | null,
  permission: Permission
): boolean {
  if (!claims) return false;
  if (claims.role === "owner") return true;
  return claims.perms.includes(permission);
}

export function hasAnyPermission(
  claims: { role: Role; perms: Permission[] } | null,
  permissions: Permission[]
): boolean {
  return permissions.some((p) => hasPermission(claims, p));
}
