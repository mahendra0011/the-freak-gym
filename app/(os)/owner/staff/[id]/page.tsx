import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { currentPermissions, requireStaff } from "@/lib/auth/session";
import { isDbConfigured } from "@/lib/db/client";
import { getStaffProfileDetail } from "@/lib/os/staff-hr";
import { staffIdForUser } from "@/lib/os/ops";
import StaffProfile from "@/components/os/staff/StaffProfile";

export const metadata: Metadata = { title: "Staff profile" };

export default async function StaffProfilePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const user = await requireStaff();
  if (!user.gymId || !isDbConfigured()) redirect("/owner/staff");

  const perms = await currentPermissions(user);
  const isOwner = user.role === "owner";
  const canManage = isOwner || perms.includes("staff.manage");
  const myStaffId = await staffIdForUser(user.gymId, user.id);

  // Staff may only open their own profile.
  if (!isOwner && myStaffId !== id) redirect("/owner/staff");

  const detail = await getStaffProfileDetail(user.gymId, id).catch(() => null);
  if (!detail) notFound();

  return (
    <StaffProfile
      detail={detail}
      isOwner={isOwner}
      canManage={canManage}
      myStaffId={myStaffId}
    />
  );
}
