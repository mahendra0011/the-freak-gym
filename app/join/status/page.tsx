"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { AlertCircle, ArrowLeft, CheckCircle2, Clock, Loader2, Search, XCircle } from "lucide-react";

type StatusData = {
  appNo: string;
  name: string;
  planName: string;
  totalAmount: string | null;
  paidAmount: string | null;
  utr: string | null;
  status: string;
  reason: string | null;
};

export default function JoinStatusPage() {
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [app, setApp] = useState<StatusData | null>(null);

  const lookup = async (q: string) => {
    const trimmed = q.trim();
    if (!trimmed) return;
    setLoading(true);
    setError(null);
    setApp(null);
    try {
      const res = await fetch(`/api/public/join/status?q=${encodeURIComponent(trimmed)}`);
      const json = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
        application?: StatusData;
      };
      if (!res.ok || !json.ok || !json.application) {
        setError(json.error ?? "Application not found");
      } else {
        setApp(json.application);
      }
    } catch {
      setError("Network error. Try again.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const sp = new URLSearchParams(window.location.search);
    const q = sp.get("q");
    if (q) {
      setQuery(q);
      void lookup(q);
    }
  }, []);

  return (
    <main className="min-h-dvh bg-[#05070a] px-4 py-10 text-white">
      <div className="mx-auto max-w-lg space-y-5 rounded-2xl border border-white/10 bg-[#0a0e13] p-6">
        <div className="flex items-center justify-between">
          <Link href="/join" className="inline-flex items-center gap-1.5 text-xs text-white/60 hover:text-white">
            <ArrowLeft className="h-3.5 w-3.5" /> Back to Join
          </Link>
          <Link href="/auth" className="text-xs font-semibold text-[#7cc4ff] hover:underline">
            Login to Dashboard
          </Link>
        </div>

        <div>
          <h1 className="text-xl font-bold text-white">Track Application Status</h1>
          <p className="mt-1 text-xs text-white/50">Enter your registered 10-digit phone or Application ID (e.g. APP-2026-1234).</p>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void lookup(query);
          }}
          className="flex gap-2"
        >
          <input
            className="h-10 flex-1 rounded-xl border border-white/12 bg-white/[0.04] px-3.5 text-sm text-white placeholder:text-white/35 focus:border-[#0a8cff] focus:outline-none"
            placeholder="Phone number or APP-2026-XXXX"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <button
            type="submit"
            disabled={loading}
            className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-[#0a8cff] px-4 text-xs font-bold text-white disabled:opacity-50"
          >
            {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />}
            Check
          </button>
        </form>

        {error && (
          <p className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">
            {error}
          </p>
        )}

        {app && (
          <div className="rounded-xl border border-white/10 bg-white/[0.03] p-4 space-y-2.5 text-xs">
            <div className="flex items-center justify-between">
              <span className="font-mono text-[#7cc4ff] font-semibold">{app.appNo}</span>
              {app.status === "approved" ? (
                <span className="inline-flex items-center gap-1 font-bold text-[#00e676]">
                  <CheckCircle2 className="h-4 w-4" /> Approved
                </span>
              ) : app.status === "rejected" ? (
                <span className="inline-flex items-center gap-1 font-bold text-rose-400">
                  <XCircle className="h-4 w-4" /> Rejected
                </span>
              ) : app.status === "need_correction" ? (
                <span className="inline-flex items-center gap-1 font-bold text-amber-300">
                  <AlertCircle className="h-4 w-4" /> Correction needed
                </span>
              ) : app.status === "payment_pending" ? (
                <span className="inline-flex items-center gap-1 font-bold text-amber-300">
                  <Clock className="h-4 w-4" /> Payment pending
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 font-bold text-amber-300">
                  <Clock className="h-4 w-4" /> Pending approval
                </span>
              )}
            </div>
            <p className="text-sm font-semibold text-white">{app.name}</p>
            <p className="text-white/65">Plan: {app.planName}</p>
            {app.paidAmount && (
              <p className="text-white/65">
                Paid: ₹{app.paidAmount} {app.utr ? `· UTR: ${app.utr}` : ""}
              </p>
            )}
            {app.reason && (
              <p className="rounded-lg border border-rose-500/25 bg-rose-500/10 px-2.5 py-1.5 text-rose-300">
                Note: {app.reason}
              </p>
            )}
            {app.status === "approved" && (
              <Link
                href="/auth"
                className="mt-2 inline-flex h-9 w-full items-center justify-center rounded-xl bg-[#00e676] text-xs font-bold text-[#031018]"
              >
                Login with Email Password / OTP
              </Link>
            )}
            {(app.status === "rejected" || app.status === "need_correction" || app.status === "payment_pending") && (
              <Link
                href="/join"
                className="mt-2 inline-flex h-9 w-full items-center justify-center rounded-xl border border-[#0a8cff]/50 bg-[#0a8cff]/10 text-xs font-bold text-[#7cc4ff]"
              >
                {app.status === "payment_pending" ? "Payment complete karo" : "Dobara apply / upload karo"}
              </Link>
            )}
          </div>
        )}
      </div>
    </main>
  );
}
