import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth/session";
import { isDbConfigured } from "@/lib/db/client";
import { listMembers } from "@/lib/os/members";
import { listPlanRows } from "@/lib/os/plans";
import { listInvoices, listRecentPayments } from "@/lib/os/billing";
import { listExpenses } from "@/lib/os/expenses";
import { listLeads } from "@/lib/os/leads";
import { getGymSettings } from "@/lib/os/settings";

/** GET — full gym backup as JSON (owner only). */
export async function GET() {
  const user = await getSessionUser();
  if (!user || user.role !== "owner") {
    return NextResponse.json({ code: "FORBIDDEN", message: "Owner only" }, { status: 403 });
  }
  if (!user.gymId || !isDbConfigured()) {
    return NextResponse.json({ code: "DB_NOT_CONFIGURED", message: "Database is not configured yet" }, { status: 503 });
  }

  const gymId = user.gymId;
  const [gym, members, plans, invoices, payments, expenses, leads] = await Promise.all([
    getGymSettings(gymId),
    listMembers(gymId),
    listPlanRows(gymId),
    listInvoices(gymId),
    listRecentPayments(gymId),
    listExpenses(gymId),
    listLeads(gymId),
  ]);

  const body = JSON.stringify(
    { exportedAt: new Date().toISOString(), gym, members, plans, invoices, payments, expenses, leads },
    null,
    2
  );

  return new Response(body, {
    headers: {
      "Content-Type": "application/json",
      "Content-Disposition": `attachment; filename="freak-backup-${new Date().toISOString().slice(0, 10)}.json"`,
    },
  });
}
