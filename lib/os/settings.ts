import { asc, eq } from "drizzle-orm";
import { withTenant } from "@/lib/db/client";
import { branches, gyms } from "@/lib/db/schema";

export type GymSettings = {
  id: string;
  name: string;
  gstNo: string | null;
  address: string | null;
  timezone: string;
  plan: string;
  holidays: string;
  rules: string;
  customDefs: string[];
  autoBlockExpired: boolean;
  currency: string;
};

export function gymCodeOf(id: string): string {
  return id.replace(/-/g, "").slice(0, 8).toUpperCase();
}

export type BranchRow = {
  id: string;
  name: string;
  address: string | null;
  hoursJson: unknown;
};

export async function getGymSettings(gymId: string): Promise<GymSettings | null> {
  return withTenant(gymId, async (tx) => {
    const [gym] = await tx.select().from(gyms).where(eq(gyms.id, gymId)).limit(1);
    if (!gym) return null;
    const branding = (gym.brandingJson ?? {}) as Record<string, unknown>;
    return {
      id: gym.id,
      name: gym.name,
      gstNo: gym.gstNo,
      address: gym.address,
      timezone: gym.timezone,
      plan: gym.plan,
      holidays: typeof branding.holidays === "string" ? branding.holidays : "",
      rules: typeof branding.rules === "string" ? branding.rules : "",
      customDefs: Array.isArray(branding.customFields)
        ? (branding.customFields as string[])
        : [],
      autoBlockExpired: branding.autoBlockExpired === true,
      currency: typeof branding.currency === "string" && branding.currency.trim() ? branding.currency.trim().toUpperCase() : "INR",
    };
  });
}

export async function updateGymSettings(
  gymId: string,
  input: { name: string; gstNo?: string; address?: string; holidays?: string; rules?: string; customFields?: string; autoBlockExpired?: boolean; currency?: string }
): Promise<void> {
  await withTenant(gymId, async (tx) => {
    const [existing] = await tx
      .select({ brandingJson: gyms.brandingJson })
      .from(gyms)
      .where(eq(gyms.id, gymId))
      .limit(1);
    const branding = {
      ...((existing?.brandingJson ?? {}) as Record<string, unknown>),
      holidays: input.holidays?.trim() ?? "",
      rules: input.rules?.trim() ?? "",
      customFields: (input.customFields ?? "")
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean),
      autoBlockExpired: input.autoBlockExpired === true,
      currency: (input.currency?.trim().toUpperCase() || "INR").slice(0, 3),
    };

    await tx
      .update(gyms)
      .set({
        name: input.name.trim(),
        gstNo: input.gstNo?.trim() || null,
        address: input.address?.trim() || null,
        brandingJson: branding,
      })
      .where(eq(gyms.id, gymId));
  });
}

export async function listBranches(gymId: string): Promise<BranchRow[]> {
  return withTenant(gymId, async (tx) => {
    return tx
      .select({
        id: branches.id,
        name: branches.name,
        address: branches.address,
        hoursJson: branches.hoursJson,
      })
      .from(branches)
      .orderBy(asc(branches.createdAt));
  });
}

export async function createBranch(
  gymId: string,
  input: { name: string; address?: string; monSat?: string; sun?: string }
): Promise<{ id: string }> {
  return withTenant(gymId, async (tx) => {
    const [row] = await tx
      .insert(branches)
      .values({
        gymId,
        name: input.name.trim(),
        address: input.address?.trim() || null,
        hoursJson: {
          monSat: input.monSat?.trim() || null,
          sun: input.sun?.trim() || null,
        },
      })
      .returning({ id: branches.id });
    return { id: row.id };
  });
}
