import type { Metadata } from "next";
import { requireUser } from "@/lib/auth/session";
import { isDbConfigured } from "@/lib/db/client";
import { listNotifications } from "@/lib/os/notifications";
import NotificationsPanel from "@/components/os/member/NotificationsPanel";

export const metadata: Metadata = { title: "Notifications" };

export default async function MemberNotificationsPage() {
  const user = await requireUser();
  const rows = isDbConfigured() ? await listNotifications(user.id) : [];

  return (
    <div className="space-y-4">
      <div>
        <p className="text-[11px] font-bold uppercase tracking-wider text-os-muted">Updates</p>
        <h1 className="text-[26px] font-semibold tracking-[-0.03em] text-os-text">Notifications</h1>
        <p className="mt-1 text-[12px] text-os-muted">
          Diet approvals, trainer replies aur membership alerts — sab yahan.
        </p>
      </div>
      <NotificationsPanel rows={rows} />
    </div>
  );
}
