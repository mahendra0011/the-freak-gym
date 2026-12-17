import type { Metadata } from "next";
import Link from "next/link";
import { hasPermission } from "@/lib/auth/permissions";
import { currentPermissions, requirePermission } from "@/lib/auth/session";
import { isDbConfigured } from "@/lib/db/client";
import { listCreditNotes } from "@/lib/os/store/pos";
import { formatINR } from "@/lib/os/format";
import { Empty, ModuleHeader, Panel, StatGrid } from "@/components/os/owner/OwnerModule";
import CreditNotesBoard from "@/components/os/store/CreditNotesBoard";

export const metadata: Metadata = { title: "Credit Notes" };

export default async function StoreCreditNotesPage() {
  const user = await requirePermission("store.pos");
  if (!user.gymId || !isDbConfigured()) {
    return (
      <div className="mx-auto max-w-7xl space-y-5">
        <ModuleHeader title="Credit Notes" desc="Store credit, refunds aur goodwill notes." />
        <Panel><Empty title="Credit notes available nahi hain" hint="Gym account + database configuration zaroori hai." /></Panel>
      </div>
    );
  }
  const perms = await currentPermissions(user);
  const canCancel = hasPermission({ role: user.role, perms }, "store.sales.refund");
  const notes = await listCreditNotes(user.gymId, {});
  const active = notes.filter((n) => !n.cancelledAt);
  const balance = active.reduce((s, n) => s + n.balance, 0);
  const used = notes.reduce((s, n) => s + n.usedAmount, 0);
  const cancelled = notes.filter((n) => n.cancelledAt).length;

  return (
    <div className="mx-auto max-w-7xl space-y-5">
      <ModuleHeader
        title="Credit Notes"
        desc="Refund aur goodwill se bane store credit notes. Active balance POS par customer ke bill mein redeem hota hai."
        action={
          <Link href="/owner/store/sales/returns" className="os-btn os-btn-secondary os-btn-sm">
            Returns & refunds
          </Link>
        }
      />
      <StatGrid
        items={[
          { label: "Total notes", value: notes.length, hint: `${cancelled} cancelled` },
          { label: "Active balance", value: formatINR(balance), hint: `${active.filter((n) => n.balance > 0.005).length} usable` },
          { label: "Used amount", value: formatINR(used), hint: "Redeemed in bills" },
          { label: "Issued amount", value: formatINR(notes.reduce((s, n) => s + n.amount, 0)), hint: "All notes" },
        ]}
      />
      <CreditNotesBoard notes={notes} canCancel={canCancel} />
    </div>
  );
}
