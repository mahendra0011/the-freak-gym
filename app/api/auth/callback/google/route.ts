import { timingSafeEqual } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import {
  getGoogleCredentials,
  getGoogleRedirectUri,
  getRequestOrigin,
  GOOGLE_STATE_COOKIE,
} from "@/lib/auth/google";
import { findUserByEmail } from "@/lib/auth/service";
import { createSession } from "@/lib/auth/session";
import { getDb, isDbConfigured } from "@/lib/db/client";
import { users } from "@/lib/db/schema";

interface GoogleTokenResponse {
  access_token?: string;
  error?: string;
}

interface GoogleUserInfo {
  sub?: string;
  email?: string;
  email_verified?: boolean;
  name?: string;
  picture?: string;
}

function redirectWithError(origin: string, code: string) {
  const res = NextResponse.redirect(`${origin}/auth?error=${encodeURIComponent(code)}`);
  res.cookies.delete(GOOGLE_STATE_COOKIE);
  return res;
}

export async function GET(req: NextRequest) {
  const origin = getRequestOrigin(req);
  const creds = getGoogleCredentials();
  if (!creds) {
    return redirectWithError(origin, "google_not_configured");
  }
  if (!isDbConfigured()) {
    return redirectWithError(origin, "db_not_configured");
  }

  const oauthError = req.nextUrl.searchParams.get("error");
  if (oauthError) {
    return redirectWithError(origin, "google_cancelled");
  }

  const code = req.nextUrl.searchParams.get("code");
  const state = req.nextUrl.searchParams.get("state");
  const storedState = req.cookies.get(GOOGLE_STATE_COOKIE)?.value;

  if (!code || !state || !storedState) {
    return redirectWithError(origin, "google_state_mismatch");
  }

  const given = Buffer.from(state);
  const want = Buffer.from(storedState);
  if (given.length !== want.length || !timingSafeEqual(given, want)) {
    return redirectWithError(origin, "google_state_mismatch");
  }

  try {
    const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        code,
        client_id: creds.clientId,
        client_secret: creds.clientSecret,
        redirect_uri: getGoogleRedirectUri(req),
        grant_type: "authorization_code",
      }),
    });

    const tokenData = (await tokenRes.json()) as GoogleTokenResponse;
    if (!tokenRes.ok || !tokenData.access_token) {
      return redirectWithError(origin, "google_token_failed");
    }

    const userRes = await fetch("https://www.googleapis.com/oauth2/v3/userinfo", {
      headers: { Authorization: `Bearer ${tokenData.access_token}` },
    });

    const profile = (await userRes.json()) as GoogleUserInfo;
    if (!userRes.ok || !profile.email || !profile.email_verified) {
      return redirectWithError(origin, "google_email_unverified");
    }

    const email = profile.email.trim().toLowerCase();
    const db = getDb();
    if (!db) {
      return redirectWithError(origin, "db_not_configured");
    }

    let user = await findUserByEmail(email);
    if (!user) {
      const displayName = profile.name?.trim() || email.split("@")[0] || "Member";
      const [created] = await db
        .insert(users)
        .values({
          email,
          name: displayName,
          photoUrl: profile.picture ?? null,
          role: "member",
          emailVerifiedAt: new Date(),
          isActive: true,
        })
        .returning();
      user = created ?? null;
    } else if (!user.emailVerifiedAt || (!user.photoUrl && profile.picture)) {
      const wasUnverified = !user.emailVerifiedAt;
      await db
        .update(users)
        .set({
          emailVerifiedAt: user.emailVerifiedAt ?? new Date(),
          photoUrl: user.photoUrl ?? profile.picture ?? null,
          // Pre-hijack guard: pehle se pada password kisi ne plant kiya ho sakta hai -
          // inbox ownership prove hote hi use hatao.
          ...(wasUnverified && user.passwordHash ? { passwordHash: null } : {}),
          updatedAt: new Date(),
        })
        .where(eq(users.id, user.id));
      if (wasUnverified) {
        const { revokeAllSessions } = await import("@/lib/auth/session");
        await revokeAllSessions(user.id).catch(() => {});
      }
    }

    if (!user) {
      return redirectWithError(origin, "google_user_failed");
    }
    if (!user.isActive) {
      return redirectWithError(origin, "account_disabled");
    }

    await createSession(user.id, {
      ip: req.headers.get("x-forwarded-for")?.split(",")[0]?.trim(),
      userAgent: req.headers.get("user-agent") ?? undefined,
    });

    const dest = user.role === "member" ? "/member/dashboard" : "/owner";
    const res = NextResponse.redirect(`${origin}${dest}`);
    res.cookies.delete(GOOGLE_STATE_COOKIE);
    return res;
  } catch {
    return redirectWithError(origin, "google_failed");
  }
}
