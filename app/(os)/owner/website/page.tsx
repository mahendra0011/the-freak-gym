import type { Metadata } from "next";
import Link from "next/link";
import { requirePermission } from "@/lib/auth/session";
import { isDbConfigured } from "@/lib/db/client";
import { getGymSettings } from "@/lib/os/settings";
import { ModuleHeader, Panel, Tag } from "@/components/os/owner/OwnerModule";

export const metadata: Metadata = { title: "Website" };

const PAGES = [
  { href: "/", label: "Landing page", desc: "Hero, plans, trainers, gallery, reviews, FAQ, contact + lead capture" },
  { href: "/tools/calculators", label: "Free calculators", desc: "BMI, BMR, TDEE, body fat, 1RM, protein, water, goal timeline" },
  { href: "/blog", label: "Blog", desc: "SEO articles (weight loss Jabalpur, beginner workout, protein sources)" },
  { href: "/privacy", label: "Privacy policy", desc: "DPDP-aligned privacy page" },
  { href: "/sitemap.xml", label: "Sitemap", desc: "Auto-generated sitemap for search engines" },
];

export default async function WebsitePage() {
  const user = await requirePermission("settings.manage");
  const settings = user.gymId && isDbConfigured() ? await getGymSettings(user.gymId) : null;

  return (
    <div className="mx-auto max-w-4xl space-y-4">
      <ModuleHeader
        title="Website"
        desc="Public marketing site ke pages live hain aur enquiry form seedha Leads me aati hai."
        action={
          <Link href="/owner/settings" className="os-btn os-btn-secondary os-btn-sm">
            Edit gym profile
          </Link>
        }
      />
      <Panel title="Gym profile (website par dikhta hai)">
        <div className="grid gap-3 p-4 sm:grid-cols-2">
          <div>
            <p className="text-[10px] uppercase tracking-[0.14em] text-os-muted">Gym name</p>
            <p className="mt-1 text-[13px] font-semibold text-os-text">{settings?.name ?? "—"}</p>
          </div>
          <div>
            <p className="text-[10px] uppercase tracking-[0.14em] text-os-muted">Address</p>
            <p className="mt-1 text-[13px] text-os-secondary">{settings?.address ?? "—"}</p>
          </div>
          <div>
            <p className="text-[10px] uppercase tracking-[0.14em] text-os-muted">GST</p>
            <p className="mt-1 text-[13px] text-os-secondary">{settings?.gstNo ?? "Not set"}</p>
          </div>
          <div>
            <p className="text-[10px] uppercase tracking-[0.14em] text-os-muted">Plan</p>
            <Tag tone="ok">{settings?.plan ?? "starter"}</Tag>
          </div>
        </div>
      </Panel>
      <Panel title="Live pages">
        <div className="divide-y divide-os-line/70">
          {PAGES.map((p) => (
            <div key={p.href} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
              <div>
                <p className="text-[13px] font-semibold text-os-text">{p.label}</p>
                <p className="mt-0.5 text-[11.5px] text-os-muted">{p.desc}</p>
              </div>
              <Link href={p.href} target="_blank" className="text-[11.5px] font-semibold text-os-accent hover:underline">
                Open →
              </Link>
            </div>
          ))}
        </div>
      </Panel>
    </div>
  );
}
