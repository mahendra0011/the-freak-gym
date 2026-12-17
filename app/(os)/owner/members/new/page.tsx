import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { requirePermission } from "@/lib/auth/session";
import { isDbConfigured } from "@/lib/db/client";
import { listBatches, listPlans } from "@/lib/os/members";
import { getGymSettings } from "@/lib/os/settings";
import MemberForm from "@/components/os/members/MemberForm";
import PageHeader from "@/components/os/PageHeader";

export const metadata: Metadata = { title: "Add Member" };

export default async function NewMemberPage({
  searchParams,
}: {
  searchParams?: Promise<Record<string, string | string[] | undefined>>;
}) {
  const user = await requirePermission("members.create");
  const sp = (await searchParams) ?? {};
  const initName = Array.isArray(sp.name) ? sp.name[0] : sp.name;
  const initPhone = Array.isArray(sp.phone) ? sp.phone[0] : sp.phone;
  const initSource = Array.isArray(sp.source) ? sp.source[0] : sp.source;

  let plans: Awaited<ReturnType<typeof listPlans>> = [];
  let batches: Awaited<ReturnType<typeof listBatches>> = [];
  let customDefs: string[] = [];
  if (user.gymId && isDbConfigured()) {
    try {
      const [p, b, g] = await Promise.all([
        listPlans(user.gymId),
        listBatches(user.gymId),
        getGymSettings(user.gymId),
      ]);
      plans = p;
      batches = b;
      customDefs = g?.customDefs ?? [];
    } catch {
      plans = [];
      batches = [];
    }
  }

  return (
    <div className="mx-auto max-w-4xl">
      <Link
        href="/owner/members"
        className="inline-flex items-center gap-1 text-[11px] text-white/35 transition hover:text-white/70"
      >
        <ArrowLeft className="h-3 w-3" /> Members
      </Link>

      <PageHeader
        eyebrow="Admission"
        title="Add Member"
        subtitle="Basic details, plan + payment, emergency contact and health declaration."
      />

      <div className="mt-6">
        <MemberForm
          plans={plans}
          batches={batches}
          customDefs={customDefs}
          initialValues={{ name: initName ?? "", phone: initPhone ?? "", source: initSource ?? "" }}
        />
      </div>
    </div>
  );
}
