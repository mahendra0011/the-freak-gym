/**
 * Email OTP sender via Brevo (primary when BREVO_API_KEY is set) or Resend
 * (fallback when RESEND_API_KEY is set). Server-only.
 */

export type EmailSendResult =
  | { sent: true; provider?: "brevo" | "resend"; messageId?: string }
  | { sent: false; configured: false }
  | { sent: false; configured: true; error: string };

export function emailConfigured(): boolean {
  return Boolean(
    process.env.BREVO_API_KEY?.trim() || process.env.RESEND_API_KEY?.trim()
  );
}

function parseSender(raw: string | undefined): { name: string; email: string } {
  const fallbackEmail = "thefreakgym634@gmail.com";
  const value = raw?.trim();
  if (!value) return { name: "THE FREAK GYM", email: fallbackEmail };
  const match = value.match(/^(.+?)\s*<([^>]+)>$/);
  if (match) {
    return {
      name: match[1].trim().replace(/^["']|["']$/g, "") || "THE FREAK GYM",
      email: match[2].trim(),
    };
  }
  return { name: "THE FREAK GYM", email: value };
}

export function otpTemplate(code: string): { subject: string; html: string; text: string } {
  const digits = code.trim();
  const subject = `${digits} is your THE FREAK GYM verification code`;
  const text = `Your THE FREAK GYM verification code is ${digits}. It expires in 10 minutes. Never share this code with anyone.`;

  const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>THE FREAK GYM — Verification Code</title>
</head>
<body style="margin:0;padding:0;background-color:#05070a;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#ffffff;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color:#05070a;padding:36px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:500px;background-color:#0b1017;border:1px solid rgba(10,140,255,0.22);border-radius:20px;overflow:hidden;box-shadow:0 24px 60px rgba(0,0,0,0.65);">
          <!-- Top accent bar -->
          <tr>
            <td style="height:4px;background:linear-gradient(90deg,#0a8cff 0%,#38bdf8 50%,#0a8cff 100%);font-size:0;line-height:0;">&nbsp;</td>
          </tr>

          <!-- Brand Header -->
          <tr>
            <td style="padding:30px 32px 0 32px;text-align:center;">
              <div style="display:inline-block;padding:6px 14px;border-radius:999px;background:rgba(10,140,255,0.12);border:1px solid rgba(10,140,255,0.3);font-size:10px;font-weight:700;letter-spacing:0.2em;color:#7cc4ff;text-transform:uppercase;">
                Security Verification
              </div>
              <div style="margin-top:14px;font-size:20px;font-weight:800;letter-spacing:0.12em;color:#ffffff;">
                THE <span style="color:#0a8cff;">FREAK</span> GYM
              </div>
              <div style="margin-top:4px;font-size:10px;font-weight:600;letter-spacing:0.24em;color:rgba(255,255,255,0.45);text-transform:uppercase;">
                Sadar Cantt · Jabalpur
              </div>
            </td>
          </tr>

          <!-- Copy -->
          <tr>
            <td style="padding:24px 32px 0 32px;text-align:center;">
              <h1 style="margin:0;font-size:22px;font-weight:700;color:#ffffff;letter-spacing:-0.01em;">
                Your one-time login code
              </h1>
              <p style="margin:10px 0 0 0;font-size:14px;line-height:1.6;color:rgba(255,255,255,0.68);">
                Use the verification code below to sign in to your Freak Gym account.
                This code stays valid for <strong style="color:#ffffff;">10 minutes</strong>.
              </p>
            </td>
          </tr>

          <!-- OTP Box -->
          <tr>
            <td style="padding:26px 32px 0 32px;text-align:center;">
              <table role="presentation" align="center" cellpadding="0" cellspacing="0" style="margin:0 auto;background:linear-gradient(135deg,#0a8cff 0%,#0266c8 100%);border-radius:16px;box-shadow:0 12px 28px rgba(10,140,255,0.35);">
                <tr>
                  <td style="padding:18px 34px;text-align:center;">
                    <span style="font-family:'SFMono-Regular',Consolas,'Liberation Mono',Menlo,monospace;font-size:34px;font-weight:800;letter-spacing:0.32em;color:#ffffff;padding-left:0.32em;">
                      ${digits}
                    </span>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Security Notice -->
          <tr>
            <td style="padding:26px 32px 0 32px;">
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color:rgba(255,255,255,0.035);border:1px solid rgba(255,255,255,0.08);border-radius:12px;">
                <tr>
                  <td style="padding:14px 16px;font-size:12.5px;line-height:1.6;color:rgba(255,255,255,0.62);">
                    <strong style="color:#ffffff;">Never share this code.</strong>
                    THE FREAK GYM staff will never ask you for your OTP over call or WhatsApp.
                    If you did not request this sign-in, you can safely ignore this email.
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Footer -->
          <tr>
            <td style="padding:26px 32px 28px 32px;text-align:center;border-top:1px solid rgba(255,255,255,0.06);margin-top:24px;">
              <div style="font-size:12px;font-weight:600;color:rgba(255,255,255,0.65);">
                Train Hard · Stay Strong · Stay Freak
              </div>
              <div style="margin-top:6px;font-size:11px;color:rgba(255,255,255,0.38);line-height:1.6;">
                3rd Floor, above Woodland Showroom, Sadar Main Road, Jabalpur
              </div>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
  return { subject, html, text };
}

export async function sendOtpEmail(email: string, code: string): Promise<EmailSendResult> {
  const brevoKey = process.env.BREVO_API_KEY?.trim();
  const resendKey = process.env.RESEND_API_KEY?.trim();
  if (!brevoKey && !resendKey) return { sent: false, configured: false };

  const { subject, html, text } = otpTemplate(code);

  if (brevoKey) {
    const sender = parseSender(process.env.EMAIL_FROM);
    try {
      const res = await fetch("https://api.brevo.com/v3/smtp/email", {
        method: "POST",
        headers: {
          "api-key": brevoKey,
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        body: JSON.stringify({
          sender,
          to: [{ email }],
          subject,
          htmlContent: html,
          textContent: text,
        }),
        signal: AbortSignal.timeout(15000),
      });
      if (!res.ok) {
        const detail = (await res.text()).slice(0, 300);
        console.error("[email] Brevo error", res.status, detail);
        return { sent: false, configured: true, error: `Brevo error (${res.status})` };
      }
      const data = (await res.json().catch(() => ({}))) as { messageId?: string };
      return { sent: true, provider: "brevo", messageId: data.messageId };
    } catch (error) {
      console.error("[email] Brevo unreachable", (error as Error)?.message);
      return { sent: false, configured: true, error: "Brevo provider unreachable" };
    }
  }

  const from = process.env.EMAIL_FROM?.trim() || "THE FREAK GYM <onboarding@resend.dev>";
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${resendKey}`,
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
    return { sent: true, provider: "resend" };
  } catch (error) {
    console.error("[email] Resend unreachable", (error as Error)?.message);
    return { sent: false, configured: true, error: "Email provider unreachable" };
  }
}

export async function sendJoinWelcomeEmail(input: {
  email: string;
  name: string;
  phone: string;
  password: string;
  planName?: string;
  appNo?: string;
}): Promise<EmailSendResult> {
  const brevoKey = process.env.BREVO_API_KEY?.trim();
  const resendKey = process.env.RESEND_API_KEY?.trim();
  if (!brevoKey && !resendKey) return { sent: false, configured: false };

  const loginUrl = `${process.env.NEXT_PUBLIC_APP_URL || "https://thefreakgym.in"}/auth`;
  const subject = `Welcome to THE FREAK GYM — Your Dashboard Login`;
  const text = `Hi ${input.name}, your membership (${input.planName ?? "Gym Plan"}) is approved! Login at ${loginUrl} with Email: ${input.email} or Phone: ${input.phone}, Password: ${input.password}. Please change your password after signing in.`;
  const html = `<!doctype html><html><body style="margin:0;padding:24px;background:#05070a;color:#fff;font-family:Inter,Arial,sans-serif;">
  <div style="max-width:520px;margin:0 auto;border:1px solid rgba(255,255,255,0.12);border-radius:16px;background:#0a0e13;padding:28px;">
    <p style="margin:0;font-size:11px;letter-spacing:0.18em;color:#7cc4ff;text-transform:uppercase;font-weight:700;">THE FREAK GYM · JABALPUR</p>
    <h1 style="margin:10px 0 8px;font-size:22px;color:#fff;">Membership Approved!</h1>
    <p style="margin:0 0 18px;font-size:14px;color:rgba(255,255,255,0.7);line-height:1.6;">
      Hi ${input.name}, your ${input.planName ?? "membership"} application${input.appNo ? ` (${input.appNo})` : ""} has been approved. Sign in to view your dashboard, attendance &amp; receipts.
    </p>
    <div style="border:1px solid rgba(10,140,255,0.35);background:rgba(10,140,255,0.08);border-radius:12px;padding:16px;margin-bottom:20px;">
      <p style="margin:0 0 6px;font-size:12px;color:#7cc4ff;">Login credentials</p>
      <p style="margin:4px 0;font-size:13px;color:#fff;"><strong>Email / Phone:</strong> ${input.email} / ${input.phone}</p>
      <p style="margin:4px 0;font-size:18px;color:#00e676;letter-spacing:0.14em;font-family:monospace;"><strong>Password: ${input.password}</strong></p>
    </div>
    <a href="${loginUrl}" style="display:inline-block;background:#0a8cff;color:#fff;text-decoration:none;padding:11px 20px;border-radius:10px;font-weight:700;font-size:13px;">Login to Dashboard</a>
    <p style="margin:16px 0 0;font-size:11px;color:rgba(255,255,255,0.45);">For security, please change your password after your first login.</p>
  </div></body></html>`;

  if (brevoKey) {
    const sender = parseSender(process.env.EMAIL_FROM);
    try {
      const res = await fetch("https://api.brevo.com/v3/smtp/email", {
        method: "POST",
        headers: {
          "api-key": brevoKey,
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        body: JSON.stringify({ sender, to: [{ email: input.email }], subject, htmlContent: html, textContent: text }),
        signal: AbortSignal.timeout(15000),
      });
      if (!res.ok) return { sent: false, configured: true, error: `Brevo error (${res.status})` };
      return { sent: true, provider: "brevo" };
    } catch {
      return { sent: false, configured: true, error: "Brevo provider unreachable" };
    }
  }

  const from = process.env.EMAIL_FROM?.trim() || "THE FREAK GYM <onboarding@resend.dev>";
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${resendKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from, to: [input.email], subject, html, text }),
      signal: AbortSignal.timeout(15000),
    });
    if (!res.ok) return { sent: false, configured: true, error: "Email provider error" };
    return { sent: true, provider: "resend" };
  } catch {
    return { sent: false, configured: true, error: "Email provider unreachable" };
  }
}

/** Generic transactional email (in-app notification mirror). Same providers as OTP mail. */
export async function sendEmail(input: {
  to: string;
  subject: string;
  html: string;
  text?: string;
}): Promise<EmailSendResult> {
  const brevoKey = process.env.BREVO_API_KEY?.trim();
  const resendKey = process.env.RESEND_API_KEY?.trim();
  if (!brevoKey && !resendKey) return { sent: false, configured: false };

  if (brevoKey) {
    const sender = parseSender(process.env.EMAIL_FROM);
    try {
      const res = await fetch("https://api.brevo.com/v3/smtp/email", {
        method: "POST",
        headers: { "api-key": brevoKey, "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({
          sender,
          to: [{ email: input.to }],
          subject: input.subject,
          htmlContent: input.html,
          textContent: input.text ?? input.subject,
        }),
        signal: AbortSignal.timeout(15000),
      });
      if (!res.ok) return { sent: false, configured: true, error: `Brevo error (${res.status})` };
      return { sent: true, provider: "brevo" };
    } catch (error) {
      console.error("[email] Brevo unreachable", (error as Error)?.message);
      return { sent: false, configured: true, error: "Brevo provider unreachable" };
    }
  }

  const from = process.env.EMAIL_FROM?.trim() || "THE FREAK GYM <onboarding@resend.dev>";
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${resendKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from, to: [input.to], subject: input.subject, html: input.html, text: input.text }),
      signal: AbortSignal.timeout(15000),
    });
    if (!res.ok) return { sent: false, configured: true, error: "Email provider error" };
    return { sent: true, provider: "resend" };
  } catch (error) {
    console.error("[email] Resend unreachable", (error as Error)?.message);
    return { sent: false, configured: true, error: "Email provider unreachable" };
  }
}
