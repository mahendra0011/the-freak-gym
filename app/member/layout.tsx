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
  const dbReady = isDbConfigured();
  const [unread, gymSettings] = await Promise.all([
    dbReady ? unreadNotificationCount(user.id).catch(() => 0) : Promise.resolve(0),
    user.gymId && dbReady ? getGymSettings(user.gymId).catch(() => null) : Promise.resolve(null),
  ]);

  return (
    <MemberChrome
      userName={user.name}
      unread={unread}
      lang={normalizeLang(user.language)}
      gymName={gymSettings?.name || "THE FREAK GYM"}
      gymLogo={gymSettings?.logoUrl || "/images/logo-thumb.webp"}
    >
      <WelcomeSplash />
      <AutoRefresh intervalMs={120000} />
      {children}
    </MemberChrome>
  );
}
