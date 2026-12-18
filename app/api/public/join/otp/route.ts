import { NextResponse } from "next/server";
import { z } from "zod";
import { clientKey, rateLimited } from "@/lib/auth/rate-limit";
import { issueOtp } from "@/lib/auth/otp";
import { sendOtpSms, smsConfigured } from "@/lib/auth/sms";
import { sendOtpEmail, emailConfigured } from "@/lib/auth/email";
import { sendOtpWhatsApp, whatsappConfigured } from "@/lib/auth/whatsapp";
import { isDbConfigured } from "@/lib/db/client";

export const runtime = "nodejs";

const schema = z.object({
  phone: z.string().regex(/^[6-9]\d{9}$/, "Enter a valid 10-digit mobile number"),
  email: z.string().email("Enter a valid email address"),
});

/** Sends a join verification OTP to email, SMS and WhatsApp (whichever are configured). */
export async function POST(req: Request) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ ok: false, error: "Invalid request" }, { status: 400 });
  }
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, error: parsed.error.issues[0]?.message ?? "Check your phone number and email" },
      { status: 400 }
    );
  }
  if (!isDbConfigured()) {
    return NextResponse.json({ ok: false, error: "Service unavailable right now. Please try again later." }, { status: 503 });
  }
  if (rateLimited(`join-otp:${clientKey(req)}`, 10, 10 * 60_000)) {
    return NextResponse.json(
      { ok: false, error: "Too many OTP requests. Please wait a few minutes and try again." },
      { status: 429 }
    );
  }

  const { phone, email } = parsed.data;
  const otp = await issueOtp(phone, "join-verify");
  if (!otp.ok) return NextResponse.json({ ok: false, error: otp.error }, { status: 429 });

  const channels = { email: false, sms: false, whatsapp: false };
  if (emailConfigured()) {
    const r = await sendOtpEmail(email, otp.code).catch(() => ({ sent: false as const }));
    channels.email = Boolean(r.sent);
  }
  if (smsConfigured()) {
    const r = await sendOtpSms(phone, otp.code).catch(() => ({ sent: false as const }));
    channels.sms = Boolean(r.sent);
  }
  if (whatsappConfigured()) {
    const r = await sendOtpWhatsApp(phone, otp.code).catch(() => ({ sent: false as const }));
    channels.whatsapp = Boolean(r.sent);
  }

  const anySent = channels.email || channels.sms || channels.whatsapp;
  if (process.env.NODE_ENV === "production" && !anySent) {
    return NextResponse.json(
      { ok: false, error: "Verification service is not available right now. Please try again later." },
      { status: 503 }
    );
  }
  const devCode = process.env.NODE_ENV === "production" && anySent ? undefined : otp.code;

  return NextResponse.json({ ok: true, channels, devCode });
}
