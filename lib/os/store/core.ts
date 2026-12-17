import { and, eq, isNull, sql } from "drizzle-orm";
import type { Db } from "@/lib/db/client";
import { auditLogs, staff, storeSettings } from "@/lib/db/schema";
import { todayIST } from "@/lib/os/membership";
import { clamp, fyLabel, hashPin, money, qty3, round2, toNum, verifyPinHash } from "./math";

export { clamp, fyLabel, hashPin, money, qty3, round2, toNum, verifyPinHash };
export { splitGst, discountPercent } from "./math";

/** Domain error for the Store module — carries a machine code + HTTP status. */
export class StoreError extends Error {
  code: string;
  status: number;
  details?: unknown;
  constructor(code: string, message: string, status = 400, details?: unknown) {
    super(message);
    this.name = "StoreError";
    this.code = code;
    this.status = status;
    this.details = details;
  }
}

/** Next document number, atomic per gym / doc type / FY. Inside withTenant only. */
export async function nextDocNo(tx: Db, gymId: string, docType: string, prefix?: string): Promise<string> {
  const rows = (await tx.execute(
    sql`select store_next_doc_no(${gymId}::uuid, ${docType}::text, ${prefix ?? null}::text) as no`
  )) as unknown as { no: string }[];
  const no = rows[0]?.no;
  if (!no) throw new StoreError("DOC_NO_FAILED", "Could not generate document number", 500);
  return no;
}

/** Append an audit log row inside the caller's transaction. */
export async function audit(
  tx: Db,
  gymId: string,
  actorId: string | null,
  action: string,
  entity: string,
  entityId?: string | null,
  before?: unknown,
  after?: unknown
): Promise<void> {
  await tx.insert(auditLogs).values({
    gymId,
    actorId: actorId || null,
    action,
    entity,
    entityId: entityId ?? null,
    beforeJson: before == null ? null : (before as object),
    afterJson: after == null ? null : (after as object),
  });
}

/* ------------------------------------------------------------------ */
/* Settings                                                            */
/* ------------------------------------------------------------------ */

export type StoreSettings = {
  name: string;
  logoUrl: string;
  phone: string;
  address: string;
  gstin: string;
  stateCode: string;
  prefixSale: string;
  prefixPurchase: string;
  prefixPo: string;
  prefixSaleReturn: string;
  prefixCreditNote: string;
  prefixPurchaseReturn: string;
  prefixAdjustment: string;
  prefixCount: string;
  prefixSupplierPayment: string;
  invoiceFooter: string;
  invoiceTerms: string;
  invoiceTemplate: "thermal_58" | "thermal_80" | "a4";
  invoiceLogoOn: boolean;
  invoiceAutoPrint: boolean;
  invoiceShowHsn: boolean;
  roundOff: boolean;
  taxEnabled: boolean;
  taxDefaultPercent: number;
  taxInclusiveDefault: boolean;
  compositionNote: string;
  defaultReorderLevel: number;
  allowNegativeStock: boolean;
  expiryAlertDays: number[];
  costMethod: "last" | "weighted_avg";
  largeAdjustmentQty: number;
  lowStockAlert: boolean;
  upiId: string;
  upiQrUrl: string;
  payModes: Record<string, boolean>;
  discountMaxByRole: Record<string, number>;
  loyaltyEnabled: boolean;
  pointsPerRupee: number;
  /** Member online orders: reservation timeout + pickup instructions. */
  orderReserveMinutes: number;
  orderPickupInstructions: string;
  /** Allow members to put online orders on their store account (due). */
  memberOrderAllowDue: boolean;
};

export const DEFAULT_STORE_SETTINGS: StoreSettings = {
  name: "",
  logoUrl: "",
  phone: "",
  address: "",
  gstin: "",
  stateCode: "",
  prefixSale: "GYM-S",
  prefixPurchase: "GYM-P",
  prefixPo: "GYM-PO",
  prefixSaleReturn: "GYM-R",
  prefixCreditNote: "GYM-CN",
  prefixPurchaseReturn: "GYM-PR",
  prefixAdjustment: "GYM-ADJ",
  prefixCount: "GYM-CNT",
  prefixSupplierPayment: "GYM-SP",
  invoiceFooter: "Thank you for shopping with us!",
  invoiceTerms: "Goods once sold will be replaced/exchanged as per store policy.",
  invoiceTemplate: "a4",
  invoiceLogoOn: true,
  invoiceAutoPrint: false,
  invoiceShowHsn: true,
  roundOff: true,
  taxEnabled: true,
  taxDefaultPercent: 18,
  taxInclusiveDefault: true,
  compositionNote: "",
  defaultReorderLevel: 5,
  allowNegativeStock: false,
  expiryAlertDays: [30, 60, 90],
  costMethod: "last",
  largeAdjustmentQty: 10,
  lowStockAlert: true,
  upiId: "",
  upiQrUrl: "",
  payModes: { cash: true, upi: true, card: true, netbanking: true, cheque: false, online: false, store_credit: true },
  discountMaxByRole: { owner: 100, manager: 20, receptionist: 5, trainer: 0, accountant: 0 },
  loyaltyEnabled: false,
  pointsPerRupee: 0,
  orderReserveMinutes: 45,
  orderPickupInstructions: "",
  memberOrderAllowDue: false,
};

const KEY_MAP: Record<keyof StoreSettings, string> = {
  name: "store.name",
  logoUrl: "store.logo_url",
  phone: "store.phone",
  address: "store.address",
  gstin: "store.gstin",
  stateCode: "store.state_code",
  prefixSale: "invoice.prefix_sale",
  prefixPurchase: "invoice.prefix_purchase",
  prefixPo: "invoice.prefix_po",
  prefixSaleReturn: "invoice.prefix_sale_return",
  prefixCreditNote: "invoice.prefix_credit_note",
  prefixPurchaseReturn: "invoice.prefix_purchase_return",
  prefixAdjustment: "invoice.prefix_adjustment",
  prefixCount: "invoice.prefix_count",
  prefixSupplierPayment: "invoice.prefix_supplier_payment",
  invoiceFooter: "invoice.footer",
  invoiceTerms: "invoice.terms",
  invoiceTemplate: "invoice.template",
  invoiceLogoOn: "invoice.logo_on",
  invoiceAutoPrint: "invoice.auto_print",
  invoiceShowHsn: "invoice.show_hsn",
  roundOff: "invoice.round_off",
  taxEnabled: "tax.enabled",
  taxDefaultPercent: "tax.default_percent",
  taxInclusiveDefault: "tax.inclusive_default",
  compositionNote: "tax.composition_note",
  defaultReorderLevel: "inventory.default_reorder_level",
  allowNegativeStock: "inventory.allow_negative_stock",
  expiryAlertDays: "inventory.expiry_alert_days",
  costMethod: "inventory.cost_method",
  largeAdjustmentQty: "inventory.large_adjustment_qty",
  lowStockAlert: "inventory.low_stock_alert",
  upiId: "payments.upi_id",
  upiQrUrl: "payments.upi_qr_url",
  payModes: "payments.modes",
  discountMaxByRole: "discount.max_by_role",
  loyaltyEnabled: "loyalty.enabled",
  pointsPerRupee: "loyalty.points_per_rupee",
  orderReserveMinutes: "orders.reserve_minutes",
  orderPickupInstructions: "orders.pickup_instructions",
  memberOrderAllowDue: "orders.allow_due",
};

export async function getStoreSettings(gymId: string, tx?: Db): Promise<StoreSettings> {
  const run = async (db: Db) => {
    const rows = await db.select().from(storeSettings).where(eq(storeSettings.gymId, gymId));
    const byKey = new Map(rows.map((r) => [r.key, r.value]));
    const out: StoreSettings = { ...DEFAULT_STORE_SETTINGS };
    (Object.keys(KEY_MAP) as (keyof StoreSettings)[]).forEach((k) => {
      const v = byKey.get(KEY_MAP[k]);
      if (v !== undefined && v !== null) {
        if (typeof out[k] === "object" && out[k] !== null && !Array.isArray(out[k])) {
          (out as Record<string, unknown>)[k] = { ...(out[k] as object), ...(v as object) };
        } else {
          (out as Record<string, unknown>)[k] = v;
        }
      }
    });
    return out;
  };
  if (tx) return run(tx);
  const { withTenant } = await import("@/lib/db/client");
  return withTenant(gymId, run);
}

export async function updateStoreSettings(
  tx: Db,
  gymId: string,
  actorId: string,
  patch: Partial<Record<keyof StoreSettings, unknown>>
): Promise<StoreSettings> {
  const before = await getStoreSettings(gymId, tx);
  const changed: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(patch) as [keyof StoreSettings, unknown][]) {
    if (v === undefined) continue;
    const dbKey = KEY_MAP[k];
    if (!dbKey) continue;
    await tx
      .insert(storeSettings)
      .values({ gymId, key: dbKey, value: v as object, updatedBy: actorId })
      .onConflictDoUpdate({
        target: [storeSettings.gymId, storeSettings.key],
        set: { value: v as object, updatedBy: actorId, updatedAt: new Date() },
      });
    changed[k] = v;
  }
  await audit(tx, gymId, actorId, "store.settings.update", "store_settings", gymId, before, changed);
  return getStoreSettings(gymId, tx);
}

/* ------------------------------------------------------------------ */
/* Manager approval PIN (scrypt)                                       */
/* ------------------------------------------------------------------ */

export type Approval = { pin: string; managerUserId?: string | null };

/**
 * Verify a manager PIN for discount / large-adjustment approval.
 * Any active staff member (manager/accountant/owner, or a staff row with a PIN
 * configured) may approve. Brute-force lock: 5 failures → 15 min lock.
 */
export async function verifyApprovalPin(
  tx: Db,
  gymId: string,
  approval: Approval
): Promise<{ userId: string; name: string }> {
  const pin = String(approval.pin ?? "").trim();
  if (!/^\d{4,6}$/.test(pin)) throw new StoreError("APPROVAL_INVALID", "Enter a valid 4–6 digit manager PIN", 422);

  const candidates = await tx
    .select({
      userId: staff.userId,
      preset: staff.presetRole,
      hash: staff.approvalPinHash,
      failed: staff.approvalPinFailedAttempts,
      lockedUntil: staff.approvalPinLockedUntil,
    })
    .from(staff)
    .where(and(eq(staff.gymId, gymId), sql`${staff.approvalPinHash} is not null`));

  const now = new Date();
  for (const c of candidates) {
    if (approval.managerUserId && c.userId !== approval.managerUserId) continue;
    if (c.lockedUntil && c.lockedUntil > now) continue;
    if (verifyPinHash(pin, c.hash)) {
      if (c.failed > 0 || c.lockedUntil) {
        await tx
          .update(staff)
          .set({ approvalPinFailedAttempts: 0, approvalPinLockedUntil: null })
          .where(eq(staff.userId, c.userId));
      }
      return { userId: c.userId, name: c.preset };
    }
  }
  // Failure: bump attempt counter for the targeted staff rows (all PIN holders if no target).
  for (const c of candidates) {
    if (approval.managerUserId && c.userId !== approval.managerUserId) continue;
    const failed = (c.failed ?? 0) + 1;
    await tx
      .update(staff)
      .set({
        approvalPinFailedAttempts: failed,
        approvalPinLockedUntil: failed >= 5 ? new Date(Date.now() + 15 * 60 * 1000) : c.lockedUntil,
      })
      .where(eq(staff.userId, c.userId));
  }
  throw new StoreError("APPROVAL_INVALID", "Manager PIN is incorrect ya lock is done is", 422);
}

/** Header label used by list/report helpers. */
export function todayRange(now: Date = new Date()): { today: string; monthStart: string; yearStart: string } {
  const today = todayIST(now);
  return { today, monthStart: `${today.slice(0, 7)}-01`, yearStart: `${today.slice(0, 4)}-01-01` };
}

/** Safe LIKE pattern (escapes % and _). */
export function likePattern(q: string): string {
  return `%${q.replace(/[\\%_]/g, (m) => `\\${m}`)}%`;
}

/** Active (non-deleted) products filter helper fragment. */
export const productLive = isNull;
