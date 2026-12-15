import type { Metadata } from "next";
import { requirePermission } from "@/lib/auth/session";
import { isDbConfigured } from "@/lib/db/client";
import {
  listAddons,
  listCoupons,
  listPlanRows,
  type AddonRow,
  type CouponRow,
  type PlanRow,
} from "@/lib/os/plans";
import PlanManager from "@/components/os/plans/PlanManager";
import ExtrasManager from "@/components/os/plans/ExtrasManager";

export const metadata: Metadata = { title: "Plans" };

const DEMO_ADDONS: AddonRow[] = [
  { id: "demo-addon-1", name: "Locker", price: "300.00", recurring: true },
  { id: "demo-addon-2", name: "Steam", price: "500.00", recurring: false },
  { id: "demo-addon-3", name: "Diet consult", price: "1000.00", recurring: false },
];

const DEMO_COUPONS: CouponRow[] = [
  { id: "demo-cpn-1", code: "DIWALI20", type: "percent", value: "20.00", validTo: "2026-11-15", usageLimit: 100 },
];

const DEMO: PlanRow[] = [
  {
    id: "demo-plan-1",
    name: "Monthly Gym",
    type: "monthly",
    durationDays: 30,
    price: "1500.00",
    joiningFee: "500.00",
    gstPercent: "18.00",
    freezeDaysAllowed: 0,
    bonusDays: 0,
    active: true,
  },
  {
    id: "demo-plan-2",
    name: "Quarterly Strength",
    type: "quarterly",
    durationDays: 90,
    price: "4000.00",
    joiningFee: "500.00",
    gstPercent: "18.00",
    freezeDaysAllowed: 7,
    bonusDays: 5,
    active: true,
  },
  {
    id: "demo-plan-3",
    name: "Yearly Beast",
    type: "yearly",
    durationDays: 365,
    price: "14000.00",
    joiningFee: "0.00",
    gstPercent: "18.00",
    freezeDaysAllowed: 15,
    bonusDays: 15,
    active: false,
  },
];

export default async function PlansPage() {
  const user = await requirePermission("plans.manage");

  let plans = DEMO;
  let addons = DEMO_ADDONS;
  let coupons = DEMO_COUPONS;
  let demo = true;

  if (user.gymId && isDbConfigured()) {
    demo = false;
    plans = [];
    addons = [];
    coupons = [];
    try {
      [plans, addons, coupons] = await Promise.all([
        listPlanRows(user.gymId),
        listAddons(user.gymId),
        listCoupons(user.gymId),
      ]);
    } catch {
      // DB unreachable → demo catalogue
    }
  }

  return (
    <div className="mx-auto max-w-7xl">
      <PlanManager plans={plans} demo={demo} />
      <ExtrasManager addons={addons} coupons={coupons} />
    </div>
  );
}
