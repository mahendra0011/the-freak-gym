import { and, desc, eq, isNull } from "drizzle-orm";
import { withTenant } from "@/lib/db/client";
import { formCheckSubmissions, members, users } from "@/lib/db/schema";

export type FormCheckSubmissionRow = {
  id: string;
  memberId: string;
  memberName: string;
  memberCode: string;
  exercise: string;
  score: number | null;
  good: string[];
  fix: string[];
  safety: string | null;
  reviewed: boolean;
  createdAt: string;
};

function cuesOf(raw: unknown): { good: string[]; fix: string[]; safety: string | null } {
  const o = (raw ?? {}) as Record<string, unknown>;
  const list = (v: unknown) =>
    Array.isArray(v) ? v.filter((x): x is string => typeof x === "string").slice(0, 6) : [];
  return {
    good: list(o.good),
    fix: list(o.fix),
    safety: typeof o.safety === "string" && o.safety.trim() ? o.safety.slice(0, 500) : null,
  };
}

export async function saveFormCheckSubmission(
  gymId: string,
  memberId: string,
  input: { exercise: string; score: number | null; good: string[]; fix: string[]; safety: string | null }
): Promise<void> {
  await withTenant(gymId, async (tx) => {
    await tx.insert(formCheckSubmissions).values({
      gymId,
      memberId,
      exercise: input.exercise.slice(0, 120),
      score: input.score,
      cuesJson: { good: input.good, fix: input.fix, safety: input.safety },
    });
  });
}

export async function listFormCheckSubmissions(
  gymId: string,
  opts: { pendingOnly?: boolean; limit?: number; memberId?: string } = {}
): Promise<FormCheckSubmissionRow[]> {
  return withTenant(gymId, async (tx) => {
    const rows = await tx
      .select({
        id: formCheckSubmissions.id,
        memberId: formCheckSubmissions.memberId,
        memberName: users.name,
        memberCode: members.memberCode,
        exercise: formCheckSubmissions.exercise,
        score: formCheckSubmissions.score,
        cuesJson: formCheckSubmissions.cuesJson,
        reviewedAt: formCheckSubmissions.reviewedAt,
        createdAt: formCheckSubmissions.createdAt,
      })
      .from(formCheckSubmissions)
      .innerJoin(members, eq(members.id, formCheckSubmissions.memberId))
      .innerJoin(users, eq(users.id, members.userId))
      .where(
        and(
          eq(formCheckSubmissions.gymId, gymId),
          ...(opts.memberId
            ? [eq(formCheckSubmissions.memberId, opts.memberId)]
            : opts.pendingOnly
              ? [isNull(formCheckSubmissions.reviewedAt)]
              : [])
        )
      )
      .orderBy(desc(formCheckSubmissions.createdAt))
      .limit(opts.limit ?? 30);
    return rows.map((r) => {
      const cues = cuesOf(r.cuesJson);
      return {
        id: r.id,
        memberId: r.memberId,
        memberName: r.memberName ?? "Member",
        memberCode: r.memberCode,
        exercise: r.exercise,
        score: r.score,
        good: cues.good,
        fix: cues.fix,
        safety: cues.safety,
        reviewed: r.reviewedAt != null,
        createdAt: r.createdAt.toISOString(),
      };
    });
  });
}

export async function markFormCheckReviewed(gymId: string, submissionId: string): Promise<void> {
  await withTenant(gymId, async (tx) => {
    const updated = await tx
      .update(formCheckSubmissions)
      .set({ reviewedAt: new Date() })
      .where(
        and(
          eq(formCheckSubmissions.id, submissionId),
          eq(formCheckSubmissions.gymId, gymId)
        )
      )
      .returning({ id: formCheckSubmissions.id });
    if (!updated.length) throw new Error("Submission not found");
  });
}
