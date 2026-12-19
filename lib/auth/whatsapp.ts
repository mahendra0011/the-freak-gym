/**
 * WhatsApp Cloud API sender (server-only).
 * Configured when WHATSAPP_TOKEN + WHATSAPP_PHONE_ID exist.
 *
 * Templates (recommended in production):
 * - WHATSAPP_OTP_TEMPLATE: authentication/utility template with one body
 *   variable {{1}} = OTP code.
 * - WHATSAPP_APPROVAL_TEMPLATE: utility template with body variables
 *   {{1}} = member name, {{2}} = password, {{3}} = plan name.
 * - WHATSAPP_INVOICE_TEMPLATE: utility template with a DOCUMENT header and 4 body
 *   variables {{1}} = member name, {{2}} = amount paid, {{3}} = invoice no,
 *   {{4}} = status line. Needed to send invoices outside the 24-hour window.
 * When a template is not configured, a plain text message is attempted
 * (delivered only if the recipient has an open 24-hour service window).
 */
export type WhatsAppSendResult =
  | { sent: true }
  | { sent: false; configured: false }
  | { sent: false; configured: true; error: string };

function getConfig(): { token: string; phoneId: string; version: string } | null {
  const token = process.env.WHATSAPP_TOKEN?.trim();
  const phoneId = process.env.WHATSAPP_PHONE_ID?.trim();
  if (!token || !phoneId) return null;
  const version = process.env.WHATSAPP_API_VERSION?.trim() || "v20.0";
  return { token, phoneId, version };
}

export function whatsappConfigured(): boolean {
  return getConfig() !== null;
}

function toWaNumber(phone: string): string {
  const digits = phone.replace(/\D/g, "");
  const last10 = digits.slice(-10);
  return /^[6-9]\d{9}$/.test(last10) ? `91${last10}` : digits;
}

async function postMessage(payload: Record<string, unknown>): Promise<WhatsAppSendResult> {
  const cfg = getConfig();
  if (!cfg) return { sent: false, configured: false };
  try {
    const res = await fetch(`https://graph.facebook.com/${cfg.version}/${cfg.phoneId}/messages`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${cfg.token}`,
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify({ messaging_product: "whatsapp", ...payload }),
      signal: AbortSignal.timeout(15000),
    });
    if (!res.ok) {
      const detail = (await res.text()).slice(0, 300);
      console.error("[whatsapp] Meta error", res.status, detail);
      return { sent: false, configured: true, error: `WhatsApp error (${res.status})` };
    }
    return { sent: true };
  } catch (error) {
    console.error("[whatsapp] unreachable", (error as Error)?.message);
    return { sent: false, configured: true, error: "WhatsApp provider unreachable" };
  }
}

function templatePayload(
  to: string,
  name: string,
  language: string,
  bodyParams: string[],
  urlButtonParam?: string
): Record<string, unknown> {
  const components: Record<string, unknown>[] = [
    {
      type: "body",
      parameters: bodyParams.map((text) => ({ type: "text", text })),
    },
  ];
  if (urlButtonParam) {
    components.push({
      type: "button",
      sub_type: "url",
      index: "0",
      parameters: [{ type: "text", text: urlButtonParam }],
    });
  }
  return {
    to,
    type: "template",
    template: {
      name,
      language: { code: language },
      components,
    },
  };
}

function templateLanguage(): string {
  return process.env.WHATSAPP_TEMPLATE_LANG?.trim() || "en";
}

/** OTP code over WhatsApp (template preferred, plain text fallback). */
export async function sendOtpWhatsApp(phone: string, code: string): Promise<WhatsAppSendResult> {
  const cfg = getConfig();
  if (!cfg) return { sent: false, configured: false };
  const to = toWaNumber(phone);
  const template = process.env.WHATSAPP_OTP_TEMPLATE?.trim();
  if (template) {
    return postMessage(templatePayload(to, template, templateLanguage(), [code]));
  }
  return postMessage({
    to,
    type: "text",
    text: {
      preview_url: false,
      body: `Your THE FREAK GYM verification code is ${code}. It expires in 10 minutes. Never share this code with anyone.`,
    },
  });
}

/** Membership approved message with login password. */
export async function sendApprovalWhatsApp(
  phone: string,
  input: { name: string; password: string; planName?: string; loginUrl?: string }
): Promise<WhatsAppSendResult> {
  const cfg = getConfig();
  if (!cfg) return { sent: false, configured: false };
  const to = toWaNumber(phone);
  const plan = input.planName || "Gym Membership";
  const loginUrl = input.loginUrl || `${process.env.NEXT_PUBLIC_SITE_URL || "https://thefreakgym.in"}/auth`;
  const template = process.env.WHATSAPP_APPROVAL_TEMPLATE?.trim();
  if (template) {
    return postMessage(templatePayload(to, template, templateLanguage(), [input.name, input.password, plan]));
  }
  return postMessage({
    to,
    type: "text",
    text: {
      preview_url: false,
      body:
        `Hi ${input.name}, your THE FREAK GYM membership (${plan}) is approved! ` +
        `Login at ${loginUrl} with your phone/email and password: ${input.password}. ` +
        `Please change your password after signing in.`,
    },
  });
}

/** Generic WhatsApp text (e.g. approval SMS fallback). */
export async function sendWhatsAppText(phone: string, body: string): Promise<WhatsAppSendResult> {
  const cfg = getConfig();
  if (!cfg) return { sent: false, configured: false };
  return postMessage({
    to: toWaNumber(phone),
    type: "text",
    text: { preview_url: false, body },
  });
}

/**
 * Send a PDF (or other file) by public link.
 *
 * If WHATSAPP_INVOICE_TEMPLATE is set it is sent as a template whose HEADER is
 * a document and whose body variables are `bodyParams` (required to reach a
 * member outside the 24-hour service window, which is the normal case after a
 * payment). Without a template a plain document message is attempted, which
 * Meta only delivers inside an open 24-hour window.
 */
export async function sendWhatsAppDocument(
  phone: string,
  input: { link: string; filename: string; caption: string; bodyParams?: string[] }
): Promise<WhatsAppSendResult> {
  const cfg = getConfig();
  if (!cfg) return { sent: false, configured: false };
  const to = toWaNumber(phone);
  const template = process.env.WHATSAPP_INVOICE_TEMPLATE?.trim();
  if (template) {
    return postMessage({
      to,
      type: "template",
      template: {
        name: template,
        language: { code: templateLanguage() },
        components: [
          {
            type: "header",
            parameters: [
              { type: "document", document: { link: input.link, filename: input.filename } },
            ],
          },
          {
            type: "body",
            parameters: (input.bodyParams ?? []).map((text) => ({ type: "text", text })),
          },
        ],
      },
    });
  }
  return postMessage({
    to,
    type: "document",
    document: { link: input.link, filename: input.filename, caption: input.caption },
  });
}
