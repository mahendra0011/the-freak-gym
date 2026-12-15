import { notFound } from "next/navigation";
import { requireStaff } from "@/lib/auth/session";

/**
 * Catch-all for unknown /owner/<section> slugs.
 * Every real module has its own page.tsx under app/(os)/owner/<section>/,
 * so this route only fires for slugs with no real page — respond 404
 * instead of a placeholder.
 */
export default async function OwnerSectionPage({
  params,
}: {
  params: Promise<{ section: string }>;
}) {
  await requireStaff();
  await params;
  notFound();
}
