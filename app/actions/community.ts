"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireUser } from "@/lib/auth/session";
import { isDbConfigured } from "@/lib/db/client";
import { getMemberIdByUserId } from "@/lib/os/members";
import {
  CommunityError,
  createCommunityPost,
  deleteCommunityPost,
  removeFriend,
  respondFriendRequest,
  searchMembersForFriends,
  sendFriendRequest,
  setCommunityOptIn,
  type FriendCandidate,
} from "@/lib/os/community";
import { ChallengeError, joinChallenge, leaveChallenge } from "@/lib/os/challenges";

export type CommunityResult = {
  ok: boolean;
  error?: string;
  message?: string;
  candidates?: FriendCandidate[];
};

async function memberContext() {
  const user = await requireUser();
  if (!user.gymId) return { error: "No gym is assigned to this account" } as const;
  if (!isDbConfigured()) return { error: "Database is not configured yet" } as const;
  const memberId = await getMemberIdByUserId(user.gymId, user.id);
  if (!memberId) return { error: "Member record not found. Please complete onboarding" } as const;
  return { user, gymId: user.gymId, memberId } as const;
}

function fail(error: unknown, fallback: string): CommunityResult {
  return { ok: false, error: error instanceof CommunityError || error instanceof ChallengeError ? error.message : fallback };
}

function refreshCommunityViews() {
  for (const p of ["/member/community", "/member/challenges", "/member/dashboard"]) {
    revalidatePath(p);
  }
  revalidatePath("/owner/challenges");
}

/** Toggle leaderboard / community visibility. */
export async function setCommunityOptInAction(optIn: boolean): Promise<CommunityResult> {
  const ctx = await memberContext();
  if ("error" in ctx) return { ok: false, error: ctx.error };
  const parsed = z.boolean().safeParse(optIn);
  if (!parsed.success) return { ok: false, error: "Invalid setting" };
  try {
    await setCommunityOptIn(ctx.gymId, ctx.memberId, parsed.data);
    refreshCommunityViews();
    return {
      ok: true,
      message: parsed.data
        ? "You are now visible on the gym leaderboard."
        : "You are hidden from the gym leaderboard.",
    };
  } catch (error) {
    return fail(error, "Community setting could not be saved. Please try again");
  }
}

/** Search members of the same gym by name or member code. */
export async function searchMembersAction(query: string): Promise<FriendCandidate[]> {
  const ctx = await memberContext();
  if ("error" in ctx) return [];
  try {
    const parsed = z.string().max(60).safeParse(query);
    if (!parsed.success) return [];
    return await searchMembersForFriends(ctx.gymId, ctx.memberId, parsed.data);
  } catch {
    return [];
  }
}

export async function sendFriendRequestAction(targetMemberId: string): Promise<CommunityResult> {
  const ctx = await memberContext();
  if ("error" in ctx) return { ok: false, error: ctx.error };
  const parsed = z.string().uuid("Invalid member").safeParse(targetMemberId);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid member" };
  try {
    const res = await sendFriendRequest(ctx.gymId, ctx.memberId, parsed.data);
    refreshCommunityViews();
    return {
      ok: true,
      message: res.status === "accepted" ? "You are now friends." : "Friend request sent.",
    };
  } catch (error) {
    return fail(error, "Friend request could not be sent. Please try again");
  }
}

export async function respondFriendRequestAction(requestId: string, accept: boolean): Promise<CommunityResult> {
  const ctx = await memberContext();
  if ("error" in ctx) return { ok: false, error: ctx.error };
  const parsed = z.object({ requestId: z.string().uuid("Invalid request"), accept: z.boolean() }).safeParse({
    requestId,
    accept,
  });
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid request" };
  try {
    await respondFriendRequest(ctx.gymId, ctx.memberId, parsed.data.requestId, parsed.data.accept);
    refreshCommunityViews();
    return { ok: true, message: parsed.data.accept ? "Friend request accepted." : "Friend request declined." };
  } catch (error) {
    return fail(error, "Request could not be updated. Please try again");
  }
}

/** Remove a friend, cancel an outgoing request or decline an incoming request. */
export async function removeFriendAction(friendMemberId: string): Promise<CommunityResult> {
  const ctx = await memberContext();
  if ("error" in ctx) return { ok: false, error: ctx.error };
  const parsed = z.string().uuid("Invalid member").safeParse(friendMemberId);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid member" };
  try {
    await removeFriend(ctx.gymId, ctx.memberId, parsed.data);
    refreshCommunityViews();
    return { ok: true, message: "Removed." };
  } catch (error) {
    return fail(error, "Could not remove. Please try again");
  }
}

export async function createPostAction(content: string): Promise<CommunityResult> {
  const ctx = await memberContext();
  if ("error" in ctx) return { ok: false, error: ctx.error };
  const parsed = z.string().min(2, "Write a short update first").max(500, "Keep your update under 500 characters").safeParse(content);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid post" };
  try {
    await createCommunityPost(ctx.gymId, ctx.memberId, parsed.data);
    refreshCommunityViews();
    return { ok: true, message: "Update shared with your friends." };
  } catch (error) {
    return fail(error, "Update could not be posted. Please try again");
  }
}

export async function deletePostAction(postId: string): Promise<CommunityResult> {
  const ctx = await memberContext();
  if ("error" in ctx) return { ok: false, error: ctx.error };
  const parsed = z.string().uuid("Invalid post").safeParse(postId);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid post" };
  try {
    await deleteCommunityPost(ctx.gymId, ctx.memberId, parsed.data);
    refreshCommunityViews();
    return { ok: true, message: "Post deleted." };
  } catch (error) {
    return fail(error, "Post could not be deleted. Please try again");
  }
}

export async function joinChallengeAction(challengeId: string): Promise<CommunityResult> {
  const ctx = await memberContext();
  if ("error" in ctx) return { ok: false, error: ctx.error };
  const parsed = z.string().uuid("Invalid challenge").safeParse(challengeId);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid challenge" };
  try {
    await joinChallenge(ctx.gymId, ctx.memberId, parsed.data);
    refreshCommunityViews();
    return { ok: true, message: "You joined the challenge." };
  } catch (error) {
    return fail(error, "Could not join the challenge. Please try again");
  }
}

export async function leaveChallengeAction(challengeId: string): Promise<CommunityResult> {
  const ctx = await memberContext();
  if ("error" in ctx) return { ok: false, error: ctx.error };
  const parsed = z.string().uuid("Invalid challenge").safeParse(challengeId);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid challenge" };
  try {
    await leaveChallenge(ctx.gymId, ctx.memberId, parsed.data);
    refreshCommunityViews();
    return { ok: true, message: "You left the challenge." };
  } catch (error) {
    return fail(error, "Could not leave the challenge. Please try again");
  }
}
