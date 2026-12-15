import { requireUser } from "@/lib/auth/session";
import { isDbConfigured } from "@/lib/db/client";
import { getMemberAttendance, getMemberIdByUserId } from "@/lib/os/members";
import { listMemberPayments, listMemberPlans } from "@/lib/os/billing";
import { listWorkoutHistory } from "@/lib/os/coaching";
import { formatTimeIST } from "@/lib/os/format";
import { todayIST, addDays } from "@/lib/os/membership";
import MemberHistoryView, {
  type MemberHistoryData,
} from "@/components/os/member/MemberHistoryView";

export default async function MemberHistoryPage() {
  const user = await requireUser();
  const today = todayIST();

  const empty: MemberHistoryData = {
    checkins: [],
    payments: [],
    workouts: [],
    plans: [],
  };

  const demo: MemberHistoryData = {
    checkins: [
      { date: today, time: "6:42 pm" },
      { date: addDays(today, -1), time: "7:05 pm" },
      { date: addDays(today, -3), time: "6:50 pm" },
    ],
    payments: [
      {
        id: "demo-pay-1",
        invoiceId: null,
        receipt: "FRK-REC-482910",
        amount: "3500",
        mode: "upi",
        status: "paid",
        paidAt: new Date().toISOString(),
      },
    ],
    workouts: [
      { date: today, title: "Upper A — Chest + Back", volumeKg: 6420, pr: "Bench Press 80 kg" },
    ],
    plans: [
      {
        id: "demo-plan-1",
        planName: "Quarterly Plan",
        start: addDays(today, -30),
        end: addDays(today, 60),
        status: "active",
      },
    ],
  };

  let data = empty;
  let demoMode = false;

  if (user.gymId && isDbConfigured()) {
    try {
      const memberId = await getMemberIdByUserId(user.gymId, user.id);
      if (memberId) {
        const [attendance, payments, workouts, plans] = await Promise.all([
          getMemberAttendance(user.gymId, memberId, 60),
          listMemberPayments(user.gymId, memberId, 25),
          listWorkoutHistory(user.gymId, memberId, 12),
          listMemberPlans(user.gymId, memberId, 12),
        ]);
        data = {
          checkins: attendance.map((a) => ({
            date: a.date,
            time: formatTimeIST(a.checkIn),
          })),
          payments: payments.map((p) => ({
            id: p.id,
            invoiceId: p.invoiceId,
            receipt: p.invoiceNo ?? p.id.slice(0, 8).toUpperCase(),
            amount: p.amount,
            mode: p.mode,
            status: p.status,
            paidAt: p.paidAt,
          })),
          workouts: workouts.map((w) => {
            const volumeKg = w.sets.reduce(
              (sum, s) => sum + Number(s.weightKg || 0) * s.reps,
              0
            );
            const prSet = w.sets.find((s) => s.isPr);
            return {
              date: w.date,
              title: w.title,
              volumeKg: Math.round(volumeKg),
              pr: prSet ? `${prSet.exerciseName} ${Number(prSet.weightKg)} kg` : null,
            };
          }),
          plans: plans.map((pl) => ({
            id: pl.id,
            planName: pl.planName,
            start: pl.start,
            end: pl.end,
            status: pl.status,
          })),
        };
      }
    } catch {
      data = empty;
    }
  } else {
    data = demo;
    demoMode = true;
  }

  return <MemberHistoryView data={data} demo={demoMode} />;
}
