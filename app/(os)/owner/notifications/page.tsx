import Link from "next/link";
import { AlertTriangle } from "lucide-react";
import { requireStaff } from "@/lib/auth/session";
import { isDbConfigured } from "@/lib/db/client";
import { listNotifications, type NotificationRow } from "@/lib/os/notifications";
import NotificationsPanel from "@/components/os/member/NotificationsPanel";
import PushToggle from "@/components/os/member/PushToggle";

export const dynamic = "force-dynamic";

export default async function OwnerNotificationsPage() {
  const user = await requireStaff();

  let rows: NotificationRow[] = [];
  if (isDbConfigured()) {
    try {
      rows = await listNotifications(user.id, 50);
    } catch {
      rows = [];
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-os-line pb-5">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-wider text-os-accent">
            Owner OS
          </p>
          <h1 className="mt-1 text-2xl font-bold text-os-text">Notifications</h1>
          <p className="mt-1 text-[13px] text-os-muted">
            All system notifications, activity alerts, and updates.
          </p>
        </div>
        <Link
          href="/owner/attention"
          className="inline-flex items-center gap-2 rounded-lg border border-os-warning/30 bg-os-warning/10 px-3.5 py-2 text-[12px] font-medium text-os-warning transition hover:bg-os-warning/15"
        >
          <AlertTriangle className="h-3.5 w-3.5" />
          Needs Attention
        </Link>
      </div>

      <div className="rounded-2xl border border-os-line bg-os-surface p-4">
        <p className="text-[12px] font-semibold text-os-text">Push notifications</p>
        <p className="mt-0.5 text-[11.5px] text-os-muted">
          Android / browser par alerts paane ke liye ON karo — join requests, enquiries, leave, salary aur payments.
        </p>
        <div className="mt-2">
          <PushToggle />
        </div>
      </div>

      <NotificationsPanel rows={rows} />
    </div>
  );
}
