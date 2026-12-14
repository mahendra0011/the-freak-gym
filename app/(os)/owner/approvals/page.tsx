import type { Metadata } from "next";
import { requirePermission } from "@/lib/auth/session";
import { isDbConfigured } from "@/lib/db/client";
import { listDietPlans } from "@/lib/os/coaching";
import PageHeader from "@/components/os/PageHeader";
import ApprovalsBoard from "@/components/os/owner/ApprovalsBoard";

export const metadata: Metadata = { title: "Approvals" };

export default async function ApprovalsPage() {
  const user = await requirePermission("training.assign");

  let pending = [] as Awaited<ReturnType<typeof listDietPlans>>;
  if (user.gymId && isDbConfigured()) {
    try {
      const plans = await listDietPlans(user.gymId);
      pending = plans.filter((p) => p.status === "draft");
    } catch {
      pending = [];
    }
  }

  return (
    <div className="mx-auto max-w-5xl space-y-5">
      <PageHeader
        eyebrow="THE FREAK GYM · WORKFLOW"
        title="Approvals"
        subtitle="AI-generated diet plans approve karo — member ko tab hi dikhega jab approve ho. Approve karte hi member ke diet page pe live ho jata hai."
      />
      <ApprovalsBoard plans={pending} />
    </div>
  );
}
