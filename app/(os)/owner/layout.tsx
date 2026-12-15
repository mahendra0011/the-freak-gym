import type { Metadata } from "next";
import {
  currentPermissions,
  requireStaff,
} from "@/lib/auth/session";
import { isDbConfigured } from "@/lib/db/client";
import { listBranches } from "@/lib/os/settings";
import { getAttentionItems } from "@/lib/os/attention";
import OwnerShell from "@/components/os/owner/OwnerShell";
import AutoRefresh from "@/components/os/AutoRefresh";

export const metadata: Metadata = {
  title: { default: "Owner Panel", template: "%s · FREAK OS" },
  robots: { index: false, follow: false },
};

export default async function OwnerLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await requireStaff();
  const perms = await currentPermissions(user);

  let branches: { id: string; name: string }[] = [{ id: "demo", name: "Sadar Main" }];
  let attentionCount = 0;
  if (user.gymId && isDbConfigured()) {
    try {
      const [rows, items] = await Promise.all([
        listBranches(user.gymId),
        getAttentionItems(user.gymId).catch(() => []),
      ]);
      branches = rows.map((b) => ({ id: b.id, name: b.name }));
      attentionCount = items.length;
    } catch {
      // keep the demo branch label; bell stays badge-less on error
    }
  }

  return (
    <OwnerShell
      user={{ name: user.name, role: user.role }}
      perms={perms}
      branches={branches}
      attentionCount={attentionCount}
    >
      <AutoRefresh intervalMs={30000} />
      {children}
    </OwnerShell>
  );
}
