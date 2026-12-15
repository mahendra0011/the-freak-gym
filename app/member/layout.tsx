import type { Metadata } from "next";
import { requireUser } from "@/lib/auth/session";
import { isDbConfigured } from "@/lib/db/client";
import { unreadNotificationCount } from "@/lib/os/notifications";
import MemberChrome from "./MemberChrome";
import AutoRefresh from "@/components/os/AutoRefresh";
import { normalizeLang } from "@/lib/os/i18n";

export const metadata: Metadata = { title: "Member Dashboard" };

export default async function MemberLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await requireUser();
  const unread = isDbConfigured() ? await unreadNotificationCount(user.id).catch(() => 0) : 0;

  return (
    <MemberChrome userName={user.name} unread={unread} lang={normalizeLang(user.language)}>
      <AutoRefresh intervalMs={30000} />
      {children}
    </MemberChrome>
  );
}
