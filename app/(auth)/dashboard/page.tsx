import { redirect } from "next/navigation";

/** Legacy member home — consolidated into the MemberChrome app home. */
export default function LegacyDashboardPage() {
  redirect("/member/dashboard");
}
