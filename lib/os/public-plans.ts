import { unstable_cache } from "next/cache";
import { and, asc, eq } from "drizzle-orm";
import { getDb } from "@/lib/db/client";
import { gyms, membershipPlans } from "@/lib/db/schema";
import { plans as staticPlans, type Plan } from "@/data/plans";

export type PublicPlan = Plan & {
  /** GST % applied to this plan (0 when unknown / static fallback). */
  gstPercent: number;
  /** One-time admission fee in ₹ (0 when unknown / static fallback). */
  joiningFee: number;
};

const PT_NAME = /\bpt\b|personal\s*training/i;

function monthsFor(days: number): number {
  return Math.max(1, Math.round(days / 30.4));
}

/**
 * Public pricing cards come from the gym's real plans (Plans & Pricing page),
 * so the website can never advertise a price the invoice will not honour.
 * Falls back to the reviewed static list when the DB is not configured or the
 * gym has no active plans yet.
 */
export const PUBLIC_PLANS_TAG = "public-plans";

// Landing page pricing changes rarely but was hitting the remote DB twice on
// EVERY visit (~600ms before TTFB). Cached 5 min and invalidated when the
// owner saves/toggles a plan (app/actions/plans.ts).
export async function getPublicPlans(): Promise<{
  plans: PublicPlan[];
  live: boolean;
}> {
  return getCachedPublicPlans();
}

const getCachedPublicPlans = unstable_cache(
  async (): Promise<{ plans: PublicPlan[]; live: boolean }> => {
  const fallback: PublicPlan[] = staticPlans.map((p) => ({
    ...p,
    gstPercent: 18,
    joiningFee: 0,
  }));

  const db = getDb();
  if (!db) return { plans: fallback, live: false };

  try {
    const [gym] = await db
      .select({ id: gyms.id })
      .from(gyms)
      .orderBy(asc(gyms.createdAt))
      .limit(1);
    if (!gym) return { plans: fallback, live: false };

    const rows = await db
      .select({
        id: membershipPlans.id,
        name: membershipPlans.name,
        type: membershipPlans.type,
        durationDays: membershipPlans.durationDays,
        price: membershipPlans.price,
        joiningFee: membershipPlans.joiningFee,
        gstPercent: membershipPlans.gstPercent,
        sortOrder: membershipPlans.sortOrder,
      })
      .from(membershipPlans)
      .where(and(eq(membershipPlans.gymId, gym.id), eq(membershipPlans.active, true)))
      .orderBy(asc(membershipPlans.sortOrder));

    const usable = rows.filter(
      (r) => r.type !== "day_pass" && Number(r.price) > 0
    );
    const base = usable.filter((r) => !PT_NAME.test(r.name));
    if (base.length === 0) return { plans: fallback, live: false };

    const ptPlans = usable.filter((r) => PT_NAME.test(r.name));

    const mapped: PublicPlan[] = base.map((row) => {
      const months = monthsFor(row.durationDays);
      const meta = staticPlans.find((p) => p.durationMonths === months);
      const pt = ptPlans.find(
        (p) => Math.abs(p.durationDays - row.durationDays) <= 5
      );
      const basePrice = Number(row.price);
      return {
        id: row.id,
        name: row.name.toUpperCase(),
        durationMonths: months,
        gymOnlyPrice: basePrice,
        gymPtPrice: pt ? Number(pt.price) : (meta?.gymPtPrice ?? basePrice),
        badge: meta?.badge,
        popular: meta?.popular,
        features: meta?.features ?? staticPlans[0].features,
        gstPercent: Number(row.gstPercent ?? 0),
        joiningFee: Number(row.joiningFee ?? 0),
      };
    });

    return { plans: mapped, live: true };
  } catch {
    return { plans: fallback, live: false };
  }
  },
  ["public-plans"],
  { revalidate: 300, tags: [PUBLIC_PLANS_TAG] }
);
