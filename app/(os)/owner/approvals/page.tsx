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
        subtitle="Approve AI-generated diet plans — members see a plan only after approval. Approval makes it live on the member's diet page instantly."
      />
      <ApprovalsBoard plans={pending} />
    </div>
  );
}
