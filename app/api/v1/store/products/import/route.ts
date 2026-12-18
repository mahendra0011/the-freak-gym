import * as XLSX from "xlsx";
import { apiError } from "@/lib/auth/guard";
import { canDo, okJson, storeApiError, storeApiGuard } from "@/lib/os/store/api";
import { listBrands, listCategories } from "@/lib/os/store/catalog";
import { StoreError } from "@/lib/os/store/core";
import { createProduct, listProducts, updateProduct, type ProductInput, type ProductUnit } from "@/lib/os/store/products";

type Row = Record<string, unknown>;

const UNIT_VALUES: ProductUnit[] = ["pcs", "kg", "g", "packet", "bottle", "box", "pair", "set"];

function normKey(k: string): string {
  return k.trim().toLowerCase().replace(/[\s-]+/g, "_");
}

function pick(row: Row, ...keys: string[]): unknown {
  const norm = new Map<string, unknown>();
  for (const [k, v] of Object.entries(row)) norm.set(normKey(k), v);
  for (const key of keys) {
    const v = norm.get(key.toLowerCase());
    if (v !== undefined && v !== "") return v;
  }
  return undefined;
}

/** True when the sheet actually has one of these columns (even if the cell is blank). */
function has(row: Row, ...keys: string[]): boolean {
  for (const k of Object.keys(row)) {
    if (keys.includes(normKey(k))) return true;
  }
  return false;
}

function str(v: unknown): string {
  return v == null ? "" : String(v).trim();
}

function numOrNull(v: unknown): number | null {
  if (v === undefined || v === null || v === "") return null;
  const n = Number(String(v).replace(/[₹,\s]/g, ""));
  return Number.isFinite(n) ? n : null;
}

function boolOrNull(v: unknown): boolean | null {
  if (v === undefined || v === null || String(v).trim() === "") return null;
  const s = String(v).trim().toLowerCase();
  if (["1", "true", "yes", "y", "on", "active", "visible", "show"].includes(s)) return true;
  if (["0", "false", "no", "n", "off", "inactive", "hidden", "hide"].includes(s)) return false;
  return null;
}

/**
 * POST /api/v1/store/products/import
 * Body: multipart/form-data with `file` (CSV/XLSX), optional `dryRun=1`, OR JSON
 * `{ rows: [...], dryRun?: boolean }`.
 * Template columns: name*, sku, barcode, category, brand, unit, mrp*, selling_price,
 * member_price, cost_price, gst_percent, hsn_code, opening_stock, reorder_level,
 * show_in_member_app, is_free_with_plan, status, description, key_info, food_type.
 * Only columns present in the sheet are changed on update (blank cells never wipe data).
 */
export async function POST(req: Request) {
  const ctx = await storeApiGuard("store.products");
  if ("response" in ctx) return ctx.response;
  const canCost = canDo(ctx, "store.cost.view");
  try {
    const ct = req.headers.get("content-type") ?? "";
    let rows: Row[] = [];
    let dryRun = new URL(req.url).searchParams.get("dryRun") === "1";
    if (ct.includes("multipart/form-data")) {
      const form = await req.formData();
      const file = form.get("file");
      if (!file || typeof file === "string") return apiError(422, "FILE_REQUIRED", "CSV/XLSX file required");
      // Size cap before parsing so a huge file is not loaded fully into memory.
      if (file.size > 5 * 1024 * 1024) return apiError(413, "FILE_TOO_LARGE", "File must be 5 MB or smaller");
      dryRun = dryRun || str(form.get("dryRun")) === "1" || str(form.get("dryRun")) === "true";
      const buf = Buffer.from(await file.arrayBuffer());
      const wb = XLSX.read(buf, { type: "buffer" });
      const sheet = wb.Sheets[wb.SheetNames[0]];
      rows = sheet ? (XLSX.utils.sheet_to_json(sheet, { defval: "" }) as Row[]) : [];
    } else {
      if (!ct.includes("application/json")) return apiError(415, "UNSUPPORTED_MEDIA_TYPE", "Send JSON or multipart/form-data");
      const body = (await req.json()) as { rows?: unknown; dryRun?: unknown };
      rows = Array.isArray(body.rows) ? (body.rows as Row[]) : [];
      dryRun = dryRun || Boolean(body.dryRun);
    }
    if (!rows.length) return apiError(422, "EMPTY", "No rows found in the file");
    if (rows.length > 1000) return apiError(422, "TOO_MANY_ROWS", "Maximum 1000 rows can be imported at once");

    const [cats, brands, existing] = await Promise.all([
      listCategories(ctx.gymId),
      listBrands(ctx.gymId),
      listProducts(ctx.gymId, { status: "all", limit: 5000 }),
    ]);
    const catByName = new Map(cats.map((c) => [c.name.trim().toLowerCase(), c.id]));
    const brandByName = new Map(brands.map((b) => [b.name.trim().toLowerCase(), b.id]));
    const existingBySku = new Map(existing.filter((p) => p.sku).map((p) => [p.sku!.trim().toLowerCase(), p.id]));
    const seenSku = new Set<string>();

    const errors: { row: number; field: string; message: string }[] = [];
    const valid: { row: number; sku: string | null; input: ProductInput }[] = [];

    rows.forEach((raw, idx) => {
      const rowNo = idx + 2; // header is row 1
      const name = str(pick(raw, "name", "product_name", "product"));
      if (!name) {
        errors.push({ row: rowNo, field: "name", message: "Name required" });
        return;
      }
      const mrp = numOrNull(pick(raw, "mrp"));
      if (mrp === null || mrp < 0) {
        errors.push({ row: rowNo, field: "mrp", message: "Valid MRP required" });
        return;
      }
      const sku = str(pick(raw, "sku")) || null;
      if (sku) {
        const key = sku.toLowerCase();
        if (seenSku.has(key)) {
          errors.push({ row: rowNo, field: "sku", message: `Duplicate SKU in file: ${sku}` });
          return;
        }
        seenSku.add(key);
      }

      // Category: only touched when the column exists; blank clears, unknown name is an error.
      let categoryId: string | null | undefined;
      if (has(raw, "category", "category_name")) {
        const catName = str(pick(raw, "category", "category_name"));
        if (catName) {
          const cid = catByName.get(catName.toLowerCase());
          if (!cid) {
            errors.push({ row: rowNo, field: "category", message: `Category not found: ${catName}` });
            return;
          }
          categoryId = cid;
        } else {
          categoryId = null;
        }
      }

      // Brand: same presence-aware rule.
      let brandId: string | null | undefined;
      if (has(raw, "brand", "brand_name")) {
        const brandName = str(pick(raw, "brand", "brand_name"));
        if (brandName) {
          const bid = brandByName.get(brandName.toLowerCase());
          if (!bid) {
            errors.push({ row: rowNo, field: "brand", message: `Brand not found: ${brandName}` });
            return;
          }
          brandId = bid;
        } else {
          brandId = null;
        }
      }

      const input: ProductInput = { name, mrp };

      if (has(raw, "sku")) input.sku = sku;
      if (has(raw, "barcode")) input.barcode = str(pick(raw, "barcode")) || null;
      if (categoryId !== undefined) input.categoryId = categoryId;
      if (brandId !== undefined) input.brandId = brandId;
      if (has(raw, "description")) input.description = str(pick(raw, "description")) || null;
      if (has(raw, "key_info")) input.keyInfo = str(pick(raw, "key_info")) || null;

      if (has(raw, "unit")) {
        const unitRaw = str(pick(raw, "unit")).toLowerCase();
        input.unit = (UNIT_VALUES.includes(unitRaw as ProductUnit) ? unitRaw : "pcs") as ProductUnit;
      }
      const selling = numOrNull(pick(raw, "selling_price", "price"));
      if (selling !== null) input.sellingPrice = selling;
      const memberPrice = numOrNull(pick(raw, "member_price", "member price"));
      if (has(raw, "member_price")) input.memberPrice = memberPrice;
      const cost = numOrNull(pick(raw, "cost_price", "cost", "purchase_price"));
      if (canCost && cost !== null) input.costPrice = cost;
      const gst = numOrNull(pick(raw, "gst_percent", "gst"));
      if (gst !== null) input.gstPercent = gst;
      if (has(raw, "hsn_code", "hsn")) input.hsnCode = str(pick(raw, "hsn_code", "hsn")) || null;
      const stock = numOrNull(pick(raw, "opening_stock", "stock", "qty"));
      if (stock !== null) input.stock = Math.max(0, stock);
      const reorder = numOrNull(pick(raw, "reorder_level", "low_stock_at"));
      if (reorder !== null) input.reorderLevel = reorder;
      if (has(raw, "show_in_member_app", "show_in_member_app", "member_app", "member_app_visible")) {
        const visible = boolOrNull(pick(raw, "show_in_member_app", "member_app", "member_app_visible"));
        if (visible !== null) input.showInMemberApp = visible;
      }
      if (has(raw, "is_free_with_plan", "free_with_plan")) {
        const free = boolOrNull(pick(raw, "is_free_with_plan", "free_with_plan"));
        if (free !== null) input.isFreeWithPlan = free;
      }
      const foodType = str(pick(raw, "food_type", "food")).toLowerCase();
      if (foodType) input.foodType = foodType;
      const statusRaw = str(pick(raw, "status")).toLowerCase();
      if (statusRaw) input.status = statusRaw === "inactive" ? "inactive" : "active";

      valid.push({ row: rowNo, sku, input });
    });

    if (dryRun) {
      return okJson({ dryRun: true, total: rows.length, valid: valid.length, errors, preview: valid.slice(0, 20).map((v) => ({ row: v.row, name: v.input.name, sku: v.sku })) });
    }

    let created = 0;
    let updated = 0;
    for (const v of valid) {
      try {
        const existingId = v.sku ? existingBySku.get(v.sku.toLowerCase()) : undefined;
        if (existingId) {
          const { stock: _s, ...patch } = v.input;
          void _s;
          await updateProduct(ctx.gymId, ctx.user.id, existingId, patch);
          updated++;
        } else {
          await createProduct(ctx.gymId, ctx.user.id, v.input);
          created++;
        }
      } catch (e) {
        errors.push({ row: v.row, field: "row", message: e instanceof StoreError ? e.message : "Row insert failed" });
      }
    }
    return okJson({ dryRun: false, total: rows.length, created, updated, valid: valid.length, errors });
  } catch (e) {
    return storeApiError(e, "Import failed");
  }
}
