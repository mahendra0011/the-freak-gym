import { and, asc, count, desc, eq, gte, inArray, isNotNull, isNull, ne, or, sql } from "drizzle-orm";
import type { Db } from "@/lib/db/client";
import { withTenant } from "@/lib/db/client";
import {
  members,
  orderItems,
  orders,
  productImages,
  productReviews,
  productVariants,
  products,
  saleItems,
  sales,
  stockBatches,
  stockMovements,
  storeBrands,
  storeCategories,
  users,
} from "@/lib/db/schema";
import { audit, getStoreSettings, likePattern, money, qty3, StoreError, toNum } from "./core";
import { FOOD_TYPES, GOAL_TAGS } from "./card";

export type ProductUnit = "pcs" | "kg" | "g" | "packet" | "bottle" | "box" | "pair" | "set";

const GOAL_TAG_VALUES = new Set<string>(GOAL_TAGS.map((g) => g.value));

export function cleanGoalTags(tags: unknown): string[] {
  if (!Array.isArray(tags)) return [];
  return Array.from(new Set(tags.filter((t): t is string => typeof t === "string" && GOAL_TAG_VALUES.has(t))));
}

const FOOD_TYPE_VALUES = new Set<string>(FOOD_TYPES.map((f) => f.value));

export function cleanFoodType(v: unknown): string {
  return typeof v === "string" && FOOD_TYPE_VALUES.has(v) ? v : "na";
}

/** Smart default: GST % by category name (supplements 18%, apparel 5%, other 12%). */
export function defaultGstForCategory(categoryName: string | null | undefined): number {
  const n = (categoryName ?? "").toLowerCase();
  if (!n.trim()) return 0;
  if (/protein|creatine|vitamin|supplement|nutrition|amino|pre.?workout|mass|gainer|bcaa|omega|fish oil|fat burner/.test(n)) return 18;
  if (/apparel|clothing|t.?shirt|shoe|footwear|wear|cloth/.test(n)) return 5;
  return 12;
}

/** Smart default: supplements (protein/creatine/vitamins) need expiry tracking. */
export function defaultTrackExpiryForCategory(categoryName: string | null | undefined): boolean {
  const n = (categoryName ?? "").toLowerCase();
  return /protein|creatine|vitamin|supplement|nutrition|amino|pre.?workout|mass|gainer|bcaa|omega|fish oil|fat burner/.test(n);
}

export type VariantInput = {
  id?: string;
  name: string;
  attributesJson?: Record<string, unknown>;
  sku?: string | null;
  barcode?: string | null;
  mrp?: number;
  price: number;
  costPrice?: number;
  stock?: number;
  reorderLevel?: number;
  isActive?: boolean;
};

export type ProductInput = {
  name: string;
  sku?: string | null;
  barcode?: string | null;
  mrp: number;
  sellingPrice?: number;
  costPrice?: number;
  gstPercent?: number;
  hsnCode?: string | null;
  stock?: number;
  reorderLevel?: number;
  categoryId?: string | null;
  brandId?: string | null;
  description?: string | null;
  unit?: ProductUnit;
  taxInclusive?: boolean;
  trackExpiry?: boolean;
  trackBatch?: boolean;
  allowNegativeStock?: boolean;
  maxDiscount?: number | null;
  trainerCommission?: number;
  /** Special price for verified members (walk-ins pay selling price). */
  memberPrice?: number | null;
  /** Goal tags e.g. ["muscle_gain","fat_loss"]. */
  goalTags?: string[];
  /** veg | nonveg | egg | na */
  foodType?: string;
  servingsPerContainer?: number | null;
  keyInfo?: string | null;
  isBestSeller?: boolean;
  isAuthentic?: boolean;
  isCombo?: boolean;
  verifyUrl?: string | null;
  showInMemberApp?: boolean;
  isFreeWithPlan?: boolean;
  status?: "active" | "inactive";
  /** Opening batch (used when stock > 0 on create). */
  batchNo?: string | null;
  expiryDate?: string | null;
  images?: string[];
  variants?: VariantInput[];
};

export type VariantRow = {
  id: string;
  name: string;
  attributesJson: Record<string, unknown>;
  sku: string | null;
  barcode: string | null;
  mrp: number;
  price: number;
  costPrice: number;
  avgCost: number;
  stock: number;
  reorderLevel: number;
  isActive: boolean;
};

/** Lightweight variant info used by product cards (flavour / size chips). */
export type ProductCardVariant = {
  id: string;
  name: string;
  flavour: string | null;
  size: string | null;
  price: number;
  mrp: number;
  stock: number;
  barcode: string | null;
};

/** Extract flavour / size chip labels from a variant's attributes (or its name). */
export function variantChips(v: { name: string; attributesJson?: unknown }): { flavour: string | null; size: string | null } {
  const attrs = (v.attributesJson && typeof v.attributesJson === "object" ? v.attributesJson : {}) as Record<string, unknown>;
  const pick = (...keys: string[]): string | null => {
    for (const k of keys) {
      const val = attrs[k];
      if (typeof val === "string" && val.trim()) return val.trim();
    }
    return null;
  };
  let flavour = pick("flavour", "flavor");
  let size = pick("size", "weight", "pack");
  if (!flavour && !size) {
    // Legacy variants only have a name like "Chocolate 1kg" — try to split into flavour + size.
    const m = v.name.trim().match(/^(.*?)[\s,-]+(\d+(?:\.\d+)?\s*(?:kg|g|gm|lb|lbs|ml|l|pcs|srv|servings|caps|tabs))$/i);
    if (m) {
      flavour = m[1].trim() || null;
      size = m[2].trim();
    } else {
      flavour = v.name.trim() || null;
    }
  }
  return { flavour, size };
}

export type ProductListRow = {
  id: string;
  name: string;
  sku: string | null;
  barcode: string | null;
  mrp: number;
  sellingPrice: number;
  costPrice: number;
  avgCost: number;
  gstPercent: number;
  hsnCode: string | null;
  stock: number;
  reorderLevel: number;
  low: boolean;
  unit: string;
  status: "active" | "inactive";
  categoryId: string | null;
  categoryName: string | null;
  brandId: string | null;
  brandName: string | null;
  taxInclusive: boolean;
  trackExpiry: boolean;
  trackBatch: boolean;
  allowNegativeStock: boolean;
  maxDiscount: number | null;
  trainerCommission: number;
  memberPrice: number | null;
  goalTags: string[];
  foodType: string;
  servingsPerContainer: number | null;
  keyInfo: string | null;
  isBestSeller: boolean;
  isAuthentic: boolean;
  isCombo: boolean;
  verifyUrl: string | null;
  showInMemberApp: boolean;
  isFreeWithPlan: boolean;
  description: string | null;
  hasVariants: boolean;
  variantCount: number;
  /** Primary (first) product image URL, used by cards. */
  imageUrl: string | null;
  /** Ordered image URLs (index 0 = Main image, index 1..3 = up to 3 sub-images). */
  imageUrls: string[];
  /** Earliest expiry among in-stock batches (FEFO), ISO date or null. */
  earliestExpiry: string | null;
  earliestBatchNo: string | null;
  /** Active variants with flavour/size chips (empty for simple products). */
  cardVariants: ProductCardVariant[];
  /** Set when the product is in Trash (soft-deleted). */
  deletedAt: string | null;
  createdAt: string;
  updatedAt: string;
};

export type ProductDetail = ProductListRow & {
  images: { id: string; url: string; sortOrder: number }[];
  variants: VariantRow[];
};

const PRODUCT_SELECT = {
  id: products.id,
  name: products.name,
  sku: products.sku,
  barcode: products.barcode,
  mrp: products.mrp,
  sellingPrice: products.sellingPrice,
  costPrice: products.costPrice,
  avgCost: products.avgCost,
  gstPercent: products.gstPercent,
  hsnCode: products.hsnCode,
  stock: products.stock,
  reorderLevel: products.reorderLevel,
  unit: products.unit,
  status: products.status,
  categoryId: products.categoryId,
  categoryName: storeCategories.name,
  brandId: products.brandId,
  brandName: storeBrands.name,
  taxInclusive: products.taxInclusive,
  trackExpiry: products.trackExpiry,
  trackBatch: products.trackBatch,
  allowNegativeStock: products.allowNegativeStock,
  maxDiscount: products.maxDiscount,
  trainerCommission: products.trainerCommission,
  memberPrice: products.memberPrice,
  goalTags: products.goalTags,
  foodType: products.foodType,
  servingsPerContainer: products.servingsPerContainer,
  keyInfo: products.keyInfo,
  isBestSeller: products.isBestSeller,
  isAuthentic: products.isAuthentic,
  isCombo: products.isCombo,
  verifyUrl: products.verifyUrl,
  showInMemberApp: products.showInMemberApp,
  isFreeWithPlan: products.isFreeWithPlan,
  description: products.description,
  deletedAt: products.deletedAt,
  createdAt: products.createdAt,
  updatedAt: products.updatedAt,
};

type RawProductRow = {
  [K in keyof typeof PRODUCT_SELECT]: unknown;
};

function mapProduct(r: RawProductRow, hasVariants = false, variantCount = 0): ProductListRow {
  const stock = toNum(r.stock);
  const reorder = toNum(r.reorderLevel);
  return {
    id: String(r.id),
    name: String(r.name),
    sku: (r.sku as string | null) ?? null,
    barcode: (r.barcode as string | null) ?? null,
    mrp: toNum(r.mrp),
    sellingPrice: toNum(r.sellingPrice),
    costPrice: toNum(r.costPrice),
    avgCost: toNum(r.avgCost),
    gstPercent: toNum(r.gstPercent),
    hsnCode: (r.hsnCode as string | null) ?? null,
    stock,
    reorderLevel: reorder,
    low: stock <= reorder,
    unit: String(r.unit),
    status: r.status === "inactive" ? "inactive" : "active",
    categoryId: (r.categoryId as string | null) ?? null,
    categoryName: (r.categoryName as string | null) ?? null,
    brandId: (r.brandId as string | null) ?? null,
    brandName: (r.brandName as string | null) ?? null,
    taxInclusive: Boolean(r.taxInclusive),
    trackExpiry: Boolean(r.trackExpiry),
    trackBatch: Boolean(r.trackBatch),
    allowNegativeStock: Boolean(r.allowNegativeStock),
    maxDiscount: r.maxDiscount == null ? null : toNum(r.maxDiscount),
    trainerCommission: toNum(r.trainerCommission),
    memberPrice: r.memberPrice == null ? null : toNum(r.memberPrice),
    goalTags: Array.isArray(r.goalTags) ? (r.goalTags as unknown[]).filter((x): x is string => typeof x === "string") : [],
    foodType: typeof r.foodType === "string" && r.foodType ? r.foodType : "na",
    servingsPerContainer: r.servingsPerContainer == null ? null : toNum(r.servingsPerContainer),
    keyInfo: (r.keyInfo as string | null) ?? null,
    isBestSeller: Boolean(r.isBestSeller),
    isAuthentic: Boolean(r.isAuthentic),
    isCombo: Boolean(r.isCombo),
    verifyUrl: (r.verifyUrl as string | null) ?? null,
    showInMemberApp: Boolean(r.showInMemberApp),
    isFreeWithPlan: Boolean(r.isFreeWithPlan),
    description: (r.description as string | null) ?? null,
    hasVariants,
    variantCount,
    imageUrl: null,
    imageUrls: [],
    earliestExpiry: null,
    earliestBatchNo: null,
    cardVariants: [],
    deletedAt: r.deletedAt ? new Date(r.deletedAt as string | Date).toISOString() : null,
    createdAt: r.createdAt instanceof Date ? r.createdAt.toISOString() : String(r.createdAt),
    updatedAt: r.updatedAt instanceof Date ? r.updatedAt.toISOString() : String(r.updatedAt),
  };
}

export type ProductFilter = {
  q?: string;
  categoryId?: string;
  brandId?: string;
  status?: "active" | "inactive" | "all";
  lowStock?: boolean;
  /** List soft-deleted products (Trash) instead of live ones. */
  trash?: boolean;
  /** Member app visibility: visible = show_in_member_app true, hidden = false. */
  memberVisibility?: "visible" | "hidden";
  sort?: "name" | "newest" | "stock" | "price";
  limit?: number;
};

export async function listProducts(gymId: string, opts: ProductFilter = {}, tx?: Db): Promise<ProductListRow[]> {
  const run = async (db: Db) => {
    const conds = [eq(products.gymId, gymId), opts.trash ? isNotNull(products.deletedAt) : isNull(products.deletedAt)];
    if (opts.q && opts.q.trim()) {
      const p = likePattern(opts.q.trim());
      conds.push(
        or(
          sql`${products.name} ilike ${p} escape '\\'`,
          sql`coalesce(${products.sku}, '') ilike ${p} escape '\\'`,
          sql`coalesce(${products.barcode}, '') ilike ${p} escape '\\'`
        )!
      );
    }
    if (opts.categoryId) conds.push(eq(products.categoryId, opts.categoryId));
    if (opts.brandId) conds.push(eq(products.brandId, opts.brandId));
    if (opts.status && opts.status !== "all") conds.push(eq(products.status, opts.status));
    if (opts.lowStock) conds.push(sql`${products.stock} <= ${products.reorderLevel}`);
    if (opts.memberVisibility === "visible") conds.push(eq(products.showInMemberApp, true));
    else if (opts.memberVisibility === "hidden") conds.push(eq(products.showInMemberApp, false));
    const orderBy = opts.trash
      ? desc(products.deletedAt)
      : opts.sort === "newest"
        ? desc(products.createdAt)
        : opts.sort === "stock"
          ? asc(products.stock)
          : opts.sort === "price"
            ? desc(products.sellingPrice)
            : asc(products.name);
    const rows = await db
      .select(PRODUCT_SELECT)
      .from(products)
      .leftJoin(storeCategories, eq(storeCategories.id, products.categoryId))
      .leftJoin(storeBrands, eq(storeBrands.id, products.brandId))
      .where(and(...conds))
      .orderBy(orderBy)
      .limit(opts.limit ?? 500);
    const ids = rows.map((r) => r.id);
    const [counts, images, allVariants, batches] = ids.length
      ? await Promise.all([
          db
            .select({ productId: productVariants.productId, c: sql<string>`count(*)` })
            .from(productVariants)
            .where(and(inArray(productVariants.productId, ids), isNull(productVariants.deletedAt)))
            .groupBy(productVariants.productId),
          db
            .select({ productId: productImages.productId, url: productImages.url })
            .from(productImages)
            .where(and(inArray(productImages.productId, ids), eq(productImages.gymId, gymId)))
            .orderBy(asc(productImages.sortOrder)),
          db
            .select({
              id: productVariants.id,
              productId: productVariants.productId,
              name: productVariants.name,
              attributesJson: productVariants.attributesJson,
              price: productVariants.price,
              mrp: productVariants.mrp,
              stock: productVariants.stock,
              barcode: productVariants.barcode,
              isActive: productVariants.isActive,
            })
            .from(productVariants)
            .where(and(inArray(productVariants.productId, ids), isNull(productVariants.deletedAt)))
            .orderBy(asc(productVariants.name)),
          db
            .select({ productId: stockBatches.productId, batchNo: stockBatches.batchNo, expiryDate: stockBatches.expiryDate })
            .from(stockBatches)
            .where(
              and(
                eq(stockBatches.gymId, gymId),
                inArray(stockBatches.productId, ids),
                sql`${stockBatches.qtyAvailable} > 0`,
                sql`${stockBatches.expiryDate} is not null`
              )
            )
            .orderBy(asc(stockBatches.expiryDate)),
        ])
      : [[], [], [], []];
    const countMap = new Map(counts.map((c) => [c.productId, Number(c.c)]));
    const imagesMap = new Map<string, string[]>();
    for (const img of images) {
      const list = imagesMap.get(img.productId) ?? [];
      list.push(img.url);
      imagesMap.set(img.productId, list);
    }
    const expiryMap = new Map<string, { expiryDate: string; batchNo: string | null }>();
    for (const b of batches) {
      if (b.expiryDate && !expiryMap.has(b.productId)) expiryMap.set(b.productId, { expiryDate: b.expiryDate, batchNo: b.batchNo });
    }
    const variantMap = new Map<string, ProductCardVariant[]>();
    for (const v of allVariants) {
      if (!v.isActive) continue;
      const chips = variantChips({ name: v.name, attributesJson: v.attributesJson });
      const list = variantMap.get(v.productId) ?? [];
      list.push({
        id: v.id,
        name: v.name,
        flavour: chips.flavour,
        size: chips.size,
        price: toNum(v.price) || toNum(v.mrp),
        mrp: toNum(v.mrp),
        stock: toNum(v.stock),
        barcode: v.barcode,
      });
      variantMap.set(v.productId, list);
    }
    return rows.map((r) => {
      const count = countMap.get(r.id) ?? 0;
      const expiry = expiryMap.get(r.id);
      const imgs = imagesMap.get(r.id) ?? [];
      return {
        ...mapProduct(r as RawProductRow, count > 0, count),
        imageUrl: imgs[0] ?? null,
        imageUrls: imgs,
        earliestExpiry: expiry?.expiryDate ?? null,
        earliestBatchNo: expiry?.batchNo ?? null,
        cardVariants: variantMap.get(r.id) ?? [],
      };
    });
  };
  return tx ? run(tx) : withTenant(gymId, run);
}

export async function getProduct(gymId: string, id: string, tx?: Db): Promise<ProductDetail | null> {
  const run = async (db: Db) => {
    const [row] = await db
      .select(PRODUCT_SELECT)
      .from(products)
      .leftJoin(storeCategories, eq(storeCategories.id, products.categoryId))
      .leftJoin(storeBrands, eq(storeBrands.id, products.brandId))
      .where(and(eq(products.id, id), eq(products.gymId, gymId), isNull(products.deletedAt)))
      .limit(1);
    if (!row) return null;
    const [variants, images, expiryBatch] = await Promise.all([
      db
        .select()
        .from(productVariants)
        .where(and(eq(productVariants.productId, id), eq(productVariants.gymId, gymId), isNull(productVariants.deletedAt)))
        .orderBy(asc(productVariants.name)),
      db
        .select()
        .from(productImages)
        .where(and(eq(productImages.productId, id), eq(productImages.gymId, gymId)))
        .orderBy(asc(productImages.sortOrder)),
      db
        .select({ expiryDate: stockBatches.expiryDate, batchNo: stockBatches.batchNo })
        .from(stockBatches)
        .where(
          and(
            eq(stockBatches.productId, id),
            eq(stockBatches.gymId, gymId),
            sql`${stockBatches.qtyAvailable} > 0`,
            sql`${stockBatches.expiryDate} is not null`
          )
        )
        .orderBy(asc(stockBatches.expiryDate))
        .limit(1),
    ]);
    const vRows: VariantRow[] = variants.map((v) => ({
      id: v.id,
      name: v.name,
      attributesJson: (v.attributesJson as Record<string, unknown>) ?? {},
      sku: v.sku,
      barcode: v.barcode,
      mrp: toNum(v.mrp),
      price: toNum(v.price),
      costPrice: toNum(v.costPrice),
      avgCost: toNum(v.avgCost),
      stock: toNum(v.stock),
      reorderLevel: toNum(v.reorderLevel),
      isActive: v.isActive,
    }));
    const cardVariants: ProductCardVariant[] = vRows
      .filter((v) => v.isActive)
      .map((v) => {
        const chips = variantChips({ name: v.name, attributesJson: v.attributesJson });
        return {
          id: v.id,
          name: v.name,
          flavour: chips.flavour,
          size: chips.size,
          price: v.price || v.mrp,
          mrp: v.mrp,
          stock: v.stock,
          barcode: v.barcode,
        };
      });
    return {
      ...mapProduct(row as RawProductRow, vRows.length > 0, vRows.length),
      images: images.map((i) => ({ id: i.id, url: i.url, sortOrder: i.sortOrder })),
      variants: vRows,
      imageUrl: images[0]?.url ?? null,
      imageUrls: images.map((i) => i.url),
      earliestExpiry: expiryBatch[0]?.expiryDate ?? null,
      earliestBatchNo: expiryBatch[0]?.batchNo ?? null,
      cardVariants,
    };
  };
  return tx ? run(tx) : withTenant(gymId, run);
}

async function assertSkuBarcodeFree(
  tx: Db,
  gymId: string,
  input: { sku?: string | null; barcode?: string | null; variantSku?: string | null; variantBarcode?: string | null },
  productId?: string,
  variantId?: string
) {
  if (input.sku) {
    const conds = [
      eq(products.gymId, gymId),
      isNull(products.deletedAt),
      sql`lower(${products.sku}) = lower(${input.sku.trim()})`,
    ];
    if (productId) conds.push(ne(products.id, productId));
    const dup = await tx.select({ id: products.id }).from(products).where(and(...conds)).limit(1);
    if (dup.length) throw new StoreError("SKU_EXISTS", `SKU "${input.sku}" already used`, 409);
    const vdup = await tx
      .select({ id: productVariants.id })
      .from(productVariants)
      .where(
        and(
          eq(productVariants.gymId, gymId),
          isNull(productVariants.deletedAt),
          sql`lower(${productVariants.sku}) = lower(${input.sku.trim()})`
        )
      )
      .limit(1);
    if (vdup.length) throw new StoreError("SKU_EXISTS", `SKU "${input.sku}" already used`, 409);
  }
  if (input.barcode) {
    const conds = [eq(products.gymId, gymId), isNull(products.deletedAt), eq(products.barcode, input.barcode.trim())];
    if (productId) conds.push(ne(products.id, productId));
    const dup = await tx.select({ id: products.id }).from(products).where(and(...conds)).limit(1);
    if (dup.length) throw new StoreError("BARCODE_EXISTS", `Barcode "${input.barcode}" already used`, 409);
    const vdup = await tx
      .select({ id: productVariants.id })
      .from(productVariants)
      .where(
        and(
          eq(productVariants.gymId, gymId),
          isNull(productVariants.deletedAt),
          eq(productVariants.barcode, input.barcode.trim())
        )
      )
      .limit(1);
    if (vdup.length) throw new StoreError("BARCODE_EXISTS", `Barcode "${input.barcode}" already used`, 409);
  }
  void variantId;
  void input.variantSku;
  void input.variantBarcode;
}

/** Generate a short, unique SKU from the product name when the user leaves SKU blank. */
async function autoSku(tx: Db, gymId: string, name: string): Promise<string> {
  const words = name
    .replace(/[^a-zA-Z0-9 ]/g, " ")
    .split(/\s+/)
    .filter(Boolean);
  const prefix = (words.slice(0, 2).map((w) => w[0]).join("") || "P").toUpperCase().slice(0, 3);
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  for (let attempt = 0; attempt < 8; attempt++) {
    const tail = Array.from({ length: 5 }, () => alphabet[Math.floor(Math.random() * alphabet.length)]).join("");
    const candidate = `${prefix}-${tail}`;
    const [p] = await tx
      .select({ id: products.id })
      .from(products)
      .where(and(eq(products.gymId, gymId), sql`lower(${products.sku}) = lower(${candidate})`))
      .limit(1);
    if (p) continue;
    const [v] = await tx
      .select({ id: productVariants.id })
      .from(productVariants)
      .where(and(eq(productVariants.gymId, gymId), sql`lower(${productVariants.sku}) = lower(${candidate})`))
      .limit(1);
    if (!v) return candidate;
  }
  return `P-${Date.now().toString(36).toUpperCase()}`;
}

export async function createProduct(
  gymId: string,
  actorId: string,
  input: ProductInput
): Promise<{ id: string }> {
  const name = input.name.trim();
  if (!name) throw new StoreError("INVALID_NAME", "Product name required", 422);
  if (input.mrp < 0 || (input.sellingPrice ?? input.mrp) < 0) throw new StoreError("INVALID_PRICE", "Price negative cannot be done", 422);
  if (input.memberPrice != null && input.memberPrice < 0) throw new StoreError("INVALID_PRICE", "Member price negative cannot be done", 422);
  return withTenant(gymId, async (tx) => {
    const settings = await getStoreSettings(gymId, tx);
    await assertSkuBarcodeFree(tx, gymId, { sku: input.sku || null, barcode: input.barcode || null });
    const sku = input.sku?.trim() || (await autoSku(tx, gymId, name));
    if (input.categoryId) {
      const c = await tx
        .select({ id: storeCategories.id })
        .from(storeCategories)
        .where(and(eq(storeCategories.id, input.categoryId), eq(storeCategories.gymId, gymId), isNull(storeCategories.deletedAt)))
        .limit(1);
      if (!c.length) throw new StoreError("CATEGORY_NOT_FOUND", "Category not found", 404);
    }
    if (input.brandId) {
      const b = await tx
        .select({ id: storeBrands.id })
        .from(storeBrands)
        .where(and(eq(storeBrands.id, input.brandId), eq(storeBrands.gymId, gymId), isNull(storeBrands.deletedAt)))
        .limit(1);
      if (!b.length) throw new StoreError("BRAND_NOT_FOUND", "Brand not found", 404);
    }
    const variants = (input.variants ?? []).filter((v) => v.name.trim());
    const openingStock = variants.length
      ? variants.reduce((s, v) => s + (v.stock ?? 0), 0)
      : Math.max(0, input.stock ?? 0);
    const cost = input.costPrice ?? 0;
    const selling = input.sellingPrice ?? input.mrp;
    const [row] = await tx
      .insert(products)
      .values({
        gymId,
        name,
        sku,
        barcode: input.barcode?.trim() || null,
        mrp: money(input.mrp),
        sellingPrice: money(selling),
        costPrice: money(cost),
        avgCost: cost.toFixed(4),
        gstPercent: money(input.gstPercent ?? 0),
        hsnCode: input.hsnCode?.trim() || null,
        stock: qty3(openingStock),
        reorderLevel: String(Math.round(Number(input.reorderLevel ?? settings.defaultReorderLevel ?? 5))),
        categoryId: input.categoryId || null,
        brandId: input.brandId || null,
        description: input.description?.trim() || null,
        unit: input.unit ?? "pcs",
        taxInclusive: input.taxInclusive ?? settings.taxInclusiveDefault,
        trackExpiry: input.trackExpiry ?? false,
        trackBatch: input.trackBatch ?? false,
        allowNegativeStock: input.allowNegativeStock ?? settings.allowNegativeStock,
        maxDiscount: input.maxDiscount == null ? null : money(input.maxDiscount),
        trainerCommission: money(input.trainerCommission ?? 0),
        memberPrice: input.memberPrice == null ? null : money(input.memberPrice),
        goalTags: cleanGoalTags(input.goalTags),
        foodType: cleanFoodType(input.foodType),
        servingsPerContainer: input.servingsPerContainer == null ? null : String(Math.round(Number(input.servingsPerContainer))),
        keyInfo: input.keyInfo?.trim() || null,
        isBestSeller: input.isBestSeller ?? false,
        isAuthentic: input.isAuthentic ?? false,
        isCombo: input.isCombo ?? false,
        verifyUrl: input.verifyUrl?.trim() || null,
        showInMemberApp: input.showInMemberApp ?? true,
        isFreeWithPlan: input.isFreeWithPlan ?? false,
        status: input.status ?? "active",
        createdBy: actorId,
      })
      .returning({ id: products.id });

    // variants
    for (const v of variants) {
      const vStock = Math.max(0, v.stock ?? 0);
      const [vr] = await tx
        .insert(productVariants)
        .values({
          gymId,
          productId: row.id,
          name: v.name.trim(),
          attributesJson: v.attributesJson ?? {},
          sku: v.sku?.trim() || null,
          barcode: v.barcode?.trim() || null,
          mrp: money(v.mrp ?? input.mrp),
          price: money(v.price),
          costPrice: money(v.costPrice ?? cost),
          avgCost: (v.costPrice ?? cost).toFixed(4),
          stock: qty3(vStock),
          reorderLevel: String(Math.round(Number(v.reorderLevel ?? input.reorderLevel ?? settings.defaultReorderLevel ?? 5))),
        })
        .returning({ id: productVariants.id });
      if (vStock > 0) {
        const [batch] = await tx
          .insert(stockBatches)
          .values({
            gymId,
            productId: row.id,
            variantId: vr.id,
            batchNo: input.batchNo?.trim() || null,
            expiryDate: input.expiryDate || null,
            qtyIn: qty3(vStock),
            qtyAvailable: qty3(vStock),
            costPrice: money(v.costPrice ?? cost),
            mrp: money(v.mrp ?? input.mrp),
          })
          .returning({ id: stockBatches.id });
        await tx.insert(stockMovements).values({
          gymId,
          productId: row.id,
          variantId: vr.id,
          batchId: batch.id,
          type: "opening",
          qtyIn: qty3(vStock),
          balanceAfter: qty3(vStock),
          unitCost: money(v.costPrice ?? cost),
          referenceType: "opening",
          referenceId: row.id,
          note: "Opening stock",
          createdBy: actorId,
        });
      }
    }

    // simple product opening stock → single default lot
    if (!variants.length && openingStock > 0) {
      const [batch] = await tx
        .insert(stockBatches)
        .values({
          gymId,
          productId: row.id,
          batchNo: input.batchNo?.trim() || null,
          expiryDate: input.expiryDate || null,
          qtyIn: qty3(openingStock),
          qtyAvailable: qty3(openingStock),
          costPrice: money(cost),
          mrp: money(input.mrp),
        })
        .returning({ id: stockBatches.id });
      await tx.insert(stockMovements).values({
        gymId,
        productId: row.id,
        batchId: batch.id,
        type: "opening",
        qtyIn: qty3(openingStock),
        balanceAfter: qty3(openingStock),
        unitCost: money(cost),
        referenceType: "opening",
        referenceId: row.id,
        note: "Opening stock",
        createdBy: actorId,
      });
    }

    if (input.images?.length) {
      const urls = input.images.map((u) => u.trim()).filter(Boolean).slice(0, 5);
      if (urls.length) {
        await tx.insert(productImages).values(
          urls.map((url, i) => ({ gymId, productId: row.id, url, sortOrder: i }))
        );
      }
    }

    await audit(tx, gymId, actorId, "store.product.create", "products", row.id, null, {
      name,
      mrp: input.mrp,
      sellingPrice: selling,
      openingStock,
    });
    return { id: row.id };
  });
}

export async function updateProduct(
  gymId: string,
  actorId: string,
  id: string,
  input: Partial<ProductInput>
): Promise<void> {
  return withTenant(gymId, async (tx) => {
    const [existing] = await tx
      .select()
      .from(products)
      .where(and(eq(products.id, id), eq(products.gymId, gymId), isNull(products.deletedAt)))
      .limit(1);
    if (!existing) throw new StoreError("NOT_FOUND", "Product not found", 404);
    if (input.sku !== undefined || input.barcode !== undefined) {
      await assertSkuBarcodeFree(
        tx,
        gymId,
        { sku: input.sku || null, barcode: input.barcode || null },
        id
      );
    }
    const patch: Partial<typeof products.$inferInsert> = { updatedAt: new Date() };
    if (input.name !== undefined) {
      const name = input.name.trim();
      if (!name) throw new StoreError("INVALID_NAME", "Product name required", 422);
      patch.name = name;
    }
    if (input.sku !== undefined) patch.sku = input.sku?.trim() || null;
    if (input.barcode !== undefined) patch.barcode = input.barcode?.trim() || null;
    if (input.mrp !== undefined) patch.mrp = money(input.mrp);
    if (input.sellingPrice !== undefined) patch.sellingPrice = money(input.sellingPrice);
    if (input.costPrice !== undefined) patch.costPrice = money(input.costPrice);
    if (input.gstPercent !== undefined) patch.gstPercent = money(input.gstPercent);
    if (input.hsnCode !== undefined) patch.hsnCode = input.hsnCode?.trim() || null;
    if (input.reorderLevel !== undefined) patch.reorderLevel = String(Math.round(Number(input.reorderLevel)));
    if (input.categoryId !== undefined) patch.categoryId = input.categoryId || null;
    if (input.brandId !== undefined) patch.brandId = input.brandId || null;
    if (input.description !== undefined) patch.description = input.description?.trim() || null;
    if (input.unit !== undefined) patch.unit = input.unit;
    if (input.taxInclusive !== undefined) patch.taxInclusive = input.taxInclusive;
    if (input.trackExpiry !== undefined) patch.trackExpiry = input.trackExpiry;
    if (input.trackBatch !== undefined) patch.trackBatch = input.trackBatch;
    if (input.allowNegativeStock !== undefined) patch.allowNegativeStock = input.allowNegativeStock;
    if (input.maxDiscount !== undefined) patch.maxDiscount = input.maxDiscount == null ? null : money(input.maxDiscount);
    if (input.trainerCommission !== undefined) patch.trainerCommission = money(input.trainerCommission);
    if (input.memberPrice !== undefined) {
      if (input.memberPrice != null && input.memberPrice < 0) throw new StoreError("INVALID_PRICE", "Member price negative cannot be done", 422);
      patch.memberPrice = input.memberPrice == null ? null : money(input.memberPrice);
    }
    if (input.goalTags !== undefined) patch.goalTags = cleanGoalTags(input.goalTags);
    if (input.foodType !== undefined) patch.foodType = cleanFoodType(input.foodType);
    if (input.servingsPerContainer !== undefined) patch.servingsPerContainer = input.servingsPerContainer == null ? null : String(Math.round(Number(input.servingsPerContainer)));
    if (input.keyInfo !== undefined) patch.keyInfo = input.keyInfo?.trim() || null;
    if (input.isBestSeller !== undefined) patch.isBestSeller = input.isBestSeller;
    if (input.isAuthentic !== undefined) patch.isAuthentic = input.isAuthentic;
    if (input.isCombo !== undefined) patch.isCombo = input.isCombo;
    if (input.verifyUrl !== undefined) patch.verifyUrl = input.verifyUrl?.trim() || null;
    if (input.showInMemberApp !== undefined) patch.showInMemberApp = input.showInMemberApp;
    if (input.isFreeWithPlan !== undefined) patch.isFreeWithPlan = input.isFreeWithPlan;
    if (input.status !== undefined) patch.status = input.status;
    await tx.update(products).set(patch).where(and(eq(products.id, id), eq(products.gymId, gymId)));

    // images: replace when provided
    if (input.images !== undefined) {
      await tx.delete(productImages).where(and(eq(productImages.productId, id), eq(productImages.gymId, gymId)));
      const urls = input.images.map((u) => u.trim()).filter(Boolean).slice(0, 5);
      if (urls.length) {
        await tx.insert(productImages).values(urls.map((url, i) => ({ gymId, productId: id, url, sortOrder: i })));
      }
    }

    // variants sync
    if (input.variants !== undefined) {
      const incoming = input.variants.filter((v) => v.name.trim());
      const existingVars = await tx
        .select()
        .from(productVariants)
        .where(and(eq(productVariants.productId, id), eq(productVariants.gymId, gymId)));
      const keepIds = new Set(incoming.map((v) => v.id).filter(Boolean) as string[]);
      for (const ev of existingVars) {
        if (!keepIds.has(ev.id) && !ev.deletedAt) {
          if (toNum(ev.stock) > 0.0005) {
            throw new StoreError(
              "VARIANT_HAS_STOCK",
              `Variant "${ev.name}" still has stock - adjust it to 0 before removing it`,
              409
            );
          }
          await tx
            .update(productVariants)
            .set({ deletedAt: new Date(), isActive: false, updatedAt: new Date() })
            .where(eq(productVariants.id, ev.id));
        }
      }
      for (const v of incoming) {
        if (v.id) {
          const ev = existingVars.find((e) => e.id === v.id);
          if (!ev) throw new StoreError("VARIANT_NOT_FOUND", "Variant not found", 404);
          await tx
            .update(productVariants)
            .set({
              name: v.name.trim(),
              attributesJson: v.attributesJson ?? (ev.attributesJson as Record<string, unknown>),
              sku: v.sku?.trim() || null,
              barcode: v.barcode?.trim() || null,
              mrp: money(v.mrp ?? toNum(ev.mrp)),
              price: money(v.price),
              costPrice: money(v.costPrice ?? toNum(ev.costPrice)),
              reorderLevel: String(Math.round(Number(v.reorderLevel ?? toNum(ev.reorderLevel) ?? 5))),
              isActive: v.isActive ?? true,
              deletedAt: null,
              updatedAt: new Date(),
            })
            .where(eq(productVariants.id, v.id));
        } else {
          const vStock = Math.max(0, v.stock ?? 0);
          const [vr] = await tx
            .insert(productVariants)
            .values({
              gymId,
              productId: id,
              name: v.name.trim(),
              attributesJson: v.attributesJson ?? {},
              sku: v.sku?.trim() || null,
              barcode: v.barcode?.trim() || null,
              mrp: money(v.mrp ?? toNum(existing.mrp)),
              price: money(v.price),
              costPrice: money(v.costPrice ?? toNum(existing.costPrice)),
              avgCost: (v.costPrice ?? toNum(existing.costPrice)).toFixed(4),
              stock: qty3(vStock),
              reorderLevel: String(Math.round(Number(v.reorderLevel ?? toNum(existing.reorderLevel) ?? 5))),
            })
            .returning({ id: productVariants.id });
          if (vStock > 0) {
            const [batch] = await tx
              .insert(stockBatches)
              .values({
                gymId,
                productId: id,
                variantId: vr.id,
                batchNo: input.batchNo?.trim() || null,
                expiryDate: input.expiryDate || null,
                qtyIn: qty3(vStock),
                qtyAvailable: qty3(vStock),
                costPrice: money(v.costPrice ?? toNum(existing.costPrice)),
                mrp: money(v.mrp ?? toNum(existing.mrp)),
              })
              .returning({ id: stockBatches.id });
            await tx.insert(stockMovements).values({
              gymId,
              productId: id,
              variantId: vr.id,
              batchId: batch.id,
              type: "opening",
              qtyIn: qty3(vStock),
              balanceAfter: qty3(vStock),
              unitCost: money(v.costPrice ?? toNum(existing.costPrice)),
              referenceType: "opening",
              referenceId: vr.id,
              note: "Opening stock",
              createdBy: actorId,
            });
          }
        }
      }
      // keep products.stock = SUM(live variants.stock) when variants exist
      const [agg] = await tx
        .select({ total: sql<string>`coalesce(sum(${productVariants.stock}), 0)` })
        .from(productVariants)
        .where(and(eq(productVariants.productId, id), isNull(productVariants.deletedAt)));
      const count = await tx
        .select({ id: productVariants.id })
        .from(productVariants)
        .where(and(eq(productVariants.productId, id), isNull(productVariants.deletedAt)))
        .limit(1);
      if (count.length) {
        await tx.update(products).set({ stock: qty3(toNum(agg?.total)) }).where(eq(products.id, id));
      }
    }

    await audit(tx, gymId, actorId, "store.product.update", "products", id, existing, patch);
  });
}

export async function deleteProduct(gymId: string, actorId: string, id: string): Promise<void> {
  await withTenant(gymId, async (tx) => {
    const [existing] = await tx
      .select()
      .from(products)
      .where(and(eq(products.id, id), eq(products.gymId, gymId), isNull(products.deletedAt)))
      .limit(1);
    if (!existing) throw new StoreError("NOT_FOUND", "Product not found", 404);
    // Open online orders need this product to confirm/handover - block delete until they close.
    const openOrders = await tx
      .select({ orderNo: orders.orderNo })
      .from(orderItems)
      .innerJoin(orders, eq(orders.id, orderItems.orderId))
      .where(
        and(
          eq(orderItems.gymId, gymId),
          eq(orderItems.productId, id),
          eq(orders.gymId, gymId),
          inArray(orders.status, ["payment_pending", "payment_submitted", "need_correction", "confirmed", "ready_for_pickup"])
        )
      )
      .limit(1);
    if (openOrders.length > 0) {
      throw new StoreError(
        "ORDER_IN_PROGRESS",
        `This product is part of an open online order (${openOrders[0].orderNo}) - confirm, hand over or cancel that order first`,
        409
      );
    }
    const now = new Date();
    await tx
      .update(products)
      .set({ deletedAt: now, status: "inactive", updatedAt: now })
      .where(and(eq(products.id, id), eq(products.gymId, gymId)));
    await tx
      .update(productVariants)
      .set({ deletedAt: now, isActive: false, updatedAt: now })
      .where(and(eq(productVariants.productId, id), eq(productVariants.gymId, gymId), isNull(productVariants.deletedAt)));
    await audit(tx, gymId, actorId, "store.product.delete", "products", id, existing, null);
  });
}

/** Restore a soft-deleted product from Trash (comes back inactive so it isn't sold until reviewed). */
export async function restoreProduct(gymId: string, actorId: string, id: string): Promise<void> {
  await withTenant(gymId, async (tx) => {
    const [existing] = await tx
      .select()
      .from(products)
      .where(and(eq(products.id, id), eq(products.gymId, gymId), isNotNull(products.deletedAt)))
      .limit(1);
    if (!existing) throw new StoreError("NOT_FOUND", "Deleted product not found", 404);
    const oldDeletedAt = existing.deletedAt;
    if (!oldDeletedAt) throw new StoreError("NOT_FOUND", "Deleted product not found", 404);

    // SKU / barcode may have been reused by a live product after deletion.
    if (existing.sku) {
      const [dup] = await tx
        .select({ id: products.id })
        .from(products)
        .where(
          and(
            eq(products.gymId, gymId),
            isNull(products.deletedAt),
            sql`lower(${products.sku}) = lower(${existing.sku})`
          )
        )
        .limit(1);
      if (dup) throw new StoreError("SKU_IN_USE", `SKU "${existing.sku}" is now used by another product - change that SKU first`, 409);
    }
    if (existing.barcode) {
      const [dup] = await tx
        .select({ id: products.id })
        .from(products)
        .where(and(eq(products.gymId, gymId), isNull(products.deletedAt), eq(products.barcode, existing.barcode)))
        .limit(1);
      if (dup) throw new StoreError("BARCODE_IN_USE", `Barcode "${existing.barcode}" is now used by another product`, 409);
    }

    const now = new Date();
    await tx
      .update(products)
      .set({ deletedAt: null, status: "inactive", updatedAt: now })
      .where(and(eq(products.id, id), eq(products.gymId, gymId)));
    // Restore variants that were removed together with the product (same delete timestamp window).
    await tx
      .update(productVariants)
      .set({ deletedAt: null, isActive: true, updatedAt: now })
      .where(
        and(
          eq(productVariants.productId, id),
          eq(productVariants.gymId, gymId),
          isNotNull(productVariants.deletedAt),
          gte(productVariants.deletedAt, new Date(oldDeletedAt.getTime() - 10_000))
        )
      );
    await audit(tx, gymId, actorId, "store.product.restore", "products", id, existing, null);
  });
}

export async function countTrashProducts(gymId: string): Promise<number> {
  return withTenant(gymId, async (tx) => {
    const [row] = await tx
      .select({ c: count() })
      .from(products)
      .where(and(eq(products.gymId, gymId), isNotNull(products.deletedAt)));
    return Number(row?.c ?? 0);
  });
}

export async function duplicateProduct(gymId: string, actorId: string, id: string): Promise<{ id: string }> {
  const src = await getProduct(gymId, id);
  if (!src) throw new StoreError("NOT_FOUND", "Product not found", 404);
  return createProduct(gymId, actorId, {
    name: `${src.name} (copy)`,
    sku: null,
    barcode: null,
    mrp: src.mrp,
    sellingPrice: src.sellingPrice,
    costPrice: src.costPrice,
    gstPercent: src.gstPercent,
    hsnCode: src.hsnCode,
    stock: 0,
    reorderLevel: src.reorderLevel,
    categoryId: src.categoryId,
    brandId: src.brandId,
    description: src.description,
    unit: src.unit as ProductUnit,
    taxInclusive: src.taxInclusive,
    trackExpiry: src.trackExpiry,
    trackBatch: src.trackBatch,
    allowNegativeStock: src.allowNegativeStock,
    maxDiscount: src.maxDiscount,
    trainerCommission: src.trainerCommission,
    memberPrice: src.memberPrice,
    goalTags: src.goalTags,
    foodType: src.foodType,
    servingsPerContainer: src.servingsPerContainer,
    keyInfo: src.keyInfo,
    isBestSeller: src.isBestSeller,
    isAuthentic: src.isAuthentic,
    isCombo: src.isCombo,
    verifyUrl: src.verifyUrl,
    showInMemberApp: src.showInMemberApp,
    isFreeWithPlan: src.isFreeWithPlan,
    status: "inactive",
    images: src.images.map((i) => i.url),
    variants: src.variants
      .filter((v) => v.isActive)
      .map((v) => ({
        name: v.name,
        attributesJson: v.attributesJson,
        mrp: v.mrp,
        price: v.price,
        costPrice: v.costPrice,
        stock: 0,
        reorderLevel: v.reorderLevel,
        isActive: true,
      })),
  });
}

/** POS barcode/SKU lookup → product (+ optional matched variant). */
export async function findByBarcode(
  gymId: string,
  code: string
): Promise<{ product: ProductDetail; variantId: string | null } | null> {
  const c = code.trim();
  if (!c) return null;
  return withTenant(gymId, async (tx) => {
    const [p] = await tx
      .select({ id: products.id })
      .from(products)
      .where(
        and(
          eq(products.gymId, gymId),
          isNull(products.deletedAt),
          or(eq(products.barcode, c), sql`lower(${products.sku}) = lower(${c})`)!
        )
      )
      .limit(1);
    if (p) {
      const product = await getProduct(gymId, p.id, tx);
      if (product) return { product, variantId: null };
    }
    const [v] = await tx
      .select({ productId: productVariants.productId })
      .from(productVariants)
      .where(
        and(
          eq(productVariants.gymId, gymId),
          isNull(productVariants.deletedAt),
          or(eq(productVariants.barcode, c), sql`lower(${productVariants.sku}) = lower(${c})`)!
        )
      )
      .limit(1);
    if (v) {
      const product = await getProduct(gymId, v.productId, tx);
      if (product) {
        const match = product.variants.find((x) => x.barcode === c || (x.sku ?? "").toLowerCase() === c.toLowerCase());
        return { product, variantId: match?.id ?? null };
      }
    }
    return null;
  });
}

/** Per-product sales performance (cancelled sales excluded). */
export async function productSalesStats(
  gymId: string,
  productId: string
): Promise<{
  units30: number;
  revenue30: number;
  orders30: number;
  unitsTotal: number;
  revenueTotal: number;
  lastSoldAt: string | null;
}> {
  return withTenant(gymId, async (tx) => {
    const [row] = await tx
      .select({
        units30: sql<string>`coalesce(sum(case when ${sales.createdAt} >= now() - interval '30 days' then ${saleItems.qty} else 0 end), 0)`,
        revenue30: sql<string>`coalesce(sum(case when ${sales.createdAt} >= now() - interval '30 days' then ${saleItems.lineTotal} else 0 end), 0)`,
        orders30: sql<string>`count(distinct case when ${sales.createdAt} >= now() - interval '30 days' then ${sales.id} end)`,
        unitsTotal: sql<string>`coalesce(sum(${saleItems.qty}), 0)`,
        revenueTotal: sql<string>`coalesce(sum(${saleItems.lineTotal}), 0)`,
        lastSoldAt: sql<string | null>`max(${sales.createdAt})::text`,
      })
      .from(saleItems)
      .innerJoin(sales, eq(sales.id, saleItems.saleId))
      .where(and(eq(sales.gymId, gymId), eq(saleItems.productId, productId), ne(sales.status, "cancelled")));
    return {
      units30: toNum(row?.units30),
      revenue30: toNum(row?.revenue30),
      orders30: Number(row?.orders30 ?? 0),
      unitsTotal: toNum(row?.unitsTotal),
      revenueTotal: toNum(row?.revenueTotal),
      lastSoldAt: row?.lastSoldAt ?? null,
    };
  });
}

/* ------------------------ review moderation (admin) ------------------------ */

export type AdminProductReview = {
  id: string;
  memberName: string;
  rating: number;
  comment: string | null;
  orderId: string | null;
  createdAt: string;
};

/** All member reviews for a product with full member names (admin moderation view). */
export async function listProductReviewsForAdmin(gymId: string, productId: string): Promise<AdminProductReview[]> {
  return withTenant(gymId, async (tx) => {
    const rows = await tx
      .select({
        id: productReviews.id,
        memberName: users.name,
        rating: productReviews.rating,
        comment: productReviews.comment,
        orderId: productReviews.orderId,
        createdAt: productReviews.createdAt,
      })
      .from(productReviews)
      .leftJoin(members, eq(members.id, productReviews.memberId))
      .leftJoin(users, eq(users.id, members.userId))
      .where(and(eq(productReviews.gymId, gymId), eq(productReviews.productId, productId)))
      .orderBy(desc(productReviews.createdAt))
      .limit(100);
    return rows.map((r) => ({
      id: r.id,
      memberName: r.memberName ?? "Deleted member",
      rating: r.rating,
      comment: r.comment,
      orderId: r.orderId,
      createdAt: r.createdAt.toISOString(),
    }));
  });
}

/** Remove an abusive / spam review from a product (admin moderation). */
export async function deleteProductReview(gymId: string, actorId: string, reviewId: string): Promise<void> {
  await withTenant(gymId, async (tx) => {
    const [existing] = await tx
      .select()
      .from(productReviews)
      .where(and(eq(productReviews.id, reviewId), eq(productReviews.gymId, gymId)))
      .limit(1);
    if (!existing) throw new StoreError("NOT_FOUND", "Review not found", 404);
    await tx.delete(productReviews).where(and(eq(productReviews.id, reviewId), eq(productReviews.gymId, gymId)));
    await audit(tx, gymId, actorId, "store.product.review.delete", "product_reviews", reviewId, existing, null);
  });
}

/** Product summary used by stock reports. */
export async function stockOverview(
  gymId: string,
  opts: { includeCost?: boolean } = {}
): Promise<
  {
    productId: string;
    name: string;
    sku: string | null;
    categoryName: string | null;
    stock: number;
    reorderLevel: number;
    low: boolean;
    cost: number | null;
    stockValueCost: number | null;
    stockValueSelling: number;
    unit: string;
  }[]
> {
  return withTenant(gymId, async (tx) => {
    const rows = await listProducts(gymId, { status: "all" }, tx);
    const batches = await tx
      .select({
        productId: stockBatches.productId,
        qty: stockBatches.qtyAvailable,
        cost: stockBatches.costPrice,
      })
      .from(stockBatches)
      .where(and(eq(stockBatches.gymId, gymId), sql`${stockBatches.qtyAvailable} > 0`));
    const batchCost = new Map<string, number>();
    for (const b of batches) {
      batchCost.set(b.productId, (batchCost.get(b.productId) ?? 0) + toNum(b.qty) * toNum(b.cost));
    }
    return rows.map((r) => {
      const cost = r.avgCost > 0 ? r.avgCost : r.costPrice;
      return {
        productId: r.id,
        name: r.name,
        sku: r.sku,
        categoryName: r.categoryName,
        stock: r.stock,
        reorderLevel: r.reorderLevel,
        low: r.low,
        cost: opts.includeCost ? cost : null,
        stockValueCost: opts.includeCost ? Math.round((batchCost.get(r.id) ?? r.stock * cost) * 100) / 100 : null,
        stockValueSelling: Math.round(r.stock * (r.sellingPrice || r.mrp) * 100) / 100,
        unit: r.unit,
      };
    });
  });
}

/** Unused import guard (kept for future batch-aware pricing). */
export const _productHeads = { desc };
