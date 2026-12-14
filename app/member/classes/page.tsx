import type { Metadata } from "next";
import { requireUser } from "@/lib/auth/session";
import { isDbConfigured } from "@/lib/db/client";
import { getMemberIdByUserId } from "@/lib/os/members";
import { listClasses, listMemberBookings, type ClassRow, type MemberBookingRow } from "@/lib/os/classes";
import MemberClasses from "@/components/os/member/MemberClasses";
import JoinGymCard from "@/components/os/member/JoinGymCard";

export const metadata: Metadata = { title: "Classes & PT" };

export default async function MemberClassesPage() {
  const user = await requireUser();
  if (!user.gymId || !isDbConfigured()) {
    return (
      <div className="space-y-4">
        <h1 className="text-2xl font-semibold text-os-text">Classes & PT</h1>
        <p className="text-[12px] text-os-muted">Database configure hone par class schedule dikhega.</p>
        <JoinGymCard />
      </div>
    );
  }

  const memberId = await getMemberIdByUserId(user.gymId, user.id);
  if (!memberId) {
    return (
      <div className="space-y-4">
        <h1 className="text-2xl font-semibold text-os-text">Classes & PT</h1>
        <p className="text-[12px] text-os-muted">Pehle gym code se join karo.</p>
        <JoinGymCard />
      </div>
    );
  }

  let classes: ClassRow[] = [];
  let bookings: MemberBookingRow[] = [];
  try {
    [classes, bookings] = await Promise.all([
      listClasses(user.gymId),
      listMemberBookings(user.gymId, memberId),
    ]);
  } catch {
    // ignore — empty state below
  }

  return (
    <div className="space-y-4">
      <div>
        <p className="text-[11px] font-bold uppercase tracking-wider text-os-muted">Training</p>
        <h1 className="text-[26px] font-semibold tracking-[-0.03em] text-os-text">Classes & PT</h1>
        <p className="mt-1 text-[12px] text-os-muted">
          Slot book karo, waitlist auto lag jayegi. Trainer se chat bhi yahin se karo.
        </p>
      </div>
      <MemberClasses classes={classes} bookings={bookings} />
    </div>
  );
}
