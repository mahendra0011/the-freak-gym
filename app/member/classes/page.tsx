import type { Metadata } from "next";
import { requireUser } from "@/lib/auth/session";
import { isDbConfigured } from "@/lib/db/client";
import { getMemberIdByUserId } from "@/lib/os/members";
import { listClasses, listMemberBookings, type ClassRow, type MemberBookingRow } from "@/lib/os/classes";
import { getMemberHome } from "@/lib/os/memberView";
import MemberClasses from "@/components/os/member/MemberClasses";
import JoinGymCard from "@/components/os/member/JoinGymCard";

export const metadata: Metadata = { title: "Classes & PT" };

export default async function MemberClassesPage() {
  const user = await requireUser();
  if (!user.gymId || !isDbConfigured()) {
    return (
      <div className="space-y-4">
        <h1 className="text-2xl font-semibold text-os-text">Classes & PT</h1>
        <p className="text-[12px] text-os-muted">The class schedule will appear once the database is configured.</p>
        <JoinGymCard />
      </div>
    );
  }

  const memberId = await getMemberIdByUserId(user.gymId, user.id);
  if (!memberId) {
    return (
      <div className="space-y-4">
        <h1 className="text-2xl font-semibold text-os-text">Classes & PT</h1>
        <p className="text-[12px] text-os-muted">Join with your gym code first.</p>
        <JoinGymCard />
      </div>
    );
  }

  let classes: ClassRow[] = [];
  let bookings: MemberBookingRow[] = [];
  let ptBalance = 0;
  try {
    const [cls, bks, home] = await Promise.all([
      listClasses(user.gymId),
      listMemberBookings(user.gymId, memberId),
      getMemberHome(user.id).catch(() => null),
    ]);
    classes = cls;
    bookings = bks;
    ptBalance = home?.ptBalance ?? 0;
  } catch {
    // ignore — empty state below
  }

  return (
    <div className="space-y-4">
      <div>
        <p className="text-[11px] font-bold uppercase tracking-wider text-os-muted">Training</p>
        <h1 className="text-[26px] font-semibold tracking-[-0.03em] text-os-text">Classes & PT</h1>
        <p className="mt-1 text-[12px] text-os-muted">
          Book a slot — waitlist is automatic when full. Chat with your trainer from here too.
        </p>
      </div>
      <MemberClasses classes={classes} bookings={bookings} ptBalance={ptBalance} />
    </div>
  );
}
