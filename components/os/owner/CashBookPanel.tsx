"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { closeCashBookAction } from "@/app/actions/ops";
import { Button } from "@/components/ui/button";
import type { CashBookView } from "@/lib/os/ops";

export default function CashBookPanel({ book }: { book: CashBookView }) {
  const router = useRouter();
  const [counted, setCounted] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const close = () => {
    const value = Number(counted);
    if (!Number.isFinite(value) || value < 0) {
      setError("Enter a valid counted-cash amount");
      return;
    }
    setError(null);
    startTransition(async () => {
      const res = await closeCashBookAction(value);
      if (res.ok) router.refresh();
      else setError(res.error ?? "Cash book could not be closed");
    });
  };

  return (
    <div className="rounded-2xl border border-os-line bg-os-surface p-5">
      <div className="grid gap-3 sm:grid-cols-3">
        <div>
          <p className="text-[10px] font-semibold tracking-[0.16em] text-os-muted uppercase">Opening</p>
          <p className="mt-1 text-lg font-semibold text-os-text tabular-nums">₹{book.opening.toFixed(2)}</p>
        </div>
        <div>
          <p className="text-[10px] font-semibold tracking-[0.16em] text-os-muted uppercase">Closing</p>
          <p className="mt-1 text-lg font-semibold text-os-text tabular-nums">₹{book.closing.toFixed(2)}</p>
        </div>
        <div>
          <p className="text-[10px] font-semibold tracking-[0.16em] text-os-muted uppercase">Difference</p>
          <p
            className={`mt-1 text-lg font-semibold tabular-nums ${
              book.difference === 0 ? "text-os-success" : "text-os-warning"
            }`}
          >
            ₹{book.difference.toFixed(2)}
          </p>
        </div>
      </div>

      {book.closed ? (
        <p className="mt-4 rounded-xl border border-os-success/30 bg-os-success-soft px-3 py-2 text-[12px] text-os-success">
          Today's cash book is closed.
        </p>
      ) : (
        <div className="mt-4 flex flex-wrap items-end gap-3">
          <label className="block">
            <span className="mb-1 block text-[11px] font-medium text-os-secondary">Counted cash (₹)</span>
            <input
              value={counted}
              onChange={(e) => setCounted(e.target.value)}
              inputMode="decimal"
              placeholder="0.00"
              className="h-9 w-40 rounded-xl border border-os-line bg-os-inset px-3 text-[13px] text-os-text outline-none focus:border-os-accent/50"
            />
          </label>
          <Button type="button" onClick={close} disabled={pending}>
            {pending ? "Closing…" : "Close day"}
          </Button>
        </div>
      )}
      {error && <p className="mt-2 text-[11.5px] text-os-danger">{error}</p>}
    </div>
  );
}
