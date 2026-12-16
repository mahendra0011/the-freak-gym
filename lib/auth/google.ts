import { NextRequest } from "next/server";

export const GOOGLE_STATE_COOKIE = "freak_oauth_state";

/**
 * Resolve the public origin for OAuth redirect_uri so both localhost:3000
 * and reverse-proxied production hosts (Render) match Google Console exactly.
 */
export function getRequestOrigin(req: NextRequest): string {
  const fwdHost = req.headers.get("x-forwarded-host")?.split(",")[0]?.trim();
  const fwdProto = req.headers.get("x-forwarded-proto")?.split(",")[0]?.trim();
  if (fwdHost) {
    const proto = fwdProto || (fwdHost.startsWith("localhost") ? "http" : "https");
    return `${proto}://${fwdHost}`;
  }
  return req.nextUrl.origin;
}

export function getGoogleRedirectUri(req: NextRequest): string {
  return `${getRequestOrigin(req)}/api/auth/callback/google`;
}

export function getGoogleCredentials(): {
  clientId: string;
  clientSecret: string;
} | null {
  const clientId = process.env.GOOGLE_CLIENT_ID?.trim();
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET?.trim();
  if (!clientId || !clientSecret) return null;
  return { clientId, clientSecret };
}
