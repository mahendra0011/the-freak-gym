import type { Metadata } from "next";
import { requirePermission } from "@/lib/auth/session";
import { isDbConfigured } from "@/lib/db/client";
import { getTodayCashBook } from "@/lib/os/ops";
import { listRecentPayments } from "@/lib/os/billing";
import { formatDateTimeIST, formatINR } from "@/lib/os/format";
import CashBookPanel from "@/components/os/owner/CashBookPanel";
import { Empty, ModuleHeader, Panel, Table } from "@/components/os/owner/OwnerModule";

export const metadata: Metadata = { title: "Cash Book" };

export default async function CashBookPage() {
  const user = await requirePermission("reports.revenue");
  const [book, payments] =
    user.gymId && isDbConfigured()
      ? await Promise.all([getTodayCashBook(user.gymId), listRecentPayments(user.gymId)])
      : [{ date: "", opening: 0, closing: 0, difference: 0, closed: false }, [] as Awaited<ReturnType<typeof listRecentPayments>>];
  const cashToday = payments
    .filter((p) => p.mode === "cash")
    .reduce((a, p) => a + Number(p.amount), 0);

  return (
    <div className="mx-auto max-w-5xl space-y-4">
      <ModuleHeader
        title="Cash Book"
        desc="Daily cash in/out, counter closing and shortfall notes. Count the cash and close the day."
      />
      <CashBookPanel book={book} />
      <Panel title="Today's payments">
        {payments.length === 0 ? (
          <Empty title="No payments today" hint="Collect payments from the Billing page — they will show up here automatically." />
        ) : (
          <Table head={["Time", "Member", "Mode", "Amount"]}>
            {payments.map((p) => (
              <tr key={p.id}>
                <td className="px-4 py-2.5 text-os-secondary">{formatDateTimeIST(p.paidAt)}</td>
                <td className="px-4 py-2.5 text-os-text">{p.memberName}</td>
                <td className="px-4 py-2.5 uppercase text-os-secondary">{p.mode}</td>
                <td className="px-4 py-2.5 font-semibold text-os-text tabular-nums">{formatINR(Number(p.amount))}</td>
              </tr>
            ))}
          </Table>
        )}
      </Panel>
      <p className="text-[11px] text-os-muted">
        Cash collected today: <span className="font-semibold text-os-text">{formatINR(cashToday)}</span>
      </p>
    </div>
  );
}
