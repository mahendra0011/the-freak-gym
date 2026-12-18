"use server";

import { revalidatePath } from "next/cache";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { hasPermission, type Permission } from "@/lib/auth/permissions";
import { currentPermissions, requirePermission } from "@/lib/auth/session";
import { isDbConfigured, withTenant } from "@/lib/db/client";
import { staff } from "@/lib/db/schema";
import { resolveStoreActor } from "@/lib/os/store/actor";
import { hashPin, StoreError, updateStoreSettings, type StoreSettings } from "@/lib/os/store/core";
import { deleteCoupon, saveCoupon, type CouponInput } from "@/lib/os/store/coupons";
import {
  createBrand,
  createCategory,
  deleteBrand,
  deleteCategory,
  updateBrand,
  updateCategory,
} from "@/lib/os/store/catalog";
import {
  createProduct,
  deleteProduct,
  deleteProductReview,
  duplicateProduct,
  findByBarcode,
  listProducts,
  restoreProduct,
  updateProduct,
  type ProductDetail,
  type ProductInput,
} from "@/lib/os/store/products";
import {
  createStockAdjustment,
  createStockCount,
  decideStockAdjustment,
  decideStockCount,
  type AdjustmentItemInput,
} from "@/lib/os/store/inventory";
import {
  cancelSale,
  checkout,
  collectPayment,
  createCustomer,
  createSaleReturn,
  deleteHeldBill,
  listCreditNotes,
  listHeldBills,
  saveHeldBill,
  searchPosCustomers,
  updateCustomer,
  type CheckoutInput,
  type ReturnInput,
  type StorePaymentMode,
} from "@/lib/os/store/pos";
import {
  allocateSupplierPayment,
  cancelPurchase,
  createPurchase,
  createPurchaseOrder,
  createPurchaseReturn,
  createSupplier,
  createSupplierPayment,
  deleteSupplier,
  setPurchaseOrderStatus,
  updateSupplier,
  type PurchaseInput,
  type SupplierInput,
} from "@/lib/os/store/purchases";
import {
  createStoreExpense,
  deleteStoreExpense,
  updateStoreExpense,
  type StoreExpenseMode,
} from "@/lib/os/store/expenses";

export type StoreActionResult<T = null> =
  | { ok: true; data: T }
  | { ok: false; error: string; code?: string; details?: unknown };

type GuardOk = {
  user: Awaited<ReturnType<typeof requirePermission>>;
  gymId: string;
  actor: Awaited<ReturnType<typeof resolveStoreActor>>;
};

async function guard(perm: Permission): Promise<GuardOk | { error: string }> {
  const user = await requirePermission(perm);
  if (!user.gymId) return { error: "No gym is assigned to this account" };
  if (!isDbConfigured()) return { error: "Database is not configured yet. Please try again later." };
  const actor = await resolveStoreActor(user.gymId, user);
  return { user, gymId: user.gymId, actor };
}

function fail(error: unknown, fallback: string): { ok: false; error: string; code?: string; details?: unknown } {
  if (error instanceof StoreError) {
    return { ok: false, error: error.message, code: error.code, details: error.details };
  }
  console.error("[store action]", error);
  return { ok: false, error: fallback };
}

function ok<T>(data: T): StoreActionResult<T> {
  return { ok: true, data };
}

function bumpStore(...extra: string[]) {
  revalidatePath("/owner/store");
  revalidatePath("/owner/store/pos");
  revalidatePath("/owner/store/products");
  revalidatePath("/owner/store/inventory");
  revalidatePath("/owner/store/sales");
  revalidatePath("/owner/store/reports");
  for (const p of extra) revalidatePath(p);
}

const uuid = z.string().uuid();

/* ------------------------------------------------------------------ */
/* Products & catalog                                                  */
/* ------------------------------------------------------------------ */

export async function createProductAction(input: ProductInput): Promise<StoreActionResult<{ id: string }>> {
  const g = await guard("store.products");
  if ("error" in g) return { ok: false, error: g.error };
  const parsed = z.object({ name: z.string().trim().min(1, "Product name required"), mrp: z.coerce.number().min(0) }).safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid product" };
  try {
    const res = await createProduct(g.gymId, g.actor.userId, input);
    bumpStore("/owner/store/catalog");
    return ok(res);
  } catch (e) {
    if (e instanceof StoreError) return fail(e, "Product could not be saved.");
    const msg = e instanceof Error ? e.message : String(e);
    const causeMsg = (e as { cause?: { message?: string; code?: string } })?.cause?.message ?? "";
    const code = (e as { cause?: { code?: string } })?.cause?.code ?? "";
    console.error("[createProductAction]", e);
    if (code === "23505" || /duplicate key|unique constraint/i.test(msg + causeMsg)) {
      return { ok: false, error: "This SKU or Barcode is already used by another product." };
    }
    if (code === "42703" || /column .* does not exist/i.test(msg + causeMsg)) {
      return { ok: false, error: "Database schema update is pending (missing column). Please run db push." };
    }
    const detail = (causeMsg || msg).replace(/Failed query:[\s\S]*/i, "").trim().slice(0, 120);
    return { ok: false, error: `Product could not be saved${code ? ` (${code})` : ""}${detail ? `: ${detail}` : ". Please check the details and try again."}` };
  }
}

export async function updateProductAction(id: string, input: Partial<ProductInput>): Promise<StoreActionResult> {
  const g = await guard("store.products");
  if ("error" in g) return { ok: false, error: g.error };
  if (!uuid.safeParse(id).success) return { ok: false, error: "Invalid product id" };
  try {
    await updateProduct(g.gymId, g.actor.userId, id, input);
    bumpStore(`/owner/store/products/${id}/edit`);
    return ok(null);
  } catch (e) {
    return fail(e, "Product could not be updated. Try again.");
  }
}

export async function deleteProductAction(id: string): Promise<StoreActionResult> {
  const g = await guard("store.products");
  if ("error" in g) return { ok: false, error: g.error };
  if (!uuid.safeParse(id).success) return { ok: false, error: "Invalid product id" };
  try {
    await deleteProduct(g.gymId, g.actor.userId, id);
    bumpStore();
    return ok(null);
  } catch (e) {
    return fail(e, "Product could not be deleted.");
  }
}

export async function restoreProductAction(id: string): Promise<StoreActionResult> {
  const g = await guard("store.products");
  if ("error" in g) return { ok: false, error: g.error };
  if (!uuid.safeParse(id).success) return { ok: false, error: "Invalid product id" };
  try {
    await restoreProduct(g.gymId, g.actor.userId, id);
    bumpStore();
    return ok(null);
  } catch (e) {
    return fail(e, "Product could not be restored.");
  }
}

export async function duplicateProductAction(id: string): Promise<StoreActionResult<{ id: string }>> {
  const g = await guard("store.products");
  if ("error" in g) return { ok: false, error: g.error };
  if (!uuid.safeParse(id).success) return { ok: false, error: "Invalid product id" };
  try {
    const res = await duplicateProduct(g.gymId, g.actor.userId, id);
    bumpStore("/owner/store/catalog");
    return ok(res);
  } catch (e) {
    return fail(e, "Product could not be duplicated. Try again.");
  }
}

export async function deleteProductReviewAction(reviewId: string): Promise<StoreActionResult> {
  const g = await guard("store.products");
  if ("error" in g) return { ok: false, error: g.error };
  if (!uuid.safeParse(reviewId).success) return { ok: false, error: "Invalid review id" };
  try {
    await deleteProductReview(g.gymId, g.actor.userId, reviewId);
    bumpStore("/owner/store/catalog");
    return ok(null);
  } catch (e) {
    return fail(e, "Review could not be deleted. Try again.");
  }
}

export async function createCategoryAction(input: { name: string; parentId?: string | null; sortOrder?: number }): Promise<StoreActionResult<{ id: string }>> {
  const g = await guard("store.products");
  if ("error" in g) return { ok: false, error: g.error };
  try {
    const res = await createCategory(g.gymId, g.actor.userId, input);
    bumpStore("/owner/store/catalog");
    return ok(res);
  } catch (e) {
    return fail(e, "Category could not be saved.");
  }
}

export async function updateCategoryAction(id: string, input: { name?: string; parentId?: string | null; sortOrder?: number; isActive?: boolean }): Promise<StoreActionResult> {
  const g = await guard("store.products");
  if ("error" in g) return { ok: false, error: g.error };
  if (!uuid.safeParse(id).success) return { ok: false, error: "Invalid category id" };
  try {
    await updateCategory(g.gymId, g.actor.userId, id, input);
    bumpStore("/owner/store/catalog");
    return ok(null);
  } catch (e) {
    return fail(e, "Category could not be updated.");
  }
}

export async function deleteCategoryAction(id: string): Promise<StoreActionResult> {
  const g = await guard("store.products");
  if ("error" in g) return { ok: false, error: g.error };
  if (!uuid.safeParse(id).success) return { ok: false, error: "Invalid category id" };
  try {
    await deleteCategory(g.gymId, g.actor.userId, id);
    bumpStore("/owner/store/catalog");
    return ok(null);
  } catch (e) {
    return fail(e, "Category delete not done.");
  }
}

export async function createBrandAction(input: { name: string; logoUrl?: string | null }): Promise<StoreActionResult<{ id: string }>> {
  const g = await guard("store.products");
  if ("error" in g) return { ok: false, error: g.error };
  try {
    const res = await createBrand(g.gymId, g.actor.userId, input);
    bumpStore("/owner/store/catalog");
    return ok(res);
  } catch (e) {
    return fail(e, "Brand could not be saved.");
  }
}

export async function updateBrandAction(id: string, input: { name?: string; logoUrl?: string | null; isActive?: boolean }): Promise<StoreActionResult> {
  const g = await guard("store.products");
  if ("error" in g) return { ok: false, error: g.error };
  if (!uuid.safeParse(id).success) return { ok: false, error: "Invalid brand id" };
  try {
    await updateBrand(g.gymId, g.actor.userId, id, input);
    bumpStore("/owner/store/catalog");
    return ok(null);
  } catch (e) {
    return fail(e, "Brand could not be updated.");
  }
}

export async function deleteBrandAction(id: string): Promise<StoreActionResult> {
  const g = await guard("store.products");
  if ("error" in g) return { ok: false, error: g.error };
  if (!uuid.safeParse(id).success) return { ok: false, error: "Invalid brand id" };
  try {
    await deleteBrand(g.gymId, g.actor.userId, id);
    bumpStore("/owner/store/catalog");
    return ok(null);
  } catch (e) {
    return fail(e, "Brand could not be deleted.");
  }
}

/* ------------------------------------------------------------------ */
/* Inventory (adjustments & counts)                                    */
/* ------------------------------------------------------------------ */

export async function createAdjustmentAction(input: {
  reason: "damaged" | "expired" | "lost" | "count_mismatch" | "sample" | "other";
  note?: string | null;
  items: AdjustmentItemInput[];
}): Promise<StoreActionResult<{ id: string; status: "pending" | "approved" }>> {
  const g = await guard("store.stock.adjust");
  if ("error" in g) return { ok: false, error: g.error };
  try {
    const res = await createStockAdjustment(g.gymId, { userId: g.actor.userId, isOwner: g.actor.role === "owner" }, input);
    bumpStore();
    return ok(res);
  } catch (e) {
    return fail(e, "Adjustment could not be saved.");
  }
}

export async function decideAdjustmentAction(id: string, approve: boolean): Promise<StoreActionResult> {
  const g = await guard("store.stock.adjust");
  if ("error" in g) return { ok: false, error: g.error };
  if (!uuid.safeParse(id).success) return { ok: false, error: "Invalid adjustment id" };
  try {
    await decideStockAdjustment(g.gymId, { userId: g.actor.userId, isOwner: g.actor.role === "owner" }, id, approve);
    bumpStore();
    return ok(null);
  } catch (e) {
    return fail(e, "Adjustment decide not done.");
  }
}

export async function createStockCountAction(input: {
  note?: string | null;
  items: { productId: string; variantId?: string | null; countedQty: number }[];
}): Promise<StoreActionResult<{ id: string }>> {
  const g = await guard("store.stock.count");
  if ("error" in g) return { ok: false, error: g.error };
  try {
    const res = await createStockCount(g.gymId, { userId: g.actor.userId, isOwner: g.actor.role === "owner" }, input);
    bumpStore();
    return ok(res);
  } catch (e) {
    return fail(e, "Stock count could not be saved.");
  }
}

export async function decideStockCountAction(id: string, approve: boolean): Promise<StoreActionResult<{ adjustmentId: string | null }>> {
  const g = await guard("store.stock.count");
  if ("error" in g) return { ok: false, error: g.error };
  if (!uuid.safeParse(id).success) return { ok: false, error: "Invalid count id" };
  try {
    const res = await decideStockCount(g.gymId, { userId: g.actor.userId, isOwner: g.actor.role === "owner" }, id, approve);
    bumpStore();
    return ok(res);
  } catch (e) {
    return fail(e, "Stock count decide not done.");
  }
}

/* ------------------------------------------------------------------ */
/* POS / Sales                                                         */
/* ------------------------------------------------------------------ */

export async function checkoutAction(input: CheckoutInput): Promise<StoreActionResult<Awaited<ReturnType<typeof checkout>>>> {
  const g = await guard("store.pos");
  if ("error" in g) return { ok: false, error: g.error };
  try {
    const sale = await checkout(g.gymId, g.actor, input);
    bumpStore("/owner/store/customers");
    return ok(sale);
  } catch (e) {
    return fail(e, "Bill complete not done. Try again.");
  }
}

export async function barcodeLookupAction(code: string): Promise<StoreActionResult<{ product: ProductDetail; variantId: string | null } | null>> {
  const g = await guard("store.pos");
  if ("error" in g) return { ok: false, error: g.error };
  try {
    const res = await findByBarcode(g.gymId, code);
    return ok(res);
  } catch (e) {
    return fail(e, "Barcode lookup fail done.");
  }
}

export async function posCatalogSearchAction(q: string): Promise<StoreActionResult<import("@/lib/os/store/pos").PosCatalogRow[]>> {
  const g = await guard("store.pos");
  if ("error" in g) return { ok: false, error: g.error };
  try {
    const perms = await currentPermissions(g.user);
    const includeCost = hasPermission({ role: g.user.role, perms }, "store.cost.view");
    const { posCatalog } = await import("@/lib/os/store/pos");
    const rows = await posCatalog(g.gymId, q, { includeCost });
    return ok(rows);
  } catch (e) {
    const f = fail(e, "Products failed to load.");
    return { ok: false as const, error: f.error };
  }
}

export async function searchPosCustomersAction(q: string) {
  const g = await guard("store.pos");
  if ("error" in g) return { ok: false as const, error: g.error, data: [] };
  try {
    return ok(await searchPosCustomers(g.gymId, q));
  } catch (e) {
    const f = fail(e, "Customers failed to load.");
    return { ok: false as const, error: f.error, data: [] };
  }
}

export async function cancelSaleAction(id: string, input: { reason: string; approval?: { pin: string; managerUserId?: string | null } | null }): Promise<StoreActionResult> {
  const g = await guard("store.sales.cancel");
  if ("error" in g) return { ok: false, error: g.error };
  if (!uuid.safeParse(id).success) return { ok: false, error: "Invalid sale id" };
  try {
    await cancelSale(g.gymId, g.actor, id, input);
    bumpStore("/owner/store/sales/pending", `/owner/store/sales/${id}`);
    return ok(null);
  } catch (e) {
    return fail(e, "Sale cancel not done.");
  }
}

export async function collectPaymentAction(
  saleId: string,
  payments: { mode: Exclude<StorePaymentMode, "store_credit">; amount: number; reference?: string | null }[]
): Promise<StoreActionResult<{ paid: number; due: number; status: string }>> {
  const g = await guard("store.dues.collect");
  if ("error" in g) return { ok: false, error: g.error };
  if (!uuid.safeParse(saleId).success) return { ok: false, error: "Invalid sale id" };
  try {
    const res = await collectPayment(g.gymId, g.actor, saleId, payments);
    bumpStore("/owner/store/sales/pending", `/owner/store/sales/${saleId}`);
    return ok(res);
  } catch (e) {
    return fail(e, "Payment collect not done.");
  }
}

export async function createSaleReturnAction(input: ReturnInput): Promise<StoreActionResult<Awaited<ReturnType<typeof createSaleReturn>>>> {
  const g = await guard("store.sales.refund");
  if ("error" in g) return { ok: false, error: g.error };
  try {
    const res = await createSaleReturn(g.gymId, g.actor, input);
    bumpStore("/owner/store/sales/returns", `/owner/store/sales/${input.saleId}`, "/owner/store/inventory");
    return ok(res);
  } catch (e) {
    return fail(e, "Return process not done.");
  }
}

export async function saveHeldBillAction(input: {
  label?: string | null;
  customerId?: string | null;
  cartJson: unknown;
  note?: string | null;
}): Promise<StoreActionResult<{ id: string }>> {
  const g = await guard("store.pos");
  if ("error" in g) return { ok: false, error: g.error };
  try {
    return ok(await saveHeldBill(g.gymId, g.actor.userId, input));
  } catch (e) {
    return fail(e, "Held bill could not be saved.");
  }
}

export async function listHeldBillsAction() {
  const g = await guard("store.pos");
  if ("error" in g) return { ok: false as const, error: g.error, data: [] };
  try {
    return ok(await listHeldBills(g.gymId, g.actor.userId));
  } catch {
    return { ok: false as const, error: "Held bills failed to load", data: [] };
  }
}

export async function deleteHeldBillAction(id: string): Promise<StoreActionResult> {
  const g = await guard("store.pos");
  if ("error" in g) return { ok: false, error: g.error };
  if (!uuid.safeParse(id).success) return { ok: false, error: "Invalid bill id" };
  try {
    await deleteHeldBill(g.gymId, g.actor.userId, id, g.actor.role === "owner");
    return ok(null);
  } catch (e) {
    return fail(e, "Held bill could not be deleted.");
  }
}

export async function listCreditNotesAction(customerId?: string) {
  const g = await guard("store.pos");
  if ("error" in g) return { ok: false as const, error: g.error, data: [] };
  try {
    return ok(await listCreditNotes(g.gymId, { customerId, activeOnly: true }));
  } catch {
    return { ok: false as const, error: "Credit notes failed to load", data: [] };
  }
}

/* ------------------------------------------------------------------ */
/* Customers                                                           */
/* ------------------------------------------------------------------ */

export async function createCustomerAction(input: {
  name: string;
  phone?: string | null;
  email?: string | null;
  creditLimit?: number;
  creditDays?: number;
  notes?: string | null;
}): Promise<StoreActionResult<{ id: string; existing: boolean }>> {
  const g = await guard("store.customers");
  if ("error" in g) return { ok: false, error: g.error };
  try {
    const res = await createCustomer(g.gymId, g.actor.userId, input);
    revalidatePath("/owner/store/customers");
    return ok(res);
  } catch (e) {
    return fail(e, "Customer could not be saved.");
  }
}

export async function updateCustomerAction(
  id: string,
  input: { name?: string | null; phone?: string | null; email?: string | null; creditLimit?: number; creditDays?: number; notes?: string | null }
): Promise<StoreActionResult> {
  const g = await guard("store.customers");
  if ("error" in g) return { ok: false, error: g.error };
  if (!uuid.safeParse(id).success) return { ok: false, error: "Invalid customer id" };
  try {
    await updateCustomer(g.gymId, g.actor.userId, id, input);
    revalidatePath("/owner/store/customers");
    return ok(null);
  } catch (e) {
    return fail(e, "Customer could not be updated.");
  }
}

/* ------------------------------------------------------------------ */
/* Suppliers / Purchases / Purchase Orders                             */
/* ------------------------------------------------------------------ */

export async function createSupplierAction(input: SupplierInput): Promise<StoreActionResult<{ id: string }>> {
  const g = await guard("store.suppliers");
  if ("error" in g) return { ok: false, error: g.error };
  try {
    const res = await createSupplier(g.gymId, g.actor.userId, input);
    bumpStore("/owner/store/suppliers", "/owner/store/purchases/new");
    return ok(res);
  } catch (e) {
    return fail(e, "Supplier could not be saved.");
  }
}

export async function updateSupplierAction(id: string, input: Partial<SupplierInput>): Promise<StoreActionResult> {
  const g = await guard("store.suppliers");
  if ("error" in g) return { ok: false, error: g.error };
  if (!uuid.safeParse(id).success) return { ok: false, error: "Invalid supplier id" };
  try {
    await updateSupplier(g.gymId, g.actor.userId, id, input);
    bumpStore("/owner/store/suppliers");
    return ok(null);
  } catch (e) {
    return fail(e, "Supplier could not be updated.");
  }
}

export async function deleteSupplierAction(id: string): Promise<StoreActionResult> {
  const g = await guard("store.suppliers");
  if ("error" in g) return { ok: false, error: g.error };
  if (!uuid.safeParse(id).success) return { ok: false, error: "Invalid supplier id" };
  try {
    await deleteSupplier(g.gymId, g.actor.userId, id);
    bumpStore("/owner/store/suppliers");
    return ok(null);
  } catch (e) {
    return fail(e, "Supplier could not be deleted.");
  }
}

export async function createSupplierPaymentAction(input: {
  supplierId: string;
  amount: number;
  mode: "cash" | "upi" | "card" | "netbanking" | "cheque" | "online";
  paidOn?: string;
  reference?: string | null;
  note?: string | null;
  allocations?: { purchaseId: string; amount: number }[];
}): Promise<StoreActionResult<{ id: string; paymentNo: string; unallocated: number }>> {
  const g = await guard("store.purchase");
  if ("error" in g) return { ok: false, error: g.error };
  try {
    const res = await createSupplierPayment(g.gymId, g.actor.userId, input);
    bumpStore("/owner/store/suppliers", "/owner/store/purchases", "/owner/store/reports");
    return ok(res);
  } catch (e) {
    return fail(e, "Supplier payment could not be saved.");
  }
}

export async function allocateSupplierPaymentAction(
  paymentId: string,
  allocations: { purchaseId: string; amount: number }[]
): Promise<StoreActionResult> {
  const g = await guard("store.purchase");
  if ("error" in g) return { ok: false, error: g.error };
  if (!uuid.safeParse(paymentId).success) return { ok: false, error: "Invalid payment id" };
  try {
    await allocateSupplierPayment(g.gymId, g.actor.userId, paymentId, allocations);
    bumpStore("/owner/store/suppliers", "/owner/store/purchases");
    return ok(null);
  } catch (e) {
    return fail(e, "Payment allocate not done.");
  }
}

export async function createPurchaseAction(input: PurchaseInput): Promise<StoreActionResult<{ id: string; purchaseNo: string; total: number; paid: number; due: number }>> {
  const g = await guard("store.purchase");
  if ("error" in g) return { ok: false, error: g.error };
  try {
    const res = await createPurchase(g.gymId, g.actor.userId, input);
    bumpStore("/owner/store/purchases", "/owner/store/purchases/orders", "/owner/store/inventory");
    return ok(res);
  } catch (e) {
    return fail(e, "Purchase could not be saved.");
  }
}

export async function cancelPurchaseAction(id: string, reason: string): Promise<StoreActionResult> {
  const g = await guard("store.purchase");
  if ("error" in g) return { ok: false, error: g.error };
  if (!uuid.safeParse(id).success) return { ok: false, error: "Invalid purchase id" };
  try {
    await cancelPurchase(g.gymId, g.actor.userId, id, reason);
    bumpStore("/owner/store/purchases", "/owner/store/inventory");
    return ok(null);
  } catch (e) {
    return fail(e, "Purchase cancel not done.");
  }
}

export async function createPurchaseReturnAction(input: {
  purchaseId: string;
  reason?: string | null;
  settlement?: "adjust_payable" | "refund" | "credit_note";
  returnDate?: string;
  items: { purchaseItemId: string; batchId?: string | null; qty: number; rate?: number }[];
}): Promise<StoreActionResult<{ id: string; returnNo: string; total: number }>> {
  const g = await guard("store.purchase");
  if ("error" in g) return { ok: false, error: g.error };
  try {
    const res = await createPurchaseReturn(g.gymId, { userId: g.actor.userId, isOwner: g.actor.role === "owner" }, input);
    bumpStore("/owner/store/purchases", "/owner/store/inventory");
    return ok(res);
  } catch (e) {
    return fail(e, "Purchase return could not be saved.");
  }
}

export async function createPurchaseOrderAction(input: {
  supplierId: string;
  expectedDate?: string | null;
  notes?: string | null;
  terms?: string | null;
  items: { productId: string; variantId?: string | null; qty: number; rate: number; gstPercent?: number }[];
}): Promise<StoreActionResult<{ id: string; poNo: string; total: number }>> {
  const g = await guard("store.purchase");
  if ("error" in g) return { ok: false, error: g.error };
  try {
    const res = await createPurchaseOrder(g.gymId, g.actor.userId, input);
    bumpStore("/owner/store/purchases/orders");
    return ok(res);
  } catch (e) {
    return fail(e, "Purchase order could not be saved.");
  }
}

export async function setPurchaseOrderStatusAction(id: string, status: "draft" | "sent" | "cancelled"): Promise<StoreActionResult> {
  const g = await guard("store.purchase");
  if ("error" in g) return { ok: false, error: g.error };
  if (!uuid.safeParse(id).success) return { ok: false, error: "Invalid PO id" };
  try {
    await setPurchaseOrderStatus(g.gymId, g.actor.userId, id, status);
    bumpStore("/owner/store/purchases/orders");
    return ok(null);
  } catch (e) {
    return fail(e, "PO status could not be updated.");
  }
}

/* ------------------------------------------------------------------ */
/* Store expenses                                                      */
/* ------------------------------------------------------------------ */

export async function createStoreExpenseAction(input: {
  category: string;
  amount: number;
  date?: string;
  mode: StoreExpenseMode;
  vendor?: string | null;
  receiptUrl?: string | null;
  notes?: string | null;
}): Promise<StoreActionResult<{ id: string }>> {
  const g = await guard("store.expenses");
  if ("error" in g) return { ok: false, error: g.error };
  try {
    const res = await createStoreExpense(g.gymId, g.actor.userId, input);
    bumpStore("/owner/store/expenses");
    return ok(res);
  } catch (e) {
    return fail(e, "Expense could not be saved.");
  }
}

export async function deleteStoreExpenseAction(id: string): Promise<StoreActionResult> {
  const g = await guard("store.expenses");
  if ("error" in g) return { ok: false, error: g.error };
  if (!uuid.safeParse(id).success) return { ok: false, error: "Invalid expense id" };
  try {
    await deleteStoreExpense(g.gymId, g.actor.userId, id);
    bumpStore("/owner/store/expenses");
    return ok(null);
  } catch (e) {
    return fail(e, "Expense could not be deleted.");
  }
}

export async function updateStoreExpenseAction(
  id: string,
  input: { category?: string; amount?: number; date?: string; mode?: StoreExpenseMode; vendor?: string | null; receiptUrl?: string | null; notes?: string | null }
): Promise<StoreActionResult> {
  const g = await guard("store.expenses");
  if ("error" in g) return { ok: false, error: g.error };
  if (!uuid.safeParse(id).success) return { ok: false, error: "Invalid expense id" };
  try {
    await updateStoreExpense(g.gymId, g.actor.userId, id, input);
    bumpStore("/owner/store/expenses", "/owner/store/reports");
    return ok(null);
  } catch (e) {
    return fail(e, "Expense could not be updated.");
  }
}

/* ------------------------------------------------------------------ */
/* Settings + manager PIN                                              */
/* ------------------------------------------------------------------ */

export async function updateStoreSettingsAction(patch: Partial<Record<keyof StoreSettings, unknown>>): Promise<StoreActionResult<StoreSettings>> {
  const g = await guard("store.settings");
  if ("error" in g) return { ok: false, error: g.error };
  try {
    if (patch.discountMaxByRole !== undefined || patch.payModes !== undefined) {
      if (g.actor.role !== "owner") return { ok: false, error: "Only the owner can change payment modes / discount rules" };
    }
    const res = await withTenant(g.gymId, (tx) => updateStoreSettings(tx, g.gymId, g.actor.userId, patch));
    bumpStore("/owner/store/settings");
    return ok(res);
  } catch (e) {
    return fail(e, "Settings could not be saved.");
  }
}

export async function saveStoreCouponAction(input: CouponInput): Promise<StoreActionResult<{ id: string }>> {
  const g = await guard("store.settings");
  if ("error" in g) return { ok: false, error: g.error };
  try {
    const res = await saveCoupon(g.gymId, input);
    bumpStore("/owner/store/orders");
    return ok(res);
  } catch (e) {
    return fail(e, "Coupon could not be saved.");
  }
}

export async function deleteStoreCouponAction(id: string): Promise<StoreActionResult> {
  const g = await guard("store.settings");
  if ("error" in g) return { ok: false, error: g.error };
  try {
    await deleteCoupon(g.gymId, id);
    bumpStore("/owner/store/orders");
    return ok(null);
  } catch (e) {
    return fail(e, "Coupon could not be deleted.");
  }
}

export async function setApprovalPinAction(pin: string): Promise<StoreActionResult> {  const g = await guard("store.settings");
  if ("error" in g) return { ok: false, error: g.error };
  const p = String(pin ?? "").trim();
  if (!/^\d{4,6}$/.test(p)) return { ok: false, error: "PIN 4 se 6 digits ka hona is required" };
  try {
    const updated = await withTenant(g.gymId, async (tx) => {
      return tx
        .update(staff)
        .set({ approvalPinHash: hashPin(p), approvalPinFailedAttempts: 0, approvalPinLockedUntil: null })
        .where(and(eq(staff.gymId, g.gymId), eq(staff.userId, g.actor.userId)))
        .returning({ id: staff.id });
    });
    if (!updated.length) {
      return { ok: false, error: "only staff account ka approval PIN set ho can (owner ko PIN is required not)" };
    }
    bumpStore("/owner/store/settings");
    return ok(null);
  } catch (e) {
    return fail(e, "PIN could not be saved.");
  }
}

export async function clearApprovalPinAction(): Promise<StoreActionResult> {
  const g = await guard("store.settings");
  if ("error" in g) return { ok: false, error: g.error };
  try {
    await withTenant(g.gymId, (tx) =>
      tx
        .update(staff)
        .set({ approvalPinHash: null, approvalPinFailedAttempts: 0, approvalPinLockedUntil: null })
        .where(and(eq(staff.gymId, g.gymId), eq(staff.userId, g.actor.userId)))
    );
    bumpStore("/owner/store/settings");
    return ok(null);
  } catch (e) {
    return fail(e, "PIN clear not done.");
  }
}

export async function setStaffDiscountLimitAction(staffId: string, limit: number): Promise<StoreActionResult> {
  const user = await requirePermission("store.settings");
  if (user.role !== "owner") return { ok: false, error: "only owner staff discount limit set kar can" };
  if (!user.gymId) return { ok: false, error: "No gym is assigned to this account" };
  if (!isDbConfigured()) return { ok: false, error: "Database is not configured yet." };
  if (!uuid.safeParse(staffId).success) return { ok: false, error: "Invalid staff id" };
  const lim = Number(limit);
  if (!Number.isFinite(lim) || lim < 0 || lim > 100) return { ok: false, error: "Limit 0 se 100% ke beech honi is required" };
  try {
    await withTenant(user.gymId, (tx) =>
      tx
        .update(staff)
        .set({ storeDiscountLimit: lim.toFixed(2) })
        .where(and(eq(staff.id, staffId), eq(staff.gymId, user.gymId!)))
    );
    revalidatePath("/owner/store/settings");
    return ok(null);
  } catch (e) {
    return fail(e, "Discount limit could not be saved.");
  }
}

/** Enabled flag helper for menu-level gating in server components. */
export async function canStore(perm: Permission): Promise<boolean> {
  const user = await requirePermission("store.dashboard");
  const perms = await import("@/lib/auth/service").then((m) => m.permissionsForUser(user));
  return hasPermission({ role: user.role, perms }, perm);
}
