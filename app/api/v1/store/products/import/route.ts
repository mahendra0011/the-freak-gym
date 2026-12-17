import * as XLSX from "xlsx";
import { apiError } from "@/lib/auth/guard";
import { canDo, okJson, storeApiError, storeApiGuard } from "@/lib/os/store/api";
import { listBrands, listCategories } from "@/lib/os/store/catalog";
import { StoreError } from "@/lib/os/store/core";
import { createProduct, listProducts, updateProduct, type ProductInput, type ProductUnit } from "@/lib/os/store/products";

type Row = Record<string, unknown>;

const UNIT_VALUES: ProductUnit[] = ["pcs", "kg", "g", "packet", "bottle", "box", "pair", "set"];

function pick(row: Row, ...keys: string[]): unknown {
  const norm = new Map<string, unknown>();
  for (const [k, v] of Object.entries(row)) norm.set(k.trim().toLowerCase().replace(/[\s-]+/g, "_"), v);
  for (const key of keys) {
    const v = norm.get(key.toLowerCase());
    if (v !== undefined && v !== "") return v;
  }
  return undefined;
}

function str(v: unknown): string {
  return v == null ? "" : String(v).trim();
}

function numOrNull(v: unknown): number | null {
  if (v === undefined || v === null || v === "") return null;
  const n = Number(String(v).replace(/[₹,\s]/g, ""));
  return Number.isFinite(n) ? n : null;
}

/**
 * POST /api/v1/store/products/import
 * Body: multipart/form-data with `file` (CSV/XLSX), optional `dryRun=1`, OR JSON
 * `{ rows: [...], dryRun?: boolean }`.
 * Template columns: name*, sku, barcode, category, brand, unit, mrp*, selling_price,
 * cost_price, gst_percent, hsn_code, opening_stock, reorder_level, status.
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
      // Parse se pehle size cap - huge file memory me poora na aaye.
      if (file.size > 5 * 1024 * 1024) return apiError(413, "FILE_TOO_LARGE", "File 5 MB se badi hai");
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
    if (!rows.length) return apiError(422, "EMPTY", "Koi row nahi mili");
    if (rows.length > 1000) return apiError(422, "TOO_MANY_ROWS", "Ek baar mein max 1000 rows import ho sakti hain");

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
      const catName = str(pick(raw, "category", "category_name"));
      let categoryId: string | null = null;
      if (catName) {
        const cid = catByName.get(catName.toLowerCase());
        if (!cid) {
          errors.push({ row: rowNo, field: "category", message: `Category not found: ${catName}` });
          return;
        }
        categoryId = cid;
      }
      const brandName = str(pick(raw, "brand", "brand_name"));
      let brandId: string | null = null;
      if (brandName) {
        const bid = brandByName.get(brandName.toLowerCase());
        if (!bid) {
          errors.push({ row: rowNo, field: "brand", message: `Brand not found: ${brandName}` });
          return;
        }
        brandId = bid;
      }
      const unitRaw = str(pick(raw, "unit")).toLowerCase();
      const unit = (UNIT_VALUES.includes(unitRaw as ProductUnit) ? unitRaw : "pcs") as ProductUnit;
      const statusRaw = str(pick(raw, "status")).toLowerCase();
      const stock = numOrNull(pick(raw, "opening_stock", "stock", "qty")) ?? 0;
      const gst = numOrNull(pick(raw, "gst_percent", "gst")) ?? 0;
      const selling = numOrNull(pick(raw, "selling_price", "price")) ?? mrp;
      const cost = numOrNull(pick(raw, "cost_price", "cost", "purchase_price")) ?? 0;
      const reorder = numOrNull(pick(raw, "reorder_level", "low_stock_at")) ?? undefined;
      const input: ProductInput = {
        name,
        sku,
        barcode: str(pick(raw, "barcode")) || null,
        categoryId,
        brandId,
        description: str(pick(raw, "description")) || null,
        unit,
        mrp,
        sellingPrice: selling,
        costPrice: canCost ? cost : undefined,
        gstPercent: gst,
        hsnCode: str(pick(raw, "hsn_code", "hsn")) || null,
        stock: Math.max(0, stock),
        ...(reorder !== undefined ? { reorderLevel: reorder } : {}),
        status: statusRaw === "inactive" ? "inactive" : "active",
      };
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
    return storeApiError(e, "Import fail hua");
  }
}
