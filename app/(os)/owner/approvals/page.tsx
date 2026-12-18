import type { Metadata } from "next";
import { currentPermissions, requirePermission } from "@/lib/auth/session";
import { hasPermission } from "@/lib/auth/permissions";
import { isDbConfigured } from "@/lib/db/client";
import { listDietPlans } from "@/lib/os/coaching";
import { listJoinRequests, listRecentApprovals } from "@/lib/os/members";
import PageHeader from "@/components/os/PageHeader";
import ApprovalsBoard from "@/components/os/owner/ApprovalsBoard";
import JoinRequestsBoard from "@/components/os/owner/JoinRequestsBoard";
import GymQrCard from "@/components/os/owner/GymQrCard";
import RecentApprovalsCard from "@/components/os/owner/RecentApprovalsCard";
import ApprovalsTabs from "@/components/os/owner/ApprovalsTabs";

export const metadata: Metadata = { title: "Approvals" };

export default async function ApprovalsPage() {
  const user = await requirePermission("training.assign");
  const perms = await currentPermissions(user);
  const canSeeJoins =
    hasPermission({ role: user.role, perms }, "members.create") ||
    hasPermission({ role: user.role, perms }, "members.view");

  let pending = [] as Awaited<ReturnType<typeof listDietPlans>>;
  let joinRequests: Awaited<ReturnType<typeof listJoinRequests>> = [];
  let recentApprovals: Awaited<ReturnType<typeof listRecentApprovals>> = [];
  if (user.gymId && isDbConfigured()) {
    try {
      const plans = await listDietPlans(user.gymId);
      pending = plans.filter((p) => p.status === "draft");
    } catch {
      pending = [];
    }
    joinRequests = canSeeJoins
      ? await listJoinRequests(user.gymId).catch(() => [])
      : [];
    recentApprovals = canSeeJoins
      ? await listRecentApprovals(user.gymId).catch(() => [])
      : [];
  }

  return (
    <div className="mx-auto max-w-5xl space-y-5">
      <PageHeader
        eyebrow="THE FREAK GYM · WORKFLOW"
        title="Approvals"
        subtitle="Approve new member joins and AI-generated diet plans. Diet plans go live for the member instantly after approval."
      />
      {canSeeJoins && <GymQrCard />}
      <ApprovalsTabs
        pendingCount={(canSeeJoins ? joinRequests.length : 0) + pending.length}
        recentCount={recentApprovals.length}
        pendingContent={
          <div className="space-y-5">
            {canSeeJoins && <JoinRequestsBoard requests={joinRequests} />}
            <ApprovalsBoard plans={pending} />
          </div>
        }
        recentContent={<RecentApprovalsCard items={recentApprovals} />}
      />
    </div>
  );
}
