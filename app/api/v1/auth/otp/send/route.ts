import { NextResponse } from "next/server";
import { z } from "zod";
import { apiError, checkJsonPost } from "@/lib/auth/guard";
import { issueOtp } from "@/lib/auth/otp";
import { isValidIndianPhone, normalizePhone } from "@/lib/auth/phone";
import { clientKey, rateLimited } from "@/lib/auth/rate-limit";
import { isDbConfigured } from "@/lib/db/client";

const bodySchema = z.object({
  phone: z.string().min(10, "Enter a 10-digit mobile number"),
});

export async function POST(req: Request) {
  const csrfGuard = checkJsonPost(req);
  if (csrfGuard) return csrfGuard;

  let json: unknown;
  try {
    json = await req.json();
  } catch {
    return apiError(400, "INVALID_JSON", "Send a JSON body");
  }

  const parsed = bodySchema.safeParse(json);
  if (!parsed.success) {
    return apiError(400, "INVALID_BODY", "Enter a phone number", parsed.error.flatten());
  }

  const phone = normalizePhone(parsed.data.phone);
  if (!isValidIndianPhone(phone)) {
    return apiError(400, "BAD_PHONE", "Enter a valid 10-digit mobile number");
  }
  if (!isDbConfigured()) {
    return apiError(503, "DB_NOT_CONFIGURED", "Database is not configured");
  }
  // SMS cost abuse se bachao: per-IP limit (per-phone 60s cooldown issueOtp me hai).
  if (rateLimited(`otp-send:${clientKey(req)}`, 8, 15 * 60 * 1000)) {
    return apiError(429, "RATE_LIMITED", "Too many OTP requests. Please wait a few minutes and try again.");
  }

  const otp = await issueOtp(phone);
  if (!otp.ok) {
    return apiError(429, "OTP_COOLDOWN", otp.error);
  }

  const { sendOtpSms, smsConfigured } = await import("@/lib/auth/sms");
  let devCode: string | undefined;
  if (smsConfigured()) {
    const sent = await sendOtpSms(phone, otp.code);
    if (!sent.sent) {
      return apiError(502, "SMS_FAILED", "Could not send the OTP SMS. Please try again in a moment");
    }
  } else if (process.env.NODE_ENV === "production") {
    return apiError(503, "SMS_NOT_CONFIGURED", "SMS service is not configured");
  } else {
    console.log(`[FREAK OS OTP] +91 ${phone} → ${otp.code} (dev only)`);
    devCode = otp.code;
  }

  return NextResponse.json({
    data: {
      sent: true,
      expiresIn: 600,
      devCode,
    },
  });
}
