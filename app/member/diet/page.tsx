import type { Metadata } from "next";
import Link from "next/link";
import { Apple, Flame, ShoppingBasket, Utensils } from "lucide-react";
import { requireUser } from "@/lib/auth/session";
import { isDbConfigured } from "@/lib/db/client";
import { getMemberIdByUserId } from "@/lib/os/members";
import { getActiveDietPlan, getCoaching, getMemberGroceryList } from "@/lib/os/coaching";
import FoodLogPanel from "@/components/os/member/FoodLogPanel";
import { DeleteFoodButton } from "@/components/os/member/DeleteButtons";
import JoinGymCard from "@/components/os/member/JoinGymCard";
import WaterTracker from "@/components/os/member/WaterTracker";
import RequestPlanButton from "@/components/os/member/RequestPlanButton";
import SwapMealButton from "@/components/os/member/SwapMealButton";
import ThaliScanner from "@/components/os/member/ThaliScanner";
import { getDietSyncView } from "@/lib/os/dietSync";

export const metadata: Metadata = { title: "Diet" };

const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const MEAL_LABEL: Record<string, string> = {
  breakfast: "Breakfast",
  lunch: "Lunch",
  snack: "Snack",
  post_workout: "Post-workout",
  dinner: "Dinner",
};

export default async function MemberDietPage() {
  const user = await requireUser();
  if (!user.gymId || !isDbConfigured()) {
    return (
      <div className="space-y-4">
        <h1 className="text-2xl font-semibold text-os-text">Diet</h1>
        <p className="text-[12px] text-os-muted">Your diet plan will appear once the database is configured.</p>
        <JoinGymCard />
      </div>
    );
  }

  const memberId = await getMemberIdByUserId(user.gymId, user.id);
  if (!memberId) {
    return (
      <div className="space-y-4">
        <h1 className="text-2xl font-semibold text-os-text">Diet</h1>
        <p className="text-[12px] text-os-muted">Join with your gym code first.</p>
        <JoinGymCard />
      </div>
    );
  }

  const [coaching, plan, sync] = await Promise.all([
    getCoaching(user.gymId, memberId),
    getActiveDietPlan(user.gymId, memberId),
    getDietSyncView(user.gymId, memberId).catch(() => null),
  ]);
  const grocery = plan
    ? await getMemberGroceryList(user.gymId, memberId, plan.id).catch(() => [])
    : [];
  const groceryTotal = grocery.reduce((a, g) => a + g.cost, 0);

  const todayIdx = (new Date().getDay() + 6) % 7;
  const kcalTarget = coaching.target?.calories ?? 0;
  const proteinTarget = coaching.target?.proteinG ?? 0;
  const remaining = Math.max(0, kcalTarget - coaching.todayKcal);
  const waterTargetGlasses = Math.max(1, Math.round((coaching.waterTargetMl ?? 2500) / 250));

  return (
    <div className="space-y-4">
      <div className="relative overflow-hidden rounded-2xl border border-os-line bg-os-surface">
        <img
          src="/images/generated/indian-diet-thali.jpg"
          alt="Indian balanced protein thali"
          className="h-36 w-full object-cover opacity-45 sm:h-44"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-[#05070a] via-[#05070a]/80 to-transparent" />
        <div className="absolute inset-0 flex flex-col justify-center px-5">
          <p className="text-[11px] font-bold uppercase tracking-wider text-[#7cc4ff]">Nutrition</p>
          <h1 className="mt-0.5 text-[24px] font-semibold tracking-[-0.03em] text-white sm:text-[26px]">
            Today&apos;s diet plan
          </h1>
          <p className="mt-1 text-[12px] text-white/70">
            {coaching.goal?.goal ? `Goal: ${coaching.goal.goal.replace(/_/g, " ")} | ` : ""}
            {coaching.goal?.dietType ?? "veg"}
            {coaching.goal?.allergies ? ` | allergies: ${coaching.goal.allergies}` : ""}
          </p>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <div className="rounded-2xl border border-os-line bg-os-surface p-4">
          <div className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-wider text-os-muted">
            <Flame className="h-3.5 w-3.5 text-os-warning" /> Calories
          </div>
          <p className="mt-2 text-[22px] font-semibold text-os-text tabular-nums">
            {coaching.todayKcal} <span className="text-[12px] font-normal text-os-muted">/ {kcalTarget || "-"} kcal</span>
          </p>
          <p className="mt-1 text-[11px] text-os-muted">{remaining} kcal remaining</p>
        </div>
        <div className="rounded-2xl border border-os-line bg-os-surface p-4">
          <div className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-wider text-os-muted">
            <Apple className="h-3.5 w-3.5 text-os-accent" /> Protein
          </div>
          <p className="mt-2 text-[22px] font-semibold text-os-text tabular-nums">
            {Math.round(coaching.todayProtein)} <span className="text-[12px] font-normal text-os-muted">/ {proteinTarget || "-"} g</span>
          </p>
        </div>
        <div className="rounded-2xl border border-os-line bg-os-surface p-4">
          <div className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-wider text-os-muted">
            <Utensils className="h-3.5 w-3.5 text-os-success" /> Logged meals
          </div>
          <p className="mt-2 text-[22px] font-semibold text-os-text tabular-nums">{coaching.todayMeals.length}</p>
          <Link href="/member/onboarding" className="mt-1 inline-block text-[11px] font-semibold text-os-accent hover:underline">
            Update goals
          </Link>
        </div>
      </div>

      {sync && sync.hasBaseTarget && (
        <section className="rounded-2xl border border-os-accent/30 bg-os-accent/5 p-4">
          <div className="flex flex-wrap items-center gap-2">
            <p className="text-[10px] font-bold uppercase tracking-wider text-os-accent">Gym-synced diet</p>
            <span className="rounded-full border border-os-line bg-os-surface px-2 py-0.5 text-[10px] font-semibold text-os-secondary">
              {sync.adjustment.dayLabel}
            </span>
            {sync.fastingLabel && (
              <span className="rounded-full border border-os-warning/40 bg-os-warning/10 px-2 py-0.5 text-[10px] font-semibold text-os-warning">
                {sync.fastingLabel} fasting mode
              </span>
            )}
            <Link href="/member/wellness?tab=fasting" className="ml-auto text-[11px] font-semibold text-os-accent hover:underline">
              Fasting planner
            </Link>
          </div>
          <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
            <div className="rounded-xl border border-os-line bg-os-surface p-2.5">
              <p className="text-[9px] uppercase tracking-wider text-os-muted">Calories today</p>
              <p className="text-[16px] font-semibold tabular-nums text-os-text">
                {sync.final.calories}
                {sync.adjustment.deltaKcal !== 0 && (
                  <span className={sync.adjustment.deltaKcal > 0 ? "ml-1 text-[10px] font-normal text-os-success" : "ml-1 text-[10px] font-normal text-os-warning"}>
                    {sync.adjustment.deltaKcal > 0 ? "+" : ""}
                    {sync.adjustment.deltaKcal}
                  </span>
                )}
              </p>
            </div>
            <div className="rounded-xl border border-os-line bg-os-surface p-2.5">
              <p className="text-[9px] uppercase tracking-wider text-os-muted">Protein</p>
              <p className="text-[16px] font-semibold tabular-nums text-os-text">{sync.final.proteinG} g</p>
            </div>
            <div className="rounded-xl border border-os-line bg-os-surface p-2.5">
              <p className="text-[9px] uppercase tracking-wider text-os-muted">Carbs</p>
              <p className="text-[16px] font-semibold tabular-nums text-os-text">
                {sync.final.carbsG} g
                {sync.adjustment.deltaCarbs !== 0 && (
                  <span className="ml-1 text-[10px] font-normal text-os-accent">
                    {sync.adjustment.deltaCarbs > 0 ? "+" : ""}
                    {sync.adjustment.deltaCarbs}
                  </span>
                )}
              </p>
            </div>
            <div className="rounded-xl border border-os-line bg-os-surface p-2.5">
              <p className="text-[9px] uppercase tracking-wider text-os-muted">Fat</p>
              <p className="text-[16px] font-semibold tabular-nums text-os-text">{sync.final.fatG} g</p>
            </div>
          </div>
          <p className="mt-2 text-[11px] leading-relaxed text-os-secondary">{sync.adjustment.note}</p>
          {sync.fastingLabel && sync.fastingNote && <p className="mt-1 text-[11px] leading-relaxed text-os-accent">{sync.fastingMode ? sync.fastingLabel : ""}: {sync.fastingNote}</p>}
          <p className="mt-1 text-[10.5px] text-os-muted">
            Base target {sync.adjustment.base.calories} kcal is adjusted automatically from what you trained or logged today
            {sync.workoutTitle ? " (" + sync.workoutTitle + ")" : ""}. Leg day gets the biggest carb top-up; rest days trim carbs.
          </p>
        </section>
      )}

      <div className="grid gap-3 sm:grid-cols-2">
        <section className="rounded-2xl border border-os-line bg-os-surface p-4">
          <WaterTracker glasses={coaching.waterGlasses} targetGlasses={waterTargetGlasses} />
        </section>

        <section className="rounded-2xl border border-os-line bg-os-surface p-4">
          <div className="flex items-center justify-between">
            <p className="text-[10px] font-bold uppercase tracking-wider text-os-muted">Weekly grocery list</p>
            <ShoppingBasket className="h-4 w-4 text-emerald-400" />
          </div>
          {grocery.length === 0 ? (
            <p className="mt-2 text-[11.5px] leading-relaxed text-os-muted">
              Your grocery list is generated from your approved weekly plan.
            </p>
          ) : (
            <>
              <p className="mt-1.5 text-[11.5px] text-os-muted">
                {grocery.length} items for the week | est. Rs.{groceryTotal}
              </p>
              <details className="mt-2 rounded-xl border border-os-line bg-os-raised px-3 py-2">
                <summary className="cursor-pointer text-[11.5px] font-semibold text-os-accent">
                  View shopping list
                </summary>
                <ul className="mt-2 divide-y divide-os-line/70">
                  {grocery.map((g) => (
                    <li key={g.foodName} className="flex items-center justify-between gap-2 py-1.5 text-[11.5px]">
                      <span className="text-os-secondary">{g.foodName}</span>
                      <span className="whitespace-nowrap tabular-nums text-os-muted">
                        {g.qty} {g.unit} | Rs.{g.cost}
                      </span>
                    </li>
                  ))}
                </ul>
              </details>
            </>
          )}
        </section>
      </div>

      <section className="rounded-2xl border border-os-line bg-os-surface p-4">
        <h2 className="text-[13px] font-semibold text-os-text">Photo-to-calories thali scanner</h2>
        <p className="mt-0.5 mb-3 text-[11px] text-os-muted">Snap your plate, check the portions, confirm - the scanner learns your corrections.</p>
        <div className="mb-4 border-b border-os-line pb-4">
          <ThaliScanner />
        </div>
        <h2 className="text-[13px] font-semibold text-os-text">Food log</h2>
        <p className="mt-0.5 mb-3 text-[11px] text-os-muted">Search and add the food you ate.</p>
        <FoodLogPanel />
        {coaching.todayMeals.length > 0 && (
          <ul className="mt-3 space-y-1 border-t border-os-line pt-3">
            {coaching.todayMeals.map((m) => (
              <li key={m.id} className="flex items-center justify-between gap-2 text-[12px]">
                <span className="text-os-secondary">{m.label}</span>
                <span className="flex items-center gap-2">
                  <span className="tabular-nums text-os-text">
                    {m.kcal} kcal | {Math.round(Number(m.protein))} g
                  </span>
                  <DeleteFoodButton logId={m.id} />
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="rounded-2xl border border-os-line bg-os-surface">
        <div className="border-b border-os-line px-4 py-3">
          <h2 className="text-[13px] font-semibold text-os-text">Weekly plan</h2>
        </div>
        {!plan ? (
          <div className="px-5 py-8 text-center">
            <p className="text-[12.5px] font-semibold text-os-text">No approved plan yet</p>
            <p className="mx-auto mt-1 max-w-sm text-[11.5px] leading-relaxed text-os-muted">
              Your trainer will create and approve a plan. Until then, track with the food log - or ask for a fresh draft now.
            </p>
            <RequestPlanButton />
          </div>
        ) : (
          <div className="divide-y divide-os-line/70">
            {plan.days.map((day) => (
              <div key={day.dayIndex} className={day.dayIndex === todayIdx ? "bg-os-accent-soft/40 px-4 py-3" : "px-4 py-3"}>
                <div className="flex items-center justify-between">
                  <p className="text-[12px] font-semibold text-os-text">
                    {DAYS[day.dayIndex]}
                    {day.dayIndex === todayIdx && <span className="ml-2 text-[9px] font-bold uppercase text-os-accent">today</span>}
                  </p>
                  <p className="text-[10.5px] text-os-muted tabular-nums">
                    {day.meals.reduce((a, m) => a + m.kcal, 0)} kcal
                  </p>
                </div>
                <div className="mt-2 grid gap-1.5 sm:grid-cols-2">
                  {day.meals.map((m, i) => (
                    <div key={`${m.mealType}-${i}`} className="flex items-start justify-between gap-2 text-[11.5px]">
                      <span className="shrink-0 text-os-muted">{MEAL_LABEL[m.mealType] ?? m.mealType}</span>
                      <span className="flex min-w-0 flex-1 items-start justify-end gap-1.5 text-right">
                        <span className="text-os-secondary">
                          {m.foodName} <span className="text-os-muted">× {Number(m.qty)}</span>
                          <span className="block text-[10px] text-os-muted">
                            {m.kcal} kcal | {Math.round(Number(m.protein))} g protein
                          </span>
                        </span>
                        {day.dayIndex === todayIdx && m.id && <SwapMealButton mealId={m.id} />}
                      </span>
                    </div>
                  ))}
                  {day.meals.length === 0 && <p className="text-[11px] text-os-muted">No meals</p>}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
