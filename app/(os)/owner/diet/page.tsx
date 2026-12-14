import type { Metadata } from "next";
import { requirePermission } from "@/lib/auth/session";
import { isDbConfigured } from "@/lib/db/client";
import { listDietPlans, listMemberCoaching } from "@/lib/os/coaching";
import DietPlansBoard from "@/components/os/owner/DietPlansBoard";
import { ModuleHeader, StatGrid } from "@/components/os/owner/OwnerModule";

export const metadata: Metadata = { title: "Diet Plans" };

export default async function DietPage() {
  const user = await requirePermission("training.assign");
  const [members, plans] = user.gymId && isDbConfigured()
    ? await Promise.all([listMemberCoaching(user.gymId), listDietPlans(user.gymId)])
    : [[], []];

  const approved = plans.filter((p) => p.status === "approved").length;
  const drafts = plans.filter((p) => p.status === "draft").length;

  return (
    <div className="mx-auto max-w-6xl space-y-4">
      <ModuleHeader
        title="Diet Plans"
        desc="Generate a 7-day plan from the member's goal, calories, allergies and conditions. Allergy hard-block is enforced. Draft plans stay hidden from members until approved."
      />
      <StatGrid
        items={[
          { label: "Members with goals", value: members.filter((m) => m.goal).length, hint: `${members.length} total members` },
          { label: "Approved plans", value: approved, hint: "Visible to members" },
          { label: "Draft plans", value: drafts, hint: "Waiting for approval" },
          { label: "Allergy flags", value: members.filter((m) => m.allergies).length, hint: "Hard-blocked in generator" },
        ]}
      />
      <DietPlansBoard members={members} plans={plans} />
    </div>
  );
}
