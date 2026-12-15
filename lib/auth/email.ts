/**
 * Email OTP sender via Resend (server-only).
 * Configured when RESEND_API_KEY is set. Without it, callers fall back to
 * the dev-code path (same as SMS). Template is fully inline-CSS so it
 * renders consistently in Gmail/Apple Mail/Outlook.
 */

export type EmailSendResult =
  | { sent: true }
  | { sent: false; configured: false }
  | { sent: false; configured: true; error: string };

export function emailConfigured(): boolean {
  return Boolean(process.env.RESEND_API_KEY?.trim());
}

function otpTemplate(code: string): { subject: string; html: string; text: string } {
  const subject = `${code} is your Freak Gym login code`;
  const text = `Your Freak Gym login code is ${code}. It expires in 10 minutes. If you didn't request this, ignore this email.`;
  const html = `<!doctype html>
<html lang="en">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"></head>
<body style="margin:0;padding:0;background:#05070a;font-family:-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#05070a;padding:32px 16px;">
    <tr><td align="center">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:480px;background:#0a0e13;border:1px solid rgba(255,255,255,0.09);border-radius:20px;overflow:hidden;">
        <tr><td style="padding:28px 32px 0 32px;text-align:center;">
          <div style="font-size:15px;font-weight:700;letter-spacing:0.14em;color:#ffffff;">THE <span style="color:#0a8cff;">FREAK</span> GYM</div>
          <div style="font-size:10px;letter-spacing:0.24em;color:rgba(255,255,255,0.45);margin-top:4px;">SADAR · JABALPUR</div>
        </td></tr>
        <tr><td style="padding:22px 32px 0 32px;text-align:center;">
          <div style="font-size:20px;font-weight:700;color:#ffffff;line-height:1.3;">Your login code</div>
          <p style="margin:8px 0 0 0;font-size:13.5px;line-height:1.6;color:rgba(255,255,255,0.6);">
            Enter this code to sign in to your Freak Gym account.
            It expires in <strong style="color:#ffffff;">10 minutes</strong>.
          </p>
        </td></tr>
        <tr><td style="padding:22px 32px 0 32px;text-align:center;">
          <div style="display:inline-block;background:#0a8cff;color:#031018;font-size:34px;font-weight:800;letter-spacing:0.35em;padding:16px 22px 16px 34px;border-radius:14px;">${code}</div>
        </td></tr>
        <tr><td style="padding:22px 32px 0 32px;">
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:rgba(255,255,255,0.04);border:1px solid rgba(255,255,255,0.08);border-radius:12px;">
            <tr><td style="padding:12px 16px;font-size:12px;line-height:1.6;color:rgba(255,255,255,0.55);">
              🔒 <strong style="color:#ffffff;">Stay safe:</strong> never share this code with anyone — our team will never ask for it.
              If you didn't request this login, you can safely ignore this email.
            </td></tr>
          </table>
        </td></tr>
        <tr><td style="padding:24px 32px 28px 32px;text-align:center;">
          <div style="font-size:11.5px;color:rgba(255,255,255,0.4);line-height:1.7;">
            Train harder. Stay consistent.<br>
            <span style="color:rgba(255,255,255,0.3);">THE FREAK GYM · Sadar Main Road, Jabalpur</span>
          </div>
        </td></tr>
      </table>
      <div style="margin-top:14px;font-size:10.5px;color:rgba(255,255,255,0.3);">
        This email was sent because someone signed in with this address.
      </div>
    </td></tr>
  </table>
</body>
</html>`;
  return { subject, html, text };
}

export async function sendOtpEmail(email: string, code: string): Promise<EmailSendResult> {
  const apiKey = process.env.RESEND_API_KEY?.trim();
  if (!apiKey) return { sent: false, configured: false };

  const from = process.env.EMAIL_FROM?.trim() || "THE FREAK GYM <onboarding@resend.dev>";
  const { subject, html, text } = otpTemplate(code);

  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ from, to: [email], subject, html, text }),
      signal: AbortSignal.timeout(15000),
    });
    if (!res.ok) {
      const detail = (await res.text()).slice(0, 200);
      console.error("[email] Resend error", res.status, detail);
      return { sent: false, configured: true, error: "Email provider error" };
    }
    return { sent: true };
  } catch (error) {
    console.error("[email] Resend unreachable", (error as Error)?.message);
    return { sent: false, configured: true, error: "Email provider unreachable" };
  }
}
