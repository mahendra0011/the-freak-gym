import type { Metadata } from "next";
import Link from "next/link";
import { eq } from "drizzle-orm";
import { requirePermission } from "@/lib/auth/session";
import { isDbConfigured, withTenant } from "@/lib/db/client";
import { staff, users } from "@/lib/db/schema";
import { getStoreSettings } from "@/lib/os/store/core";
import { resolveStoreActor } from "@/lib/os/store/actor";
import { Empty, ModuleHeader, Panel } from "@/components/os/owner/OwnerModule";
import SettingsForm, { type StaffLimitRow } from "@/components/os/store/SettingsForm";

export const metadata: Metadata = { title: "Store Settings" };

export default async function StoreSettingsPage() {
  const user = await requirePermission("store.settings");
  if (!user.gymId || !isDbConfigured()) {
    return (
      <div className="mx-auto max-w-5xl space-y-5">
        <ModuleHeader title="Store Settings" desc="Invoice, tax, prefixes aur discount rules." />
        <Panel><Empty title="Settings available nahi hain" hint="Gym account + database configuration zaroori hai." /></Panel>
      </div>
    );
  }
  const gymId = user.gymId;
  const [settings, actor, staffList] = await Promise.all([
    getStoreSettings(gymId),
    resolveStoreActor(gymId, user),
    withTenant(gymId, async (tx) => {
      const rows = await tx
        .select({
          staffId: staff.id,
          userId: staff.userId,
          presetRole: staff.presetRole,
          storeDiscountLimit: staff.storeDiscountLimit,
          approvalPinHash: staff.approvalPinHash,
          name: users.name,
          email: users.email,
        })
        .from(staff)
        .innerJoin(users, eq(users.id, staff.userId))
        .where(eq(staff.gymId, gymId));
      return rows;
    }),
  ]);
  const staffRows: StaffLimitRow[] = staffList.map((s) => ({
    staffId: s.staffId,
    name: s.name ?? "Staff",
    email: s.email ?? null,
    presetRole: s.presetRole,
    storeDiscountLimit: Number(s.storeDiscountLimit ?? 0),
    hasPin: Boolean(s.approvalPinHash),
  }));
  const mine = staffList.find((s) => s.userId === actor.userId) ?? null;

  return (
    <div className="mx-auto max-w-5xl space-y-5">
      <ModuleHeader
        title="Store Settings"
        desc="Store profile, GST/invoice settings, document prefixes, payment modes, inventory rules aur manager approval PIN — sab yahan se configure hote hain."
        action={
          <div className="flex flex-wrap gap-2">
            <Link href="/owner/store" className="os-btn os-btn-secondary os-btn-sm">Dashboard</Link>
            <Link href="/owner/store/reports" className="os-btn os-btn-secondary os-btn-sm">Reports</Link>
          </div>
        }
      />
      <SettingsForm
        settings={settings}
        isOwner={user.role === "owner"}
        staffRows={staffRows}
        myStaffId={mine?.staffId ?? null}
        hasMyPin={Boolean(mine?.approvalPinHash)}
      />
    </div>
  );
}
