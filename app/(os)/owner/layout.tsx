import type { Metadata } from "next";
import { unstable_cache } from "next/cache";
import {
  currentPermissions,
  requireStaff,
} from "@/lib/auth/session";
import { isDbConfigured } from "@/lib/db/client";
import { listBranches } from "@/lib/os/settings";
import { getAttentionItems } from "@/lib/os/attention";
import { listNotifications, unreadNotificationCount, type NotificationRow } from "@/lib/os/notifications";
import OwnerShell from "@/components/os/owner/OwnerShell";
import AutoRefresh from "@/components/os/AutoRefresh";
import WelcomeSplash from "@/components/os/WelcomeSplash";

export const metadata: Metadata = {
  title: { default: "Owner Panel", template: "%s · FREAK OS" },
  robots: { index: false, follow: false },
};

const getLayoutMetaCached = unstable_cache(
  async (gymId: string, userId: string) => {
    const [rows, items, notifRows, unreadCount] = await Promise.all([
      listBranches(gymId),
      getAttentionItems(gymId).catch(() => []),
      listNotifications(userId, 15).catch(() => []),
      unreadNotificationCount(userId).catch(() => 0),
    ]);
    return {
      branches: rows.map((b) => ({ id: b.id, name: b.name })),
      attentionCount: items.length,
      notifs: notifRows,
      unreadNotifCount: unreadCount,
    };
  },
  ["owner-layout-meta"],
  { revalidate: 45 }
);

export default async function OwnerLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await requireStaff();
  const perms = await currentPermissions(user);

  let branches: { id: string; name: string }[] = [{ id: "demo", name: "Sadar Main" }];
  let attentionCount = 0;
  let notifs: NotificationRow[] = [];
  let unreadNotifCount = 0;
  if (user.gymId && isDbConfigured()) {
    try {
      const meta = await getLayoutMetaCached(user.gymId, user.id);
      branches = meta.branches;
      attentionCount = meta.attentionCount;
      notifs = meta.notifs;
      unreadNotifCount = meta.unreadNotifCount;
    } catch {
      // keep the demo branch label; badges stay clean on error
    }
  }

  return (
    <OwnerShell
      user={{ name: user.name, role: user.role }}
      perms={perms}
      branches={branches}
      attentionCount={attentionCount}
      notifications={notifs}
      unreadNotifCount={unreadNotifCount}
    >
      <WelcomeSplash />
      <AutoRefresh intervalMs={120000} />
      {children}
    </OwnerShell>
  );
}
