/**
 * MSG91 SMS sender (server-only).
 * Configured when MSG91_AUTH_KEY + MSG91_FLOW_ID (+ optional MSG91_SENDER) exist.
 * Without config, callers fall back to the dev-code path.
 */

export type SmsSendResult =
  | { sent: true }
  | { sent: false; configured: false }
  | { sent: false; configured: true; error: string };

export function smsConfigured(): boolean {
  return Boolean(process.env.MSG91_AUTH_KEY?.trim() && process.env.MSG91_FLOW_ID?.trim());
}

export async function sendOtpSms(phone: string, code: string): Promise<SmsSendResult> {
  const authKey = process.env.MSG91_AUTH_KEY?.trim();
  const flowId = process.env.MSG91_FLOW_ID?.trim();
  if (!authKey || !flowId) return { sent: false, configured: false };

  const sender = process.env.MSG91_SENDER?.trim() || "FRKGYM";
  const mobiles = `91${phone.replace(/\D/g, "").slice(-10)}`;

  try {
    const res = await fetch("https://api.msg91.com/api/v5/flow/", {
      method: "POST",
      headers: {
        authkey: authKey,
        "Content-Type": "application/json",
        accept: "application/json",
      },
      body: JSON.stringify({
        flow_id: flowId,
        sender,
        mobiles,
        otp: code,
        OTP: code,
      }),
      signal: AbortSignal.timeout(15000),
    });
    if (!res.ok) {
      const detail = (await res.text()).slice(0, 200);
      console.error("[sms] MSG91 error", res.status, detail);
      return { sent: false, configured: true, error: "SMS provider error" };
    }
    return { sent: true };
  } catch (error) {
    console.error("[sms] MSG91 unreachable", (error as Error)?.message);
    return { sent: false, configured: true, error: "SMS provider unreachable" };
  }
}
