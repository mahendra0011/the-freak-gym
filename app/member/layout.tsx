import type { Metadata } from "next";
import { requireUser } from "@/lib/auth/session";
import MemberChrome from "./MemberChrome";

export const metadata: Metadata = { title: "Member Dashboard" };

export default async function MemberLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await requireUser();

  return <MemberChrome userName={user.name}>{children}</MemberChrome>;
}
