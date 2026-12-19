import { createHmac, timingSafeEqual } from "node:crypto";
import { renderToBuffer } from "@react-pdf/renderer";
import { sendWhatsAppDocument, whatsappConfigured } from "@/lib/auth/whatsapp";
import { getInvoiceById } from "@/lib/os/billing";
import { getGymSettings } from "@/lib/os/settings";
import { buildInvoicePdf } from "@/lib/os/pdf";
import { tokenSecret } from "@/lib/os/qr";

/** Link lifetime. WhatsApp fetches the file within seconds; members may re-open the chat later. */
const LINK_TTL_SECONDS = 7 * 24 * 60 * 60;

function sign(payload: string): string {
  return createHmac("sha256", tokenSecret()).update(`invoice-share:${payload}`).digest("base64url");
}

/** Signed, expiring token that authorises reading ONE invoice PDF without a session. */
export function createInvoiceShareToken(gymId: string, invoiceId: string): string {
  const exp = Math.floor(Date.now() / 1000) + LINK_TTL_SECONDS;
  const payload = `${gymId}.${invoiceId}.${exp}`;
  return `${exp}.${gymId}.${sign(payload)}`;
}

/** Returns the gymId the token is valid for, or null. */
export function verifyInvoiceShareToken(token: string, invoiceId: string): string | null {
  const [expRaw, gymId, sig] = token.split(".");
  const exp = Number(expRaw);
  if (!gymId || !sig || !Number.isFinite(exp) || exp < Math.floor(Date.now() / 1000)) return null;
  const expected = Buffer.from(sign(`${gymId}.${invoiceId}.${exp}`));
  const given = Buffer.from(sig);
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) return null;
  return gymId;
}

/** Render the GST invoice PDF for an invoice. Caller is responsible for authorisation. */
export async function renderInvoicePdf(
  gymId: string,
  invoiceId: string
): Promise<{ buffer: Uint8Array; filename: string } | null> {
  const [invoice, gym] = await Promise.all([getInvoiceById(gymId, invoiceId), getGymSettings(gymId)]);
  if (!invoice) return null;
  const doc = buildInvoicePdf({
    invoiceNo: invoice.invoiceNo,
    gymName: gym?.name ?? "THE FREAK GYM",
    gymAddress: gym?.address ?? null,
    gymGstNo: gym?.gstNo ?? null,
    memberName: invoice.memberName,
    memberCode: invoice.memberCode,
    memberPhone: invoice.phone,
    items: invoice.items,
    subtotal: Number(invoice.subtotal),
    discount: Number(invoice.discount),
    gst: Number(invoice.gst),
    total: Number(invoice.total),
    paid: invoice.paid,
    status: invoice.status,
    issuedAt: invoice.issuedAt,
    payments: invoice.payments,
    currency: gym?.currency ?? "INR",
  });
  const buffer = new Uint8Array(await renderToBuffer(doc));
  return { buffer, filename: `${invoice.invoiceNo.replace(/\//g, "-")}.pdf` };
}

function siteUrl(): string {
  return (process.env.NEXT_PUBLIC_SITE_URL || "https://the-freak-gym.onrender.com").replace(/\/$/, "");
}

/**
 * Send the member their invoice on WhatsApp after a payment. NEVER throws —
 * a messaging failure must not affect the payment that was just recorded.
 * Call it only after the payment transaction has committed.
 */
export async function sendInvoiceWhatsApp(
  gymId: string,
  invoiceId: string,
  paidAmount?: number
): Promise<void> {
  try {
    if (!whatsappConfigured()) return;
    const [invoice, gym] = await Promise.all([getInvoiceById(gymId, invoiceId), getGymSettings(gymId)]);
    if (!invoice?.phone) return;

    const filename = `${invoice.invoiceNo.replace(/\//g, "-")}.pdf`;
    const link = `${siteUrl()}/api/public/invoice/${invoice.id}?t=${encodeURIComponent(
      createInvoiceShareToken(gymId, invoice.id)
    )}`;
    const gymName = gym?.name ?? "THE FREAK GYM";
    const total = Number(invoice.total);
    const balance = Math.max(0, Math.round((total - invoice.paid) * 100) / 100);
    const amount = paidAmount ?? invoice.paid;
    const status =
      balance <= 0.01 ? "Paid in full" : `Balance due: ₹${balance.toLocaleString("en-IN")}`;
    const caption =
      `Hi ${invoice.memberName}, we received your payment of ₹${amount.toLocaleString("en-IN")} ` +
      `at ${gymName}. Invoice ${invoice.invoiceNo} attached. ${status}. Thank you!`;

    const res = await sendWhatsAppDocument(invoice.phone, {
      link,
      filename,
      caption,
      bodyParams: [invoice.memberName, `₹${amount.toLocaleString("en-IN")}`, invoice.invoiceNo, status],
    });
    if (!res.sent && res.configured) {
      console.error("[invoice-share] WhatsApp send failed:", res.error, { invoiceId });
    }
  } catch (err) {
    console.error("[invoice-share] threw:", (err as Error)?.message, { invoiceId });
  }
}
