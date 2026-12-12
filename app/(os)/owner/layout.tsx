import type { Metadata } from "next";
import { requireStaff } from "@/lib/auth/session";
import OwnerShell from "@/components/os/owner/OwnerShell";

export const metadata: Metadata = {
  title: { default: "Owner Panel", template: "%s · FREAK OS" },
  robots: { index: false, follow: false },
};

export default async function OwnerLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await requireStaff();

  return (
    <OwnerShell user={{ name: user.name, role: user.role }}>{children}</OwnerShell>
  );
}
