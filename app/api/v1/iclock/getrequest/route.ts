import { NextResponse } from "next/server";

/**
 * ZKTeco iclock command poll. We never push commands to devices
 * (no remote enroll/delete via protocol), so always answer OK with no
 * command body — the standard "nothing to do" reply.
 */
export const runtime = "nodejs";

export async function GET() {
  return new NextResponse("OK", {
    status: 200,
    headers: { "Content-Type": "text/plain" },
  });
}
