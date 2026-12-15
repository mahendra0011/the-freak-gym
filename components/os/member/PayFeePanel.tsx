"use client";

import { useState } from "react";
import { CheckCircle2, CreditCard, Download, IndianRupee, Receipt } from "lucide-react";

export default function PayFeePanel({
  memberName = "Member",
  memberCode = "FRK-0001",
  amount = 3500,
}: {
  memberName?: string;
  memberCode?: string;
  amount?: number;
}) {
  const [mode, setMode] = useState<"UPI" | "Card" | "Netbanking" | "Demo Pay">("Demo Pay");
  const [paid, setPaid] = useState(false);
  const [receiptNo] = useState(() => `FRK-REC-${Math.floor(100000 + Math.random() * 900000)}`);

  const handlePay = () => {
    setPaid(true);
    window.dispatchEvent(
      new CustomEvent("freak-toast", {
        detail: { title: `Payment of ₹${amount.toLocaleString("en-IN")} successful!`, tone: "ok" },
      })
    );
  };

  if (paid) {
    return (
      <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-6">
        <div className="flex items-center gap-3">
          <img src="/images/logo.jpg" alt="The Freak Gym" className="h-9 w-9 shrink-0 rounded-full object-cover ring-1 ring-emerald-500/30" />
          <CheckCircle2 className="h-7 w-7 shrink-0 text-emerald-400" />
          <div>
            <h3 className="text-base font-bold text-os-text">Payment Successful</h3>
            <p className="text-xs text-os-muted">
              Receipt <span className="font-mono text-os-text">{receiptNo}</span> · Paid via {mode}
            </p>
          </div>
        </div>

        <div className="mt-4 space-y-1.5 rounded-xl border border-os-line bg-os-surface p-4 text-xs">
          <div className="flex justify-between">
            <span className="text-os-muted">Member</span>
            <span className="font-semibold text-os-text">{memberName} ({memberCode})</span>
          </div>
          <div className="flex justify-between">
            <span className="text-os-muted">Amount Paid</span>
            <span className="font-bold text-emerald-400">₹{amount.toLocaleString("en-IN")}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-os-muted">Mode</span>
            <span className="font-semibold text-os-text">{mode}</span>
          </div>
        </div>

        <div className="mt-4 flex flex-wrap gap-2.5">
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-os-accent px-4 text-xs font-semibold text-white"
          >
            <Download className="h-3.5 w-3.5" /> Print / Save Receipt
          </button>
          <button
            type="button"
            onClick={() => setPaid(false)}
            className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-os-line px-4 text-xs font-semibold text-os-text"
          >
            Done
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="rounded-2xl border border-os-line bg-os-surface p-6">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Receipt className="h-4 w-4 text-os-accent" />
          <h3 className="text-sm font-bold text-os-text">Pay Membership Fee</h3>
        </div>
        <span className="font-mono text-sm font-bold text-os-text">
          ₹{amount.toLocaleString("en-IN")}
        </span>
      </div>

      <p className="mt-1 text-xs text-os-muted">
        Select a payment method or use Demo Pay to test instant receipt generation.
      </p>

      <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
        {(["Demo Pay", "UPI", "Card", "Netbanking"] as const).map((m) => (
          <button
            key={m}
            type="button"
            onClick={() => setMode(m)}
            className={`h-9 rounded-xl border text-xs font-semibold transition ${
              mode === m
                ? "border-os-accent bg-os-accent-soft text-os-accent"
                : "border-os-line bg-os-inset text-os-muted hover:text-os-text"
            }`}
          >
            {m}
          </button>
        ))}
      </div>

      <button
        type="button"
        onClick={handlePay}
        className="mt-4 inline-flex h-10 w-full items-center justify-center gap-2 rounded-xl bg-os-accent text-xs font-semibold text-white transition hover:bg-os-accent-strong"
      >
        {mode === "Card" ? <CreditCard className="h-4 w-4" /> : <IndianRupee className="h-4 w-4" />}
        Pay ₹{amount.toLocaleString("en-IN")} ({mode})
      </button>
    </div>
  );
}
