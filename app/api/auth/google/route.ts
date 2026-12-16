import { randomBytes } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import {
  getGoogleCredentials,
  getGoogleRedirectUri,
  getRequestOrigin,
  GOOGLE_STATE_COOKIE,
} from "@/lib/auth/google";

export async function GET(req: NextRequest) {
  const origin = getRequestOrigin(req);
  const creds = getGoogleCredentials();
  if (!creds) {
    return NextResponse.redirect(`${origin}/auth?error=google_not_configured`);
  }

  const state = randomBytes(24).toString("hex");
  const redirectUri = getGoogleRedirectUri(req);

  const authUrl = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  authUrl.searchParams.set("client_id", creds.clientId);
  authUrl.searchParams.set("redirect_uri", redirectUri);
  authUrl.searchParams.set("response_type", "code");
  authUrl.searchParams.set("scope", "openid email profile");
  authUrl.searchParams.set("state", state);
  authUrl.searchParams.set("prompt", "select_account");

  const res = NextResponse.redirect(authUrl.toString());
  res.cookies.set(GOOGLE_STATE_COOKIE, state, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 10,
  });
  return res;
}
