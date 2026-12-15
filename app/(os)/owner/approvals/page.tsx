import type { Metadata } from "next";
import { requirePermission } from "@/lib/auth/session";
import { isDbConfigured } from "@/lib/db/client";
import { listDietPlans } from "@/lib/os/coaching";
import { listJoinRequests } from "@/lib/os/members";
import PageHeader from "@/components/os/PageHeader";
import ApprovalsBoard from "@/components/os/owner/ApprovalsBoard";
import JoinRequestsBoard from "@/components/os/owner/JoinRequestsBoard";

export const metadata: Metadata = { title: "Approvals" };

export default async function ApprovalsPage() {
  const user = await requirePermission("training.assign");

  let pending = [] as Awaited<ReturnType<typeof listDietPlans>>;
  let joinRequests: Awaited<ReturnType<typeof listJoinRequests>> = [];
  if (user.gymId && isDbConfigured()) {
    try {
      const plans = await listDietPlans(user.gymId);
      pending = plans.filter((p) => p.status === "draft");
    } catch {
      pending = [];
    }
    joinRequests = await listJoinRequests(user.gymId).catch(() => []);
  }

  return (
    <div className="mx-auto max-w-5xl space-y-5">
      <PageHeader
        eyebrow="THE FREAK GYM · WORKFLOW"
        title="Approvals"
        subtitle="Approve new member joins and AI-generated diet plans. Diet plans go live for the member instantly after approval."
      />
      <JoinRequestsBoard requests={joinRequests} />
      <ApprovalsBoard plans={pending} />
    </div>
  );
}
