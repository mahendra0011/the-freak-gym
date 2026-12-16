"use client";

import { useMemo, useState, type ReactNode } from "react";
import Link from "next/link";
import {
  Download,
  FileSpreadsheet,
  MessageCircle,
  Phone,
  Tag,
} from "lucide-react";
import { formatDateIST, formatINR } from "@/lib/os/format";
import type { DueCardRow, SalesCardRow } from "@/lib/os/reports";
import { Avatar } from "@/components/os/ui";
import { cn } from "@/lib/utils";

type ReportTab =
  | "trends"
  | "sales"
  | "membership_dues"
  | "pt_dues"
  | "admission_fees"
  | "services_paid"
  | "services_due"
  | "downloads";

const TABS: { id: ReportTab; label: string }[] = [
  { id: "trends", label: "Trends" },
  { id: "sales", label: "Sales" },
  { id: "membership_dues", label: "Membership dues" },
  { id: "pt_dues", label: "PT dues" },
  { id: "admission_fees", label: "Admission fees" },
  { id: "services_paid", label: "Services paid" },
  { id: "services_due", label: "Services due" },
  { id: "downloads", label: "Downloads" },
];

function waLink(phone: string | null, text: string) {
  const digits = (phone ?? "").replace(/\D/g, "").slice(-10);
  return digits ? `https://wa.me/91${digits}?text=${encodeURIComponent(text)}` : null;
}

export default function ReportsCardsTabs({
  periodLabel,
  collectionPeriod,
  salesRows = [],
  dueCards = [],
  exportLinks,
  initialTab = "trends",
  children,
}: {
  periodLabel: string;
  collectionPeriod: number;
  salesRows?: SalesCardRow[];
  dueCards?: DueCardRow[];
  exportLinks: { label: string; hint: string; href: string }[];
  initialTab?: ReportTab;
  children: ReactNode;
}) {
  const [tab, setTab] = useState<ReportTab>(initialTab);
  const [planType, setPlanType] = useState<"all" | "membership" | "pt">("all");
  const [limit, setLimit] = useState(36);

  const filteredSales = useMemo(() => {
    if (planType === "all") return salesRows;
    return salesRows.filter((s) => s.planType === planType);
  }, [salesRows, planType]);

  const salesTotal = useMemo(
    () =>
      planType === "all" && salesRows.length === 0
        ? collectionPeriod
        : filteredSales.reduce((acc, r) => acc + r.amount, 0),
    [filteredSales, planType, salesRows.length, collectionPeriod]
  );

  const membershipDues = useMemo(
    () => dueCards.filter((d) => !d.isPt),
    [dueCards]
  );
  const ptDues = useMemo(() => dueCards.filter((d) => d.isPt), [dueCards]);

  const membershipDuesTotal = useMemo(
    () => membershipDues.reduce((s, d) => s + d.dueAmount, 0),
    [membershipDues]
  );
  const ptDuesTotal = useMemo(
    () => ptDues.reduce((s, d) => s + d.dueAmount, 0),
    [ptDues]
  );

  const admissionSales = useMemo(
    () => salesRows.filter((s) => /admission|joining/i.test(s.planName ?? "")),
    [salesRows]
  );
  const serviceSales = useMemo(
    () => salesRows.filter((s) => /service/i.test(s.planName ?? "")),
    [salesRows]
  );
  const serviceDues = useMemo(
    () => dueCards.filter((d) => /service/i.test(d.planName ?? "")),
    [dueCards]
  );

  const renderDueGrid = (items: DueCardRow[], total: number, title: string) => (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="rounded-2xl border border-os-accent/30 bg-os-accent-soft px-5 py-3.5">
          <p className="text-[11px] font-medium text-os-secondary">{title}</p>
          <p className="mt-1 text-2xl font-bold text-os-text tabular-nums">
            {formatINR(total)}
          </p>
          <p className="mt-0.5 text-[11px] text-os-muted">
            {items.length} pending {items.length === 1 ? "invoice" : "invoices"}
          </p>
        </div>
        <a
          href={
            exportLinks.find((e) => e.label.toLowerCase().includes("dues"))?.href ??
            "/api/v1/reports/export?kind=dues"
          }
          className="os-btn os-btn-secondary os-btn-sm"
        >
          <Download className="h-3.5 w-3.5" /> Export CSV
        </a>
      </div>

      {items.length === 0 ? (
        <div className="rounded-2xl border border-os-line bg-os-surface p-8 text-center text-xs text-os-muted">
          No pending dues in this category.
        </div>
      ) : (
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {items.slice(0, limit).map((d) => {
            const digits = (d.phone ?? "").replace(/\D/g, "").slice(-10);
            const wa = waLink(
              d.phone,
              `Hi ${d.memberName}, reminder for pending ${formatINR(d.dueAmount)} due at THE FREAK GYM.`
            );
            return (
              <div
                key={d.id}
                className="flex flex-col justify-between rounded-2xl border border-os-line border-l-4 border-l-rose-500 bg-os-surface p-4"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <Link
                      href={`/owner/members/${d.memberId}`}
                      className="flex min-w-0 items-center gap-3 group"
                    >
                      <Avatar name={d.memberName} src={d.photoUrl} className="h-10 w-10 shrink-0 text-xs" />
                      <div className="min-w-0">
                        <p className="truncate text-[13px] font-semibold text-os-text group-hover:text-os-accent">
                          {d.memberName}
                        </p>
                        <p className="truncate text-[11px] text-os-muted tabular-nums">
                          #{d.memberCode.replace(/^FRK-/, "")}
                          {digits ? ` · +91 ${digits}` : ""}
                        </p>
                      </div>
                    </Link>
                    <div className="shrink-0 text-right">
                      <p className="text-[13px] font-bold text-rose-400 tabular-nums">
                        {formatINR(d.dueAmount)}
                      </p>
                      <p className="text-[10px] text-os-muted">Due</p>
                    </div>
                  </div>

                  <div className="mt-3 rounded-xl border border-os-line/70 bg-os-inset px-3 py-2">
                    <p className="flex items-center gap-1.5 text-[12px] font-medium text-os-text">
                      <Tag className="h-3.5 w-3.5 text-os-accent" />
                      {d.planName ?? (d.isPt ? "PT package" : "Membership")}
                    </p>
                    <p className="mt-0.5 text-[10px] text-os-muted tabular-nums">
                      {formatDateIST(d.purchasedOn)} →{" "}
                      {d.expiresOn ? formatDateIST(d.expiresOn) : "—"}
                    </p>
                  </div>

                  <div className="mt-3 grid grid-cols-3 gap-2 text-[11px]">
                    <div>
                      <p className="text-[10px] text-os-muted">Total</p>
                      <p className="font-semibold text-os-text tabular-nums">
                        {formatINR(d.totalAmount)}
                      </p>
                    </div>
                    <div>
                      <p className="text-[10px] text-os-muted">Paid</p>
                      <p className="font-semibold text-emerald-400 tabular-nums">
                        {formatINR(d.paidAmount)}
                      </p>
                    </div>
                    <div>
                      <p className="text-[10px] text-os-muted">Due</p>
                      <p className="font-semibold text-rose-400 tabular-nums">
                        {formatINR(d.dueAmount)}
                      </p>
                    </div>
                  </div>
                </div>

                <div className="mt-3 flex items-center justify-between border-t border-os-line/70 pt-2.5">
                  <div className="flex items-center gap-3">
                    {digits ? (
                      <>
                        <a
                          href={`tel:+91${digits}`}
                          className="inline-flex items-center gap-1 text-[11px] font-semibold text-os-secondary hover:text-os-accent"
                        >
                          <Phone className="h-3.5 w-3.5" /> Call
                        </a>
                        {wa && (
                          <a
                            href={wa}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-400 hover:text-emerald-300"
                          >
                            <MessageCircle className="h-3.5 w-3.5" /> WhatsApp
                          </a>
                        )}
                      </>
                    ) : (
                      <span className="text-[11px] text-os-muted">No phone</span>
                    )}
                  </div>
                  <Link
                    href={`/owner/members/${d.memberId}`}
                    className="text-[11px] font-semibold text-os-accent hover:underline"
                  >
                    Open
                  </Link>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-1 border-b border-os-line">
        {TABS.map((t) => {
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => {
                setTab(t.id);
                setLimit(36);
              }}
              className={cn(
                "-mb-px border-b-2 px-3.5 py-2.5 text-[12px] font-semibold transition",
                active
                  ? "border-os-accent text-os-accent"
                  : "border-transparent text-os-muted hover:text-os-text"
              )}
            >
              {t.label}
            </button>
          );
        })}
      </div>

      {tab === "trends" && children}

      {tab === "sales" && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3">
              <div className="rounded-2xl border border-os-accent/30 bg-os-accent-soft px-5 py-3.5">
                <p className="text-[11px] font-medium text-os-secondary">Collected</p>
                <p className="mt-1 text-2xl font-bold text-os-text tabular-nums">
                  {formatINR(salesTotal)}
                </p>
                <p className="mt-0.5 text-[11px] text-os-muted">{periodLabel}</p>
              </div>
              <select
                aria-label="Plan type"
                value={planType}
                onChange={(e) =>
                  setPlanType(e.target.value as "all" | "membership" | "pt")
                }
                className="h-9 rounded-lg border border-os-line bg-os-inset px-2.5 text-[12px] text-os-text outline-none focus:border-os-accent"
              >
                <option value="all">Plan type: All plans</option>
                <option value="membership">Membership plans</option>
                <option value="pt">PT plans</option>
              </select>
            </div>
            <a
              href={
                exportLinks.find((e) => e.label.toLowerCase().includes("collection"))?.href ??
                "/api/v1/reports/export?kind=collection"
              }
              className="os-btn os-btn-secondary os-btn-sm"
            >
              <Download className="h-3.5 w-3.5" /> Export CSV
            </a>
          </div>

          {filteredSales.length === 0 ? (
            <div className="rounded-2xl border border-os-line bg-os-surface p-8 text-center text-xs text-os-muted">
              No sales found for the selected filters.
            </div>
          ) : (
            <>
              <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
                {filteredSales.slice(0, limit).map((s) => {
                  const digits = (s.phone ?? "").replace(/\D/g, "").slice(-10);
                  const wa = waLink(
                    s.phone,
                    `Hi ${s.memberName}, thank you for your ${formatINR(s.amount)} payment at THE FREAK GYM.`
                  );
                  return (
                    <div
                      key={s.id}
                      className="flex flex-col justify-between rounded-2xl border border-os-line border-l-4 border-l-emerald-500 bg-os-surface p-4"
                    >
                      <div>
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex min-w-0 items-center gap-3">
                            <Avatar
                              name={s.memberName}
                              src={s.photoUrl}
                              className="h-10 w-10 shrink-0 text-xs"
                            />
                            <div className="min-w-0">
                              <p className="truncate text-[13px] font-semibold text-os-text">
                                {s.memberName}
                              </p>
                              <p className="truncate text-[11px] text-os-muted tabular-nums">
                                {s.memberCode ? `#${s.memberCode.replace(/^FRK-/, "")}` : "Walk-in"}
                                {digits ? ` · +91 ${digits}` : ""}
                              </p>
                            </div>
                          </div>
                          <div className="shrink-0 text-right">
                            <p className="text-[13px] font-bold text-emerald-400 tabular-nums">
                              {formatINR(s.amount)}
                            </p>
                            <p className="text-[10px] text-os-muted">Paid</p>
                          </div>
                        </div>

                        <div className="mt-3 flex items-center justify-between gap-2 rounded-xl border border-os-line/70 bg-os-inset px-3 py-2">
                          <span className="truncate text-[12px] font-medium text-os-text">
                            {s.planName ?? "Membership"}
                          </span>
                          <span className="shrink-0 rounded-md border border-os-accent/30 bg-os-accent-soft px-2 py-0.5 text-[10px] font-semibold text-os-accent">
                            {s.planType === "pt" ? "PT" : "Membership"}
                          </span>
                        </div>

                        <div className="mt-3 grid grid-cols-2 gap-x-3 gap-y-2 text-[11px]">
                          <div>
                            <p className="text-[10px] text-os-muted">Paid on</p>
                            <p className="font-semibold text-os-text tabular-nums">
                              {formatDateIST(s.paidOn)}
                            </p>
                          </div>
                          <div>
                            <p className="text-[10px] text-os-muted">Method</p>
                            <p className="font-semibold text-os-text uppercase">{s.mode}</p>
                          </div>
                          <div>
                            <p className="text-[10px] text-os-muted">Invoice</p>
                            <p className="truncate font-mono text-[11px] text-os-secondary">
                              {s.invoiceNumber}
                            </p>
                          </div>
                          <div>
                            <p className="text-[10px] text-os-muted">Still due</p>
                            <p className="font-semibold text-os-text tabular-nums">
                              {s.stillDue > 0 ? formatINR(s.stillDue) : "—"}
                            </p>
                          </div>
                        </div>
                      </div>

                      <div className="mt-3 flex items-center justify-between border-t border-os-line/70 pt-2.5">
                        <div className="flex items-center gap-3">
                          {digits ? (
                            <>
                              <a
                                href={`tel:+91${digits}`}
                                className="inline-flex items-center gap-1 text-[11px] font-semibold text-os-secondary hover:text-os-accent"
                              >
                                <Phone className="h-3.5 w-3.5" /> Call
                              </a>
                              {wa && (
                                <a
                                  href={wa}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-400 hover:text-emerald-300"
                                >
                                  <MessageCircle className="h-3.5 w-3.5" /> WhatsApp
                                </a>
                              )}
                            </>
                          ) : (
                            <span className="text-[11px] text-os-muted">No phone</span>
                          )}
                        </div>
                        {s.memberId && (
                          <Link
                            href={`/owner/members/${s.memberId}`}
                            className="text-[11px] font-semibold text-os-accent hover:underline"
                          >
                            Open
                          </Link>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
              {filteredSales.length > limit && (
                <div className="flex justify-center">
                  <button
                    type="button"
                    onClick={() => setLimit((n) => n + 36)}
                    className="os-btn os-btn-secondary"
                  >
                    Load {Math.min(36, filteredSales.length - limit)} more
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      )}

      {tab === "membership_dues" &&
        renderDueGrid(membershipDues, membershipDuesTotal, "Membership dues")}

      {tab === "pt_dues" && renderDueGrid(ptDues, ptDuesTotal, "PT dues")}

      {tab === "admission_fees" && (
        <div className="space-y-4">
          <div className="rounded-2xl border border-os-accent/30 bg-os-accent-soft px-5 py-3.5 w-fit">
            <p className="text-[11px] font-medium text-os-secondary">Admission fees</p>
            <p className="mt-1 text-2xl font-bold text-os-text tabular-nums">
              {formatINR(admissionSales.reduce((a, b) => a + b.amount, 0))}
            </p>
            <p className="mt-0.5 text-[11px] text-os-muted">
              {admissionSales.length} {admissionSales.length === 1 ? "entry" : "entries"} · {periodLabel}
            </p>
          </div>
          {admissionSales.length === 0 ? (
            <div className="rounded-2xl border border-os-line bg-os-surface p-8 text-center text-xs text-os-muted">
              No admission fee entries in {periodLabel.toLowerCase()}.
            </div>
          ) : (
            renderDueGrid(
              admissionSales.map((s) => ({
                id: s.id,
                memberId: s.memberId ?? "",
                memberName: s.memberName,
                memberCode: s.memberCode ?? "—",
                phone: s.phone,
                photoUrl: s.photoUrl,
                planName: s.planName,
                purchasedOn: s.paidOn,
                expiresOn: null,
                totalAmount: s.amount + s.stillDue,
                paidAmount: s.amount,
                dueAmount: s.stillDue,
                isPt: false,
              })),
              admissionSales.reduce((a, b) => a + b.amount, 0),
              "Admission fees"
            )
          )}
        </div>
      )}

      {tab === "services_paid" && (
        <div className="space-y-4">
          <div className="rounded-2xl border border-os-accent/30 bg-os-accent-soft px-5 py-3.5 w-fit">
            <p className="text-[11px] font-medium text-os-secondary">Services paid</p>
            <p className="mt-1 text-2xl font-bold text-os-text tabular-nums">
              {formatINR(serviceSales.reduce((a, b) => a + b.amount, 0))}
            </p>
            <p className="mt-0.5 text-[11px] text-os-muted">
              {serviceSales.length} {serviceSales.length === 1 ? "entry" : "entries"} · {periodLabel}
            </p>
          </div>
          {serviceSales.length === 0 && (
            <div className="rounded-2xl border border-os-line bg-os-surface p-8 text-center text-xs text-os-muted">
              No service payments in {periodLabel.toLowerCase()}.
            </div>
          )}
        </div>
      )}

      {tab === "services_due" &&
        renderDueGrid(
          serviceDues,
          serviceDues.reduce((a, b) => a + b.dueAmount, 0),
          "Services due"
        )}

      {tab === "downloads" && (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {exportLinks.map((e) => (
            <a
              key={e.href}
              href={e.href}
              className="flex items-center justify-between rounded-2xl border border-os-line bg-os-surface p-4 transition hover:border-os-accent/50"
            >
              <div className="min-w-0">
                <p className="text-sm font-semibold text-os-text">{e.label}</p>
                <p className="mt-0.5 text-[11px] text-os-muted">{e.hint}</p>
              </div>
              <FileSpreadsheet className="h-5 w-5 shrink-0 text-os-accent" />
            </a>
          ))}
        </div>
      )}
    </div>
  );
}
