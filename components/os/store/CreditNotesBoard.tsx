"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import type { CreditNoteRow } from "@/lib/os/store/pos";
import { formatINR } from "@/lib/os/format";
import { SectionCard } from "./kit";
import CreditNoteCancel from "./CreditNoteCancel";

type Filter = "all" | "active" | "used" | "cancelled";

const FILTERS: { id: Filter; label: string }[] = [
  { id: "all", label: "All" },
  { id: "active", label: "Active (balance)" },
  { id: "used", label: "Used" },
  { id: "cancelled", label: "Cancelled" },
];

export default function CreditNotesBoard({ notes, canCancel }: { notes: CreditNoteRow[]; canCancel: boolean }) {
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState<Filter>("all");

  const filtered = useMemo(() => {
    const term = q.trim().toLowerCase();
    return notes.filter((n) => {
      if (filter === "active" && (n.cancelledAt || n.balance <= 0.005)) return false;
      if (filter === "used" && !(n.usedAmount > 0.005)) return false;
      if (filter === "cancelled" && !n.cancelledAt) return false;
      if (!term) return true;
      return [n.creditNoteNo, n.customerName ?? "", n.note ?? ""].some((v) => v.toLowerCase().includes(term));
    });
  }, [notes, q, filter]);

  return (
    <SectionCard title={`Credit notes (${filtered.length})`} desc="Refunds aur goodwill se bane store credit. Unused note cancel ho sakta hai; used note nahi.">
      <div className="flex flex-wrap items-center gap-2 border-b border-os-line px-4 py-3">
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search note no / customer / note" className="os-input w-64" />
        <div className="flex flex-wrap gap-1">
          {FILTERS.map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setFilter(f.id)}
              className={`rounded-full border px-2.5 py-1 text-[11px] font-semibold transition ${
                filter === f.id ? "border-os-accent/50 bg-os-accent-soft text-os-accent" : "border-os-line bg-os-surface text-os-secondary hover:bg-os-raised"
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      {filtered.length === 0 ? (
        <p className="px-4 py-10 text-center text-[12.5px] text-os-muted">
          {notes.length === 0 ? "Koi credit note abhi tak issue nahi hua." : "Koi credit note match nahi hua."}
        </p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[860px] text-left text-[12px]">
            <thead>
              <tr className="border-b border-os-line text-[10px] tracking-[0.14em] text-os-muted uppercase">
                <th className="px-4 py-2 font-semibold">Credit note</th>
                <th className="px-4 py-2 font-semibold">Customer</th>
                <th className="px-4 py-2 font-semibold">Date</th>
                <th className="px-4 py-2 text-right font-semibold">Amount</th>
                <th className="px-4 py-2 text-right font-semibold">Used</th>
                <th className="px-4 py-2 text-right font-semibold">Balance</th>
                <th className="px-4 py-2 font-semibold">Expiry</th>
                <th className="px-4 py-2 text-right font-semibold">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-os-line/70">
              {filtered.map((n) => (
                <tr key={n.id} className={`hover:bg-os-raised/50 ${n.cancelledAt ? "opacity-50" : ""}`}>
                  <td className="px-4 py-2.5">
                    <p className="font-semibold text-os-text">{n.creditNoteNo}</p>
                    {n.note && <p className="text-[10.5px] text-os-muted">{n.note}</p>}
                  </td>
                  <td className="px-4 py-2.5 text-os-secondary">
                    <Link href={`/owner/store/customers/${n.customerId}`} className="hover:text-os-accent hover:underline">
                      {n.customerName ?? "Walk-in"}
                    </Link>
                  </td>
                  <td className="px-4 py-2.5 text-[11.5px] text-os-muted tabular-nums">{n.createdAt.slice(0, 10)}</td>
                  <td className="px-4 py-2.5 text-right tabular-nums text-os-secondary">{formatINR(n.amount)}</td>
                  <td className="px-4 py-2.5 text-right tabular-nums text-os-secondary">{formatINR(n.usedAmount)}</td>
                  <td className={`px-4 py-2.5 text-right font-semibold tabular-nums ${n.balance > 0.005 && !n.cancelledAt ? "text-os-success" : "text-os-muted"}`}>
                    {formatINR(n.balance)}
                  </td>
                  <td className="px-4 py-2.5 text-[11.5px] text-os-muted tabular-nums">{n.expiresAt ?? "—"}</td>
                  <td className="px-4 py-2.5 text-right">
                    {canCancel ? (
                      <CreditNoteCancel id={n.id} creditNoteNo={n.creditNoteNo} usedAmount={n.usedAmount} cancelled={!!n.cancelledAt} />
                    ) : (
                      <span className="text-[10.5px] text-os-muted">{n.cancelledAt ? "Cancelled" : "View only"}</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </SectionCard>
  );
}
