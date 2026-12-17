import type { Metadata } from "next";
import { requireUser } from "@/lib/auth/session";
import { isDbConfigured } from "@/lib/db/client";
import { unreadNotificationCount } from "@/lib/os/notifications";
import { getGymSettings } from "@/lib/os/settings";
import MemberChrome from "./MemberChrome";
import AutoRefresh from "@/components/os/AutoRefresh";
import WelcomeSplash from "@/components/os/WelcomeSplash";
import { normalizeLang } from "@/lib/os/i18n";

export const metadata: Metadata = { title: "Member Dashboard" };

export default async function MemberLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await requireUser();
  const unread = isDbConfigured() ? await unreadNotificationCount(user.id).catch(() => 0) : 0;
  const gymSettings =
    user.gymId && isDbConfigured() ? await getGymSettings(user.gymId).catch(() => null) : null;

  return (
    <MemberChrome
      userName={user.name}
      unread={unread}
      lang={normalizeLang(user.language)}
      gymName={gymSettings?.name || "THE FREAK GYM"}
      gymLogo={gymSettings?.logoUrl || "/images/logo-thumb.webp"}
    >
      <WelcomeSplash />
      <AutoRefresh intervalMs={30000} />
      {children}
    </MemberChrome>
  );
}
