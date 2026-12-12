import type { Metadata } from "next";
import { redirect } from "next/navigation";
import AuthShell from "@/components/auth/AuthShell";
import { getSessionUser } from "@/lib/auth/session";

export const metadata: Metadata = {
  title: "Login / Join",
  description:
    "THE FREAK GYM member login — email ya phone OTP se login karo aur apna plan, progress aur schedule dekho.",
  robots: { index: false, follow: false },
};

export default async function AuthPage() {
  const user = await getSessionUser();
  if (user) redirect("/dashboard");
  return <AuthShell />;
}
