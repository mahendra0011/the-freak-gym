import type { Metadata } from "next";
import { requirePermission } from "@/lib/auth/session";
import { isDbConfigured } from "@/lib/db/client";
import { getWebsiteSections, type WebsiteSections } from "@/lib/os/settings";
import WebsiteEditor from "@/components/os/website/WebsiteEditor";

export const metadata: Metadata = { title: "Website" };

export default async function WebsitePage() {
  const user = await requirePermission("settings.manage");

  let initial: Partial<WebsiteSections> = {};
  if (user.gymId && isDbConfigured()) {
    initial = await getWebsiteSections(user.gymId).catch(() => ({}));
  }

  return <WebsiteEditor initial={initial} />;
}
