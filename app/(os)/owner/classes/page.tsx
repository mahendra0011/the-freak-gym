import type { Metadata } from "next";
import { requirePermission } from "@/lib/auth/session";
import { isDbConfigured } from "@/lib/db/client";
import { listClasses, listPtPacks, type ClassRow, type PtPackRow } from "@/lib/os/classes";
import { listMemberOptions, type MemberOption } from "@/lib/os/attendance";
import { listStaff } from "@/lib/os/staff";
import ClassesBoard from "@/components/os/classes/ClassesBoard";

export const metadata: Metadata = { title: "Classes / PT" };

const DEMO_CLASSES: ClassRow[] = [
  { id: "demo-cl-1", title: "HIIT Blast", trainerName: "Coach Vikram", room: "Studio A", days: "Mon,Wed,Fri", time: "18:00", capacity: 20, level: "all", bookedToday: 14 },
  { id: "demo-cl-2", title: "Morning Yoga", trainerName: "—", room: "Studio B", days: "Tue,Thu,Sat", time: "07:00", capacity: 15, level: "beginner", bookedToday: 6 },
  { id: "demo-cl-3", title: "Zumba Party", trainerName: "—", room: "Studio A", days: "Sat", time: "17:00", capacity: 25, level: "all", bookedToday: 25 },
];

const DEMO_PT: PtPackRow[] = [
  { id: "demo-pt-1", memberName: "Kritika Jain", trainerName: "Coach Vikram", total: 20, used: 18, balance: 2, expiry: "2027-01-05" },
  { id: "demo-pt-2", memberName: "Sagar Tiwari", trainerName: "Anshul Prajapati", total: 12, used: 4, balance: 8, expiry: "2027-02-01" },
];

const DEMO_MEMBERS: MemberOption[] = [
  { id: "demo-m-1", name: "Rahul Verma", phone: "9876543210", memberCode: "FRK-0001" },
  { id: "demo-m-2", name: "Priya Singh", phone: "9123456780", memberCode: "FRK-0002" },
];

export default async function ClassesPage() {
  const user = await requirePermission("training.assign");

  let classes = DEMO_CLASSES;
  let ptPacks = DEMO_PT;
  let memberOptions = DEMO_MEMBERS;
  let trainerOptions: { id: string; name: string }[] = [];
  let demo = true;

  if (user.gymId && isDbConfigured()) {
    demo = false;
    classes = [];
    ptPacks = [];
    memberOptions = [];
    try {
      const [cls, pts, opts, staff] = await Promise.all([
        listClasses(user.gymId),
        listPtPacks(user.gymId),
        listMemberOptions(user.gymId),
        listStaff(user.gymId).catch(() => []),
      ]);
      classes = cls;
      ptPacks = pts;
      memberOptions = opts;
      trainerOptions = staff.map((s) => ({ id: s.id, name: s.name ?? "Trainer" }));
    } catch {
      // keep the live empty state; a DB error must never show demo rows
    }
  }

  return (
    <div className="mx-auto max-w-7xl">
      <ClassesBoard
        classes={classes}
        ptPacks={ptPacks}
        memberOptions={memberOptions}
        demo={demo}
        trainerOptions={trainerOptions}
      />
    </div>
  );
}
