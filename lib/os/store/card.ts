/**
 * Pure helpers behind the store product card (pricing, discount, stock status,
 * expiry tags, variant chip selection). No DB / Next.js imports — unit tested.
 */

export type StockState = "out" | "low" | "in";
export type ExpiryState = "none" | "ok" | "near" | "expired";

export function stockState(stock: number, reorderLevel = 0): StockState {
  if (!(stock > 0)) return "out";
  return stock <= reorderLevel ? "low" : "in";
}

/** Discount % and absolute saving for a selling price vs MRP. */
export function discountInfo(sellingPrice: number, mrp: number): { pct: number; save: number } {
  const sell = Number.isFinite(sellingPrice) && sellingPrice > 0 ? sellingPrice : 0;
  const list = Number.isFinite(mrp) ? mrp : 0;
  if (!(sell > 0) || !(list > sell)) return { pct: 0, save: 0 };
  const save = Math.round((list - sell + Number.EPSILON) * 100) / 100;
  const pct = Math.round(((save / list) * 100 + Number.EPSILON) * 10) / 10;
  return { pct, save };
}

/** Whole days from `today` (YYYY-MM-DD, IST date) until `expiry` (YYYY-MM-DD). */
export function daysToExpiry(expiry: string | null | undefined, today: string): number | null {
  if (!expiry) return null;
  const a = Date.parse(`${today}T00:00:00Z`);
  const b = Date.parse(`${expiry}T00:00:00Z`);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
  return Math.round((b - a) / 86_400_000);
}

/** Expiry state: expired (<0 days), near expiry (<= 60 days), otherwise ok. */
export function expiryState(expiry: string | null | undefined, today: string, nearDays = 60): ExpiryState {
  const days = daysToExpiry(expiry, today);
  if (days == null) return "none";
  if (days < 0) return "expired";
  if (days <= nearDays) return "near";
  return "ok";
}

/** Per-serving cost (₹ per serving) for supplements; null when servings not set. */
export function perServingCost(price: number, servingsPerContainer: number | null | undefined): number | null {
  if (!(servingsPerContainer && servingsPerContainer > 0) || !(price > 0)) return null;
  return Math.round((price / servingsPerContainer + Number.EPSILON) * 100) / 100;
}

export function uniqueChips<T extends { flavour: string | null; size: string | null }>(variants: T[]): { flavours: string[]; sizes: string[] } {
  const flavours: string[] = [];
  const sizes: string[] = [];
  for (const v of variants) {
    if (v.flavour && !flavours.includes(v.flavour)) flavours.push(v.flavour);
    if (v.size && !sizes.includes(v.size)) sizes.push(v.size);
  }
  return { flavours, sizes };
}

/**
 * Pick the variant matching the chosen flavour / size chips. When only one
 * attribute is chosen the other stays flexible (first matching variant wins).
 */
export function pickVariant<T extends { id: string; flavour: string | null; size: string | null; isActive?: boolean }>(
  variants: T[],
  flavour: string | null,
  size: string | null
): T | null {
  const active = variants.filter((v) => v.isActive !== false);
  if (!active.length) return null;
  if (flavour && size) return active.find((v) => v.flavour === flavour && v.size === size) ?? null;
  if (flavour) return active.find((v) => v.flavour === flavour) ?? null;
  if (size) return active.find((v) => v.size === size) ?? null;
  return active[0] ?? null;
}

/** Goal tags shown as filter chips & on product cards. */
export const GOAL_TAGS = [
  { value: "muscle_gain", label: "Muscle gain" },
  { value: "fat_loss", label: "Fat loss" },
  { value: "energy", label: "Energy" },
  { value: "recovery", label: "Recovery" },
  { value: "strength", label: "Strength" },
  { value: "endurance", label: "Endurance" },
  { value: "immunity", label: "Immunity" },
] as const;

export const GOAL_LABELS: Record<string, string> = Object.fromEntries(GOAL_TAGS.map((g) => [g.value, g.label]));

export const FOOD_TYPES = [
  { value: "na", label: "Not applicable" },
  { value: "veg", label: "Veg" },
  { value: "nonveg", label: "Non-veg" },
  { value: "egg", label: "Egg" },
] as const;
