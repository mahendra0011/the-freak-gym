import type { Metadata } from "next";
import { redirect } from "next/navigation";
import AuthShell from "@/components/auth/AuthShell";
import { getGoogleCredentials } from "@/lib/auth/google";
import { getSessionUser } from "@/lib/auth/session";

export const metadata: Metadata = {
  title: "Login / Join",
  description:
    "THE FREAK GYM member login — sign in with email or phone OTP to view your plan, progress and schedule.",
  robots: { index: false, follow: false },
};

export default async function AuthPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const user = await getSessionUser();
  if (user) redirect(user.role === "member" ? "/member/dashboard" : "/owner");
  const params = await searchParams;
  return (
    <AuthShell
      googleEnabled={Boolean(getGoogleCredentials())}
      oauthError={params.error ?? null}
    />
  );
}
