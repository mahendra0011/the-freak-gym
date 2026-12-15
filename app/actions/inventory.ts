"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requirePermission } from "@/lib/auth/session";
import { isDbConfigured } from "@/lib/db/client";
import {
  adjustStock,
  createEquipment,
  createLocker,
  createProduct,
  setEquipmentStatus,
} from "@/lib/os/inventory";

type Result = { ok: boolean; error?: string };

async function guard() {
  const user = await requirePermission("inventory.manage");
  if (!user.gymId) return { error: "No gym is assigned to this account" } as const;
  if (!isDbConfigured()) return { error: "Database is not configured yet. Please try again later." } as const;
  return { gymId: user.gymId } as const;
}

export async function createEquipmentAction(input: {
  name: string;
  brand?: string;
  warrantyEnd?: string;
  serviceDue?: string;
  cost?: number;
}): Promise<Result> {
  const g = await guard();
  if ("error" in g) return { ok: false, error: g.error };

  const parsed = z
    .object({
      name: z.string().min(2, "Enter the equipment name"),
      brand: z.string().optional(),
      warrantyEnd: z.string().optional(),
      serviceDue: z.string().optional(),
      cost: z.coerce.number().min(0).optional(),
    })
    .safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message };

  try {
    await createEquipment(g.gymId, parsed.data);
    revalidatePath("/owner/inventory");
    return { ok: true };
  } catch {
    return { ok: false, error: "Equipment could not be saved. Please try again" };
  }
}

export async function setEquipmentStatusAction(
  id: string,
  status: string
): Promise<Result> {
  const g = await guard();
  if ("error" in g) return { ok: false, error: g.error };

  const parsed = z
    .object({
      id: z.string().uuid(),
      status: z.enum(["ok", "repair", "out_of_order"]),
    })
    .safeParse({ id, status });
  if (!parsed.success) return { ok: false, error: "Invalid details" };

  try {
    await setEquipmentStatus(g.gymId, parsed.data.id, parsed.data.status);
    revalidatePath("/owner/inventory");
    return { ok: true };
  } catch {
    return { ok: false, error: "Status could not be updated. Please try again" };
  }
}

export async function createLockerAction(input: {
  number: string;
  rent: number;
}): Promise<Result> {
  const g = await guard();
  if ("error" in g) return { ok: false, error: g.error };

  const parsed = z
    .object({
      number: z.string().min(1, "Enter the locker number"),
      rent: z.coerce.number().min(0),
    })
    .safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message };

  try {
    await createLocker(g.gymId, parsed.data);
    revalidatePath("/owner/inventory");
    return { ok: true };
  } catch {
    return { ok: false, error: "Locker could not be saved. Please try again" };
  }
}

export async function createProductAction(input: {
  name: string;
  sku?: string;
  mrp: number;
  cost: number;
  stock: number;
  lowStockAt?: number;
}): Promise<Result> {
  const g = await guard();
  if ("error" in g) return { ok: false, error: g.error };

  const parsed = z
    .object({
      name: z.string().min(2, "Enter the product name"),
      sku: z.string().optional(),
      mrp: z.coerce.number().min(0),
      cost: z.coerce.number().min(0),
      stock: z.coerce.number().int().min(0),
      lowStockAt: z.coerce.number().int().min(0).optional(),
    })
    .safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message };

  try {
    await createProduct(g.gymId, parsed.data);
    revalidatePath("/owner/inventory");
    return { ok: true };
  } catch {
    return { ok: false, error: "Product could not be saved. Please try again" };
  }
}

export async function adjustStockAction(
  productId: string,
  delta: number
): Promise<Result> {
  const g = await guard();
  if ("error" in g) return { ok: false, error: g.error };

  const parsed = z
    .object({
      productId: z.string().uuid(),
      delta: z.number().int().min(-1000).max(1000),
    })
    .safeParse({ productId, delta });
  if (!parsed.success) return { ok: false, error: "Invalid details" };

  try {
    await adjustStock(g.gymId, parsed.data.productId, parsed.data.delta);
    revalidatePath("/owner/inventory");
    return { ok: true };
  } catch {
    return { ok: false, error: "Stock could not be updated. Please try again" };
  }
}
