"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { BookOpen, Lock } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { formatINR } from "@/lib/os/format";
import { closeCashBookAction } from "@/app/actions/ops";
import type { CashBookView } from "@/lib/os/ops";

export default function CashBookCard({
  book,
  hideFigures = false,
}: {
  book: CashBookView;
  hideFigures?: boolean;
}) {
  const router = useRouter();
  const [counted, setCounted] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const close = () => {
    setError(null);
    startTransition(async () => {
      const res = await closeCashBookAction(Number(counted));
      if (res.ok) router.refresh();
      else setError(res.error ?? "Cash book could not be closed");
    });
  };

  const stats = [
    { label: "Opening", value: book.opening, tone: "text-os-text" },
    { label: "System closing", value: book.closing, tone: "text-os-text" },
    {
      label: "Difference",
      value: book.difference,
      tone: book.difference !== 0 ? "text-os-danger" : "text-os-success",
    },
  ];

  return (
    <div className="rounded-2xl border border-os-line bg-os-surface p-5">
      <div className="flex items-center justify-between">
        <h2 className="flex items-center gap-2 text-[11px] font-semibold tracking-[0.16em] text-os-muted uppercase">
          <BookOpen className="h-4 w-4 text-os-accent" /> Cash book — today
        </h2>
        {book.closed && (
          <span className="os-badge os-badge-success">
            <Lock className="h-3 w-3" /> Closed
          </span>
        )}
      </div>

      <div className="mt-4 grid grid-cols-3 gap-2 text-center sm:gap-3">
        {stats.map((s) => (
          <div key={s.label} className="rounded-xl border border-os-line bg-os-inset/50 px-2 py-3 sm:px-3">
            <p className="text-[10px] tracking-wide text-os-muted uppercase">{s.label}</p>
            <p className={`mt-1 text-[13px] font-semibold tracking-[-0.02em] tabular-nums sm:text-[15px] ${s.tone}`}>
              {hideFigures ? "Hidden" : formatINR(s.value)}
            </p>
          </div>
        ))}
      </div>

      {!book.closed && (
        <div className="mt-4 flex flex-wrap items-end gap-2">
          <div className="min-w-[180px] flex-1">
            <Label htmlFor="cash-counted">Counted cash (₹)</Label>
            <Input
              id="cash-counted"
              type="number"
              min={0}
              value={counted}
              onChange={(e) => setCounted(e.target.value)}
              placeholder="Count and enter"
            />
          </div>
          <Button onClick={close} disabled={pending || counted === ""}>
            <Lock className="h-3.5 w-3.5" /> Close day
          </Button>
        </div>
      )}
      {error && <p className="mt-2 text-[11px] text-os-danger">{error}</p>}
      <p className="mt-2 text-[10px] text-os-muted">
        Cash payments/expenses add automatically. Count and close at day-end — mismatches show in red.
      </p>
    </div>
  );
}
