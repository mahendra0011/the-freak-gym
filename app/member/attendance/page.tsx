import { CheckCircle2, Activity } from "lucide-react";
import { requireUser } from "@/lib/auth/session";
import { isDbConfigured } from "@/lib/db/client";
import { getMemberIdByUserId } from "@/lib/os/members";
import { getMemberAttendance } from "@/lib/os/members";
import { formatDateIST, formatTimeIST } from "@/lib/os/format";

const CARD =
  "rounded-xl border border-white/[0.07] bg-[#0a0e13] p-5 text-left";

export default async function AttendancePage() {
  const user = await requireUser();

  let memberId: string | null = null;
  let demo = true;
  let rows: { date: string; checkIn: string }[] = [];

  if (user.gymId && isDbConfigured()) {
    // Live gym: demo stays off even if a query fails — show the empty state.
    demo = false;
    try {
      memberId = await getMemberIdByUserId(user.gymId, user.id);
      if (memberId) {
        rows = await getMemberAttendance(user.gymId, memberId, 30);
      }
    } catch {
      rows = [];
    }
  }

  if (!memberId && demo) {
    const now = new Date();
    const yesterday = new Date(now.getTime() - 86400000);
    rows = [
      { date: now.toISOString().slice(0, 10), checkIn: now.toISOString() },
      { date: yesterday.toISOString().slice(0, 10), checkIn: yesterday.toISOString() },
    ];
  }

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <div className="flex items-center justify-between">
        <h2 className="text-[19px] font-semibold tracking-[-0.02em] text-white">
          Attendance History
        </h2>
        <span className="text-[11px] font-bold text-white/40 uppercase tracking-wider">
          Last 30 days
        </span>
      </div>

      <div className={CARD}>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-[13px]">
            <thead className="text-[10px] tracking-wide text-white/35 uppercase">
              <tr className="border-b border-white/[0.05]">
                <th className="px-5 py-3 font-medium">Date</th>
                <th className="px-5 py-3 font-medium">Time</th>
                <th className="px-5 py-3 font-medium">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.05]">
              {rows.length === 0 ? (
                <tr>
                  <td colSpan={3} className="px-5 py-10 text-center text-[12px] text-white/30">
                    No attendance records yet.
                  </td>
                </tr>
              ) : (
                rows.map((row) => (
                  <tr key={`${row.date}-${row.checkIn}`} className="transition-colors hover:bg-white/[0.02]">
                    <td className="px-5 py-3 text-white/70">
                      {formatDateIST(row.date)}
                    </td>
                    <td className="px-5 py-3 text-white/50 tabular-nums">
                      {formatTimeIST(row.checkIn)}
                    </td>
                    <td className="px-5 py-3">
                      <span className="flex h-6 w-6 items-center justify-center rounded-full border border-[#00e676]/30 bg-[#00e676]/10 text-[#00e676] text-[10px] font-bold">
                        <CheckCircle2 className="h-3 w-3" />
                      </span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      <div className={cn(CARD, "border-[#0a8cff]/20")}>
        <div className="flex items-center gap-3 text-[12px]">
          <Activity className="h-4 w-4 text-[#0a8cff]" />
          <div>
            <p className="text-white font-medium">{rows.length} check-ins</p>
            <p className="text-[11px] text-white/40">
              Attendance is automatically recorded every time you check in at the reception gate.
            </p>
          </div>
        </div>
      </div>

      {demo && (
        <div className={CARD}>
          <p className="text-[12px] text-white/40">
            Demo mode — real attendance will appear once DATABASE_URL is configured.
          </p>
        </div>
      )}
    </div>
  );
}

function cn(...inputs: string[]) {
  return inputs.filter(Boolean).join(" ");
}