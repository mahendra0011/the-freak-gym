import type { Metadata } from "next";
import { requireUser } from "@/lib/auth/session";
import { isDbConfigured } from "@/lib/db/client";
import { getMemberIdByUserId } from "@/lib/os/members";
import { getCoaching } from "@/lib/os/coaching";
import OnboardingForm from "@/components/os/member/OnboardingForm";
import JoinGymCard from "@/components/os/member/JoinGymCard";

export const metadata: Metadata = { title: "Onboarding" };

export default async function MemberOnboardingPage() {
  const user = await requireUser();

  if (!user.gymId || !isDbConfigured()) {
    return (
      <div className="space-y-4">
        <h1 className="text-2xl font-semibold text-os-text">Onboarding</h1>
        <JoinGymCard />
      </div>
    );
  }

  const memberId = await getMemberIdByUserId(user.gymId, user.id);
  if (!memberId) {
    return (
      <div className="space-y-4">
        <h1 className="text-2xl font-semibold text-os-text">Onboarding</h1>
        <p className="text-[12px] text-os-muted">Join with a gym code to complete your profile.</p>
        <JoinGymCard />
      </div>
    );
  }

  const coaching = await getCoaching(user.gymId, memberId);
  const g = coaching.goal;

  return (
    <div className="space-y-4">
      <div>
        <p className="text-[11px] font-bold uppercase tracking-wider text-os-muted">Profile</p>
        <h1 className="text-[26px] font-semibold tracking-[-0.03em] text-os-text">Onboarding</h1>
        <p className="mt-1 text-[12px] text-os-muted">
          These details drive your diet, workout and calorie targets. You can update them anytime.
        </p>
      </div>
      <OnboardingForm
        name={user.name}
        initial={
          g
            ? {
                goal: g.goal as
                  | "fat_loss"
                  | "fat_loss_aggressive"
                  | "maintain"
                  | "lean_gain"
                  | "bulk"
                  | "recomp"
                  | "endurance",
                dietType: g.dietType as "veg" | "nonveg" | "egg" | "jain" | "vegan",
                heightCm: g.heightCm ?? undefined,
                weightKg: g.weightKg ?? undefined,
                targetWeightKg: g.targetWeight ?? undefined,
                bodyFatPct: g.bodyFatPct != null ? String(Number(g.bodyFatPct)) : "",
                injuries: g.injuries ?? "",
                activity: g.activityLevel as "sedentary" | "light" | "moderate" | "very" | "extra",
                allergies: g.allergies ?? "",
                conditions: g.conditions ?? "",
                budget: g.budget != null ? String(g.budget) : "",
                daysPerWeek: String(g.daysPerWeek),
                equipment: g.equipment as "gym" | "home" | "dumbbell" | "bodyweight",
                experience: g.experience as "beginner" | "intermediate" | "advanced",
                sex:
                  g.sex === "female" || g.sex === "male"
                    ? g.sex
                    : user.gender === "female" || user.gender === "male"
                      ? user.gender
                      : undefined,
                age: g.ageYears != null ? String(g.ageYears) : undefined,
              }
            : undefined
        }
      />
    </div>
  );
}
