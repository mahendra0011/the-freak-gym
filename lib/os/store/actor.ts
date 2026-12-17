import { and, eq } from "drizzle-orm";
import { withTenant } from "@/lib/db/client";
import { staff } from "@/lib/db/schema";
import { PRESET_DISCOUNT_LIMIT, type StaffPreset } from "@/lib/auth/permissions";
import type { StoreActor } from "./pos";

/**
 * Resolve the store actor context (role + effective max discount %) for a
 * signed-in owner/staff user. Owner always gets 100%. Staff get their custom
 * `staff.store_discount_limit` when set (> 0), else the preset default.
 */
export async function resolveStoreActor(
  gymId: string,
  user: { id: string; role: string }
): Promise<StoreActor> {
  if (user.role === "owner") return { userId: user.id, role: "owner", discountLimit: 100 };
  const [row] = await withTenant(gymId, (tx) =>
    tx
      .select({ preset: staff.presetRole, limit: staff.storeDiscountLimit })
      .from(staff)
      .where(and(eq(staff.gymId, gymId), eq(staff.userId, user.id)))
      .limit(1)
  );
  let limit = 0;
  if (row) {
    const custom = Number(row.limit ?? 0);
    limit = custom > 0 ? custom : (PRESET_DISCOUNT_LIMIT[row.preset as StaffPreset] ?? 0);
  }
  return { userId: user.id, role: "staff", discountLimit: limit };
}
