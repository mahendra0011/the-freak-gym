import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, MessageCircle } from "lucide-react";
import { requirePermission } from "@/lib/auth/session";
import { isDbConfigured } from "@/lib/db/client";
import { getInvoiceById } from "@/lib/os/billing";
import { getGymSettings } from "@/lib/os/settings";
import { formatDateIST, formatDateTimeIST, formatINR } from "@/lib/os/format";
import PrintButton from "@/components/os/billing/PrintButton";

export const metadata: Metadata = { title: "Invoice" };

export default async function InvoicePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const user = await requirePermission("billing.collect");
  const { id } = await params;

  if (!user.gymId || !isDbConfigured()) notFound();

  const [invoice, gym] = await Promise.all([
    getInvoiceById(user.gymId, id),
    getGymSettings(user.gymId),
  ]);
  if (!invoice) notFound();

  const remaining = Math.max(0, Number(invoice.total) - invoice.paid);
  const waText = encodeURIComponent(
    `Hi ${invoice.memberName}! Your invoice ${invoice.invoiceNo} (${formatINR(Number(invoice.total))}) is ready. Paid: ${formatINR(invoice.paid)}${remaining > 0 ? ` · Balance: ${formatINR(remaining)}` : ""}. — were FREAK GYM`
  );

  return (
    <div className="mx-auto max-w-3xl">
      <style>{`@media print { aside, header, nav { display: none !important; } }`}</style>

      <div className="mb-4 flex flex-wrap items-center justify-between gap-2 print:hidden">
        <Link href="/owner/billing" className="inline-flex items-center gap-1 text-[11px] text-white/40 transition hover:text-white">
          <ArrowLeft className="h-3.5 w-3.5" /> Billing
        </Link>
        <div className="flex gap-2">
          {invoice.phone && (
            <a
              href={`https://wa.me/91${invoice.phone}?text=${waText}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#00e676]/30 bg-[#00e676]/10 px-3.5 py-2 text-[11px] font-semibold text-[#7dffb8] transition hover:bg-[#00e676]/20"
            >
              <MessageCircle className="h-3.5 w-3.5" /> WhatsApp share
            </a>
          )}
          <a
            href={`/api/v1/invoices/${invoice.id}/pdf`}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#0a8cff]/30 bg-[#0a8cff]/10 px-3.5 py-2 text-[11px] font-semibold text-[#7cc4ff] transition hover:bg-[#0a8cff]/20"
          >
            Download PDF
          </a>
          <PrintButton />
        </div>
      </div>

      <div className="rounded-2xl border border-white/10 bg-white p-8 text-zinc-900">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b-2 border-zinc-900 pb-5">
          <div className="flex items-start gap-3">
            <img
              src="/images/logo.jpg"
              alt="were Freak Gym"
              className="h-12 w-12 shrink-0 rounded-full object-cover ring-1 ring-zinc-300"
            />
            <div>
              <p className="font-display text-3xl uppercase">{gym?.name ?? "were FREAK GYM"}</p>
              <p className="mt-1 max-w-sm text-[12px] text-zinc-500">{gym?.address ?? ""}</p>
              {gym?.gstNo && <p className="text-[12px] text-zinc-500">GSTIN: {gym.gstNo}</p>}
            </div>
          </div>
          <div className="text-right">
            <p className="font-display text-2xl uppercase">Tax Invoice</p>
            <p className="mt-1 text-[12px] text-zinc-500 tabular-nums">{invoice.invoiceNo}</p>
            <p className="text-[12px] text-zinc-500">{formatDateIST(invoice.issuedAt.slice(0, 10))}</p>
          </div>
        </div>

        <div className="mt-5 flex justify-between text-[13px]">
          <div>
            <p className="text-[10px] font-bold tracking-wide text-zinc-400 uppercase">Billed to</p>
            <p className="mt-1 font-semibold">{invoice.memberName}</p>
            {invoice.phone && <p className="text-zinc-500 tabular-nums">+91 {invoice.phone}</p>}
          </div>
          <span className="rounded-md border border-zinc-300 px-2.5 py-1 text-[11px] font-bold uppercase">
            {invoice.status.replace("_", " ")}
          </span>
        </div>

        <table className="mt-6 w-full text-left text-[13px]">
          <thead>
            <tr className="border-b border-zinc-300 text-[10px] tracking-wide text-zinc-400 uppercase">
              <th className="py-2 font-medium">Description</th>
              <th className="py-2 text-right font-medium">Amount</th>
            </tr>
          </thead>
          <tbody>
            {invoice.items.map((item, i) => (
              <tr key={i} className="border-b border-zinc-100">
                <td className="py-2.5">{item.desc}</td>
                <td className="py-2.5 text-right tabular-nums">{formatINR(Number(item.amount))}</td>
              </tr>
            ))}
          </tbody>
        </table>

        <div className="ml-auto mt-5 w-64 space-y-1.5 text-[13px]">
          <div className="flex justify-between">
            <span className="text-zinc-500">Subtotal</span>
            <span className="tabular-nums">{formatINR(Number(invoice.subtotal))}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-zinc-500">Discount</span>
            <span className="tabular-nums">−{formatINR(Number(invoice.discount))}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-zinc-500">GST</span>
            <span className="tabular-nums">{formatINR(Number(invoice.gst))}</span>
          </div>
          <div className="flex justify-between border-t border-zinc-900 pt-2 text-base font-bold">
            <span>Total</span>
            <span className="tabular-nums">{formatINR(Number(invoice.total))}</span>
          </div>
          <div className="flex justify-between text-[#059669]">
            <span>Paid</span>
            <span className="tabular-nums">{formatINR(invoice.paid)}</span>
          </div>
          {remaining > 0 && (
            <div className="flex justify-between font-semibold text-red-600">
              <span>Balance due</span>
              <span className="tabular-nums">{formatINR(remaining)}</span>
            </div>
          )}
        </div>

        {invoice.payments.length > 0 && (
          <div className="mt-6">
            <p className="text-[10px] font-bold tracking-wide text-zinc-400 uppercase">Payments</p>
            <ul className="mt-2 space-y-1 text-[12px] text-zinc-600">
              {invoice.payments.map((p, i) => (
                <li key={i} className="flex justify-between border-b border-zinc-100 pb-1">
                  <span className="capitalize">{p.mode}</span>
                  <span className="tabular-nums">{formatDateTimeIST(p.paidAt)} · {formatINR(Number(p.amount))}</span>
                </li>
              ))}
            </ul>
          </div>
        )}

        <p className="mt-8 border-t border-zinc-200 pt-4 text-[10px] leading-relaxed text-zinc-400">
          This is a computer-generated invoice. For payment disputes, contact reception.
          HSN/SAC: 999962 (fitness services). — {gym?.name ?? "were FREAK GYM"}
        </p>
      </div>
    </div>
  );
}
