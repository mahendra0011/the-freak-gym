import { NextResponse } from "next/server";
import { z } from "zod";
import { apiError } from "@/lib/auth/guard";
import { issueOtp } from "@/lib/auth/otp";
import { isValidIndianPhone, normalizePhone } from "@/lib/auth/phone";
import { isDbConfigured } from "@/lib/db/client";

const bodySchema = z.object({
  phone: z.string().min(10, "10 digit mobile number daalo"),
});

export async function POST(req: Request) {
  let json: unknown;
  try {
    json = await req.json();
  } catch {
    return apiError(400, "INVALID_JSON", "JSON body bhejo");
  }

  const parsed = bodySchema.safeParse(json);
  if (!parsed.success) {
    return apiError(400, "INVALID_BODY", "Phone number daalo", parsed.error.flatten());
  }

  const phone = normalizePhone(parsed.data.phone);
  if (!isValidIndianPhone(phone)) {
    return apiError(400, "BAD_PHONE", "Sahi 10 digit mobile number daalo");
  }
  if (!isDbConfigured()) {
    return apiError(503, "DB_NOT_CONFIGURED", "Database configured nahi hai");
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
      return apiError(502, "SMS_FAILED", "OTP SMS bhejne me dikkat hui. Thodi der baad try karo");
    }
  } else if (process.env.NODE_ENV === "production") {
    return apiError(503, "SMS_NOT_CONFIGURED", "SMS service configured nahi hai");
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
