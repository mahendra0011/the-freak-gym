"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  BadgeIndianRupee,
  Banknote,
  CalendarDays,
  CheckCircle2,
  Clock,
  FileCheck2,
  FolderOpen,
  Gift,
  KeyRound,
  Loader2,
  ShieldCheck,
  UserRound,
  Wallet,
  XCircle,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { Permission } from "@/lib/auth/permissions";
import { PERMISSION_GROUPS } from "@/lib/os/staff-permissions";
import type {
  LeaveRow,
  PayslipRow,
  StaffDashboard,
  StaffDetailRow,
} from "@/lib/os/staff-hr";
import {
  addCertificationAction,
  addCommissionAction,
  addStaffDocumentAction,
  createShiftAction,
  decideLeaveAction,
  ensureLeaveTypesAction,
  lockPayrollAction,
  markAttendanceAction,
  recordAdvanceAction,
  recordSalaryPaymentAction,
  recoverAdvanceAction,
  removeCertificationAction,
  removeStaffDocumentAction,
  requestLeaveAction,
  reassignTrainerAction,
  runPayrollAction,
  saveRosterAction,
  updateStaffPermissionsAction,
} from "@/app/actions/staff-hr";
import { cn } from "@/lib/utils";

const SELECT_CLASS =
  "flex h-9 w-full rounded-lg border border-input bg-secondary/60 px-2.5 text-xs text-foreground transition-colors focus:border-primary focus:bg-secondary focus-visible:outline-none";

const TABS = [
  { id: "attendance", label: "Attendance & Shifts", icon: Clock },
  { id: "payroll", label: "Payroll & Payslips", icon: Banknote },
  { id: "payouts", label: "Payouts & Advances", icon: Wallet },
  { id: "trainers", label: "Trainers & Commission", icon: BadgeIndianRupee },
  { id: "documents", label: "Documents & Certs", icon: FolderOpen },
  { id: "permissions", label: "Permissions", icon: KeyRound },
  { id: "leaves", label: "Leaves", icon: CalendarDays },
  { id: "roster", label: "Duty Roster", icon: CalendarDays },
  { id: "hr", label: "HR & Birthdays", icon: Gift },
] as const;

type TabId = (typeof TABS)[number]["id"];

function money(n: number): string {
  return `₹${Math.round(n).toLocaleString("en-IN")}`;
}

function statusColor(status: StaffDetailRow["todayStatus"]): string {
  if (status === "present") return "text-emerald-400";
  if (status === "late") return "text-amber-300";
  if (status === "leave") return "text-[#7cc4ff]";
  if (status === "weekly_off") return "text-white/45";
  return "text-rose-400";
}

function severityClass(sev: "red" | "yellow" | "green"): string {
  if (sev === "red") return "border-rose-400/30 bg-rose-400/10 text-rose-200";
  if (sev === "yellow") return "border-amber-400/30 bg-amber-400/10 text-amber-200";
  return "border-emerald-400/30 bg-emerald-400/10 text-emerald-200";
}

function SectionCard({
  title,
  hint,
  children,
}: {
  title: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="rounded-lg border border-white/[0.08] bg-white/[0.02] p-3.5">
      <div className="mb-2.5">
        <h4 className="text-[12px] font-semibold text-white">{title}</h4>
        {hint && <p className="mt-0.5 text-[10.5px] text-white/40">{hint}</p>}
      </div>
      {children}
    </div>
  );
}

export default function StaffHR({
  dashboard,
  myStaffId,
  canManage,
  isOwner,
}: {
  dashboard: StaffDashboard;
  myStaffId: string | null;
  canManage: boolean;
  isOwner: boolean;
}) {
  const router = useRouter();
  const [tab, setTab] = useState<TabId>("attendance");

  useEffect(() => {
    const syncHash = () => {
      const h = window.location.hash.replace(/^#/, "") as TabId;
      if (TABS.some((t) => t.id === h)) setTab(h);
    };
    syncHash();
    window.addEventListener("hashchange", syncHash);
    return () => window.removeEventListener("hashchange", syncHash);
  }, []);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [permDraft, setPermDraft] = useState<Record<string, string[]>>(() =>
    Object.fromEntries(dashboard.rows.map((r) => [r.id, [...r.permissions]]))
  );
  const [payingId, setPayingId] = useState<string | null>(null);
  const [payAmount, setPayAmount] = useState("");
  const [payMode, setPayMode] = useState<"cash" | "upi" | "bank" | "cheque">("bank");
  const [payRef, setPayRef] = useState("");

  const [attStaff, setAttStaff] = useState("");
  const [attDate, setAttDate] = useState("");
  const [attStatus, setAttStatus] = useState("present");
  const [attReason, setAttReason] = useState("");
  const [attIn, setAttIn] = useState("");
  const [attOut, setAttOut] = useState("");

  const [leaveStaff, setLeaveStaff] = useState(myStaffId ?? "");
  const [leaveType, setLeaveType] = useState("");
  const [leaveFrom, setLeaveFrom] = useState("");
  const [leaveTo, setLeaveTo] = useState("");
  const [leaveReason, setLeaveReason] = useState("");
  const [replacementFor, setReplacementFor] = useState<Record<string, string>>({});

  const [docStaff, setDocStaff] = useState("");
  const [docType, setDocType] = useState("aadhaar");
  const [docNumber, setDocNumber] = useState("");
  const [docUrl, setDocUrl] = useState("");
  const [docExpiry, setDocExpiry] = useState("");

  const [certStaff, setCertStaff] = useState("");
  const [certName, setCertName] = useState("");
  const [certIssuer, setCertIssuer] = useState("");
  const [certExpiry, setCertExpiry] = useState("");
  const [certUrl, setCertUrl] = useState("");

  const [advStaff, setAdvStaff] = useState("");
  const [advAmount, setAdvAmount] = useState("");
  const [advDate, setAdvDate] = useState("");
  const [advRecovery, setAdvRecovery] = useState("");

  const [commStaff, setCommStaff] = useState("");
  const [commAmount, setCommAmount] = useState("");
  const [commMonth, setCommMonth] = useState(dashboard.month);

  const [shiftName, setShiftName] = useState("");
  const [shiftStart, setShiftStart] = useState("06:00");
  const [shiftEnd, setShiftEnd] = useState("12:00");
  const [reassignFrom, setReassignFrom] = useState("");
  const [reassignTo, setReassignTo] = useState("");

  const staffOptions = isOwner
    ? dashboard.rows
    : dashboard.rows.filter((r) => r.id === myStaffId);

  const run = async (key: string, fn: () => Promise<{ ok: boolean; error?: string; message?: string }>, okMsg: string) => {
    setBusy(key);
    setError(null);
    setNotice(null);
    try {
      const res = await fn();
      if (res.ok) {
        setNotice(res.message ?? okMsg);
        router.refresh();
      } else {
        setError(res.error ?? "Something went wrong");
      }
    } finally {
      setBusy(null);
    }
  };

  const togglePerm = (staffId: string, perm: Permission) => {
    setPermDraft((prev) => {
      const current = prev[staffId] ?? [];
      return {
        ...prev,
        [staffId]: current.includes(perm)
          ? current.filter((p) => p !== perm)
          : [...current, perm],
      };
    });
  };

  const weekDates = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(`${dashboard.weekStart}T00:00:00Z`);
    d.setUTCDate(d.getUTCDate() + i);
    return d.toISOString().slice(0, 10);
  });

  const pendingLeaves = dashboard.leaves.filter((l) => l.status === "pending");

  return (
    <div className="mt-5 rounded-xl border border-white/[0.08] bg-[#0a0e13]">
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
        <div>
          <h3 className="text-[13px] font-semibold text-white">Staff Operations &amp; Insights</h3>
          <p className="text-[11px] text-white/40">
            Attendance, payroll, advances, commissions, documents, permissions, leaves and duty roster.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-1.5 text-[10px]">
          <input
            type="month"
            value={dashboard.month}
            onChange={(e) => e.target.value && router.push(`/owner/staff?month=${e.target.value}`)}
            className="h-6 rounded border border-white/10 bg-[#0d131c] px-1.5 text-[10px] text-white/50"
            aria-label="Payroll month"
          />
          {pendingLeaves.length > 0 && (
            <span className="rounded border border-amber-400/30 bg-amber-400/10 px-2 py-0.5 font-semibold text-amber-200">
              {pendingLeaves.length} leave pending
            </span>
          )}
          {dashboard.stats.pendingSalary > 0 && (
            <span className="rounded border border-rose-400/30 bg-rose-400/10 px-2 py-0.5 font-semibold text-rose-200">
              {money(dashboard.stats.pendingSalary)} salary pending
            </span>
          )}
        </div>
      </div>

      {(error || notice) && (
        <div className="px-4 pb-2">
          {error && (
            <p className="rounded-lg border border-[#ff4d4d]/30 bg-[#ff4d4d]/10 px-3 py-2 text-[11px] text-[#ff8a8a]">{error}</p>
          )}
          {notice && (
            <p className="rounded-lg border border-[#00e676]/25 bg-[#00e676]/10 px-3 py-2 text-[11px] text-[#7dffb8]">{notice}</p>
          )}
        </div>
      )}

      {/* Alerts */}
      {dashboard.alerts.length > 0 && (
        <div className="flex gap-2 overflow-x-auto border-t border-white/[0.07] px-4 py-2.5">
          {dashboard.alerts.slice(0, 8).map((a) => (
            <span
              key={a.id}
              className={cn(
                "inline-flex shrink-0 items-center gap-1.5 rounded-md border px-2 py-1 text-[10px]",
                severityClass(a.severity)
              )}
            >
              {a.severity === "red" ? (
                <AlertTriangle className="h-3 w-3" />
              ) : a.severity === "green" ? (
                <Gift className="h-3 w-3" />
              ) : (
                <Clock className="h-3 w-3" />
              )}
              {a.message}
            </span>
          ))}
        </div>
      )}

      {/* Tabs */}
      <div className="flex flex-wrap gap-1.5 border-t border-white/[0.07] px-4 py-3">
        {TABS.map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[11px] font-medium transition-colors",
                tab === t.id
                  ? "border-[#0a8cff]/40 bg-[#0a8cff]/20 text-[#7cc4ff]"
                  : "border-white/10 bg-white/[0.03] text-white/55 hover:text-white"
              )}
            >
              <Icon className="h-3.5 w-3.5" /> {t.label}
            </button>
          );
        })}
      </div>

      <div className="space-y-3 border-t border-white/[0.07] p-4">
        {/* ---------------------------------------------------------- */}
        {tab === "attendance" && (
          <>
            <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
              {dashboard.rows.map((r) => (
                <div key={r.id} className="rounded-lg border border-white/10 bg-white/[0.02] p-3">
                  <div className="flex items-center justify-between">
                    <p className="text-[13px] font-semibold text-white">{r.name}</p>
                    <span className={cn("text-[10px] font-semibold uppercase", statusColor(r.todayStatus))}>
                      {r.todayStatus.replace("_", " ")}
                    </span>
                  </div>
                  <p className="mt-0.5 text-[10.5px] text-white/45">
                    {r.employeeId ?? "No ID"} · {r.shift.replace("_", " ")} · Week off: {r.weeklyOff.join(", ") || "Sunday"}
                  </p>
                  <div className="mt-2 grid grid-cols-4 gap-1 text-center text-[10px]">
                    <div className="rounded bg-white/[0.03] px-1 py-1">
                      <p className="font-bold text-white tabular-nums">{r.presentDays}</p>
                      <p className="text-white/35">Present</p>
                    </div>
                    <div className="rounded bg-white/[0.03] px-1 py-1">
                      <p className="font-bold text-rose-300 tabular-nums">{r.absentDays}</p>
                      <p className="text-white/35">Absent</p>
                    </div>
                    <div className="rounded bg-white/[0.03] px-1 py-1">
                      <p className="font-bold text-amber-300 tabular-nums">{r.lateCount}</p>
                      <p className="text-white/35">Late</p>
                    </div>
                    <div className="rounded bg-white/[0.03] px-1 py-1">
                      <p className="font-bold text-[#7cc4ff] tabular-nums">{r.hoursThisMonth}h</p>
                      <p className="text-white/35">Hours</p>
                    </div>
                  </div>
                </div>
              ))}
            </div>

            {canManage && (
              <SectionCard title="Manual attendance entry / correction" hint="Editing an existing day requires a reason; it is audit-logged.">
                <div className="grid gap-2 sm:grid-cols-3 lg:grid-cols-6">
                  <select value={attStaff} onChange={(e) => setAttStaff(e.target.value)} className={SELECT_CLASS} aria-label="Staff">
                    <option value="">Staff…</option>
                    {dashboard.rows.map((r) => (
                      <option key={r.id} value={r.id}>{r.name}</option>
                    ))}
                  </select>
                  <Input type="date" value={attDate} onChange={(e) => setAttDate(e.target.value)} aria-label="Date" />
                  <select value={attStatus} onChange={(e) => setAttStatus(e.target.value)} className={SELECT_CLASS} aria-label="Status">
                    {["present", "late", "absent", "leave", "half_day", "week_off", "holiday"].map((s) => (
                      <option key={s} value={s}>{s.replace("_", " ")}</option>
                    ))}
                  </select>
                  <Input type="time" value={attIn} onChange={(e) => setAttIn(e.target.value)} aria-label="Check in" />
                  <Input type="time" value={attOut} onChange={(e) => setAttOut(e.target.value)} aria-label="Check out" />
                  <Input placeholder="Reason (required for edits)" value={attReason} onChange={(e) => setAttReason(e.target.value)} />
                </div>
                <Button
                  size="sm"
                  className="mt-2"
                  disabled={busy === "att" || !attStaff || !attDate}
                  onClick={() =>
                    run(
                      "att",
                      () =>
                        markAttendanceAction({
                          staffId: attStaff,
                          workDate: attDate,
                          status: attStatus as "present",
                          inAt: attIn ? `${attDate}T${attIn}:00+05:30` : undefined,
                          outAt: attOut ? `${attDate}T${attOut}:00+05:30` : undefined,
                          editReason: attReason || undefined,
                        }),
                      "Attendance saved ✓"
                    )
                  }
                >
                  {busy === "att" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <CheckCircle2 className="h-3.5 w-3.5" />}
                  Save attendance
                </Button>
              </SectionCard>
            )}
          </>
        )}

        {/* ---------------------------------------------------------- */}
        {tab === "payroll" && (
          <>
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
              <div className="rounded-lg border border-white/10 bg-white/[0.02] p-3">
                <p className="text-[10px] uppercase tracking-wider text-white/40">Monthly payroll</p>
                <p className="mt-1 text-lg font-bold text-emerald-400 tabular-nums">{money(dashboard.stats.monthlyPayroll)}</p>
              </div>
              <div className="rounded-lg border border-white/10 bg-white/[0.02] p-3">
                <p className="text-[10px] uppercase tracking-wider text-white/40">Pending salary</p>
                <p className="mt-1 text-lg font-bold text-amber-300 tabular-nums">{money(dashboard.stats.pendingSalary)}</p>
              </div>
              <div className="rounded-lg border border-white/10 bg-white/[0.02] p-3">
                <p className="text-[10px] uppercase tracking-wider text-white/40">Payslips ({dashboard.month})</p>
                <p className="mt-1 text-lg font-bold text-white tabular-nums">
                  {dashboard.payslips.filter((p) => p.month === dashboard.month).length}
                </p>
              </div>
              <div className="rounded-lg border border-white/10 bg-white/[0.02] p-3">
                <p className="text-[10px] uppercase tracking-wider text-white/40">Advance outstanding</p>
                <p className="mt-1 text-lg font-bold text-[#7cc4ff] tabular-nums">
                  {money(dashboard.advances.reduce((a, b) => a + b.balance, 0))}
                </p>
              </div>
            </div>

            {isOwner && (
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  size="sm"
                  disabled={busy === "run"}
                  onClick={() => run("run", () => runPayrollAction(dashboard.month), "Payroll calculated ✓")}
                >
                  {busy === "run" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Banknote className="h-3.5 w-3.5" />}
                  Run payroll for {dashboard.month}
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={busy === "lock"}
                  onClick={() => run("lock", () => lockPayrollAction(dashboard.month), "Payroll locked ✓")}
                >
                  <ShieldCheck className="h-3.5 w-3.5" /> Lock month
                </Button>
                <p className="text-[10.5px] text-white/40">
                  Locked payslips cannot be edited. Payments are recorded in Payouts.
                </p>
              </div>
            )}

            <div className="overflow-x-auto rounded-lg border border-white/10">
              <table className="w-full min-w-[900px] text-left text-[11.5px]">
                <thead className="border-b border-white/10 text-[9.5px] uppercase tracking-wider text-white/40">
                  <tr>
                    <th className="px-3 py-2">Staff</th>
                    <th className="px-2 py-2">Month</th>
                    <th className="px-2 py-2 text-right">Base</th>
                    <th className="px-2 py-2 text-right">OT</th>
                    <th className="px-2 py-2 text-right">PT</th>
                    <th className="px-2 py-2 text-right">Comm.</th>
                    <th className="px-2 py-2 text-right">Deductions</th>
                    <th className="px-2 py-2 text-right">Net</th>
                    <th className="px-2 py-2 text-right">Paid</th>
                    <th className="px-2 py-2">Status</th>
                    <th className="px-2 py-2" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.06]">
                  {dashboard.payslips.length === 0 ? (
                    <tr>
                      <td colSpan={11} className="px-3 py-6 text-center text-white/30">
                        No payslips yet. Run payroll to generate them.
                      </td>
                    </tr>
                  ) : (
                    dashboard.payslips.slice(0, 40).map((p) => (
                      <PayslipTableRow
                        key={p.id}
                        p={p}
                        isOwner={isOwner}
                        payingId={payingId}
                        busy={busy}
                        payAmount={payAmount}
                        setPayAmount={setPayAmount}
                        payMode={payMode}
                        setPayMode={setPayMode}
                        payRef={payRef}
                        setPayRef={setPayRef}
                        onStartPay={() => {
                          setPayingId(p.id);
                          setPayAmount(String(Math.max(0, p.net - p.paidAmount)));
                          setPayMode("bank");
                          setPayRef("");
                        }}
                        onCancelPay={() => setPayingId(null)}
                        onPay={() =>
                          run(
                            `pay-${p.id}`,
                            () =>
                              recordSalaryPaymentAction({
                                payslipId: p.id,
                                amount: Number(payAmount),
                                mode: payMode,
                                reference: payRef || undefined,
                                paidOn: new Date().toISOString().slice(0, 10),
                              }),
                            "Payment recorded ✓"
                          )
                        }
                      />
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </>
        )}

        {/* ---------------------------------------------------------- */}
        {tab === "payouts" && (
          <>
            <div className="overflow-x-auto rounded-lg border border-white/10">
              <table className="w-full min-w-[640px] text-left text-[11.5px]">
                <thead className="border-b border-white/10 text-[9.5px] uppercase tracking-wider text-white/40">
                  <tr>
                    <th className="px-3 py-2">Staff</th>
                    <th className="px-2 py-2">Advance given</th>
                    <th className="px-2 py-2 text-right">Amount</th>
                    <th className="px-2 py-2 text-right">Recovered</th>
                    <th className="px-2 py-2 text-right">Balance</th>
                    <th className="px-2 py-2 text-right">Monthly recovery</th>
                    <th className="px-2 py-2" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.06]">
                  {dashboard.advances.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="px-3 py-6 text-center text-white/30">
                        No open advances.
                      </td>
                    </tr>
                  ) : (
                    dashboard.advances.map((a) => (
                      <tr key={a.id}>
                        <td className="px-3 py-2 font-medium text-white">{a.staffName}</td>
                        <td className="px-2 py-2 text-white/55">{a.givenOn}</td>
                        <td className="px-2 py-2 text-right tabular-nums text-white">{money(a.amount)}</td>
                        <td className="px-2 py-2 text-right tabular-nums text-emerald-300">{money(a.recovered)}</td>
                        <td className="px-2 py-2 text-right tabular-nums text-amber-300">{money(a.balance)}</td>
                        <td className="px-2 py-2 text-right tabular-nums text-white/60">{money(a.monthlyRecovery)}</td>
                        <td className="px-2 py-2 text-right">
                          {isOwner && (
                            <button
                              type="button"
                              disabled={busy === `rec-${a.id}`}
                              onClick={() =>
                                run(
                                  `rec-${a.id}`,
                                  () => recoverAdvanceAction(a.id, Math.min(a.balance, a.monthlyRecovery || a.balance)),
                                  "Advance recovered ✓"
                                )
                              }
                              className="rounded border border-emerald-400/30 px-2 py-1 text-[10px] font-semibold text-emerald-300 hover:bg-emerald-400/10 disabled:opacity-50"
                            >
                              Recover {money(Math.min(a.balance, a.monthlyRecovery || a.balance))}
                            </button>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            <div className="grid gap-2.5 lg:grid-cols-2">
              {isOwner && (
                <SectionCard title="Record advance" hint="Recovery is deducted from salary when the payslip is paid.">
                  <div className="grid gap-2 sm:grid-cols-2">
                    <select value={advStaff} onChange={(e) => setAdvStaff(e.target.value)} className={SELECT_CLASS} aria-label="Staff">
                      <option value="">Staff…</option>
                      {dashboard.rows.map((r) => (
                        <option key={r.id} value={r.id}>{r.name}</option>
                      ))}
                    </select>
                    <Input placeholder="Amount ₹" inputMode="numeric" value={advAmount} onChange={(e) => setAdvAmount(e.target.value)} />
                    <Input type="date" value={advDate} onChange={(e) => setAdvDate(e.target.value)} aria-label="Given on" />
                    <Input placeholder="Monthly recovery ₹" inputMode="numeric" value={advRecovery} onChange={(e) => setAdvRecovery(e.target.value)} />
                  </div>
                  <Button
                    size="sm"
                    className="mt-2"
                    disabled={busy === "adv" || !advStaff || !advAmount || !advDate}
                    onClick={() =>
                      run(
                        "adv",
                        () =>
                          recordAdvanceAction({
                            staffId: advStaff,
                            amount: Number(advAmount),
                            givenOn: advDate,
                            monthlyRecovery: advRecovery ? Number(advRecovery) : 0,
                          }),
                        "Advance recorded ✓"
                      )
                    }
                  >
                    <Wallet className="h-3.5 w-3.5" /> Save advance
                  </Button>
                </SectionCard>
              )}

              {isOwner && (
                <SectionCard title="Add commission entry" hint="Manual bonus / adjustment for a staff member.">
                  <div className="grid gap-2 sm:grid-cols-2">
                    <select value={commStaff} onChange={(e) => setCommStaff(e.target.value)} className={SELECT_CLASS} aria-label="Staff">
                      <option value="">Staff…</option>
                      {dashboard.rows.map((r) => (
                        <option key={r.id} value={r.id}>{r.name}</option>
                      ))}
                    </select>
                    <Input placeholder="Amount ₹" inputMode="numeric" value={commAmount} onChange={(e) => setCommAmount(e.target.value)} />
                    <Input type="month" value={commMonth} onChange={(e) => setCommMonth(e.target.value)} aria-label="Month" />
                  </div>
                  <Button
                    size="sm"
                    className="mt-2"
                    disabled={busy === "comm" || !commStaff || !commAmount}
                    onClick={() =>
                      run(
                        "comm",
                        () =>
                          addCommissionAction({
                            staffId: commStaff,
                            amount: Number(commAmount),
                            month: commMonth,
                          }),
                        "Commission saved ✓"
                      )
                    }
                  >
                    <BadgeIndianRupee className="h-3.5 w-3.5" /> Save commission
                  </Button>
                </SectionCard>
              )}
            </div>
          </>
        )}

        {/* ---------------------------------------------------------- */}
        {tab === "trainers" && (
          <>
          <div className="grid gap-2.5 sm:grid-cols-2">
            {dashboard.commissions.length === 0 ? (
              <p className="text-xs text-white/45">No trainer or store commissions this month.</p>
            ) : (
              dashboard.commissions.map((c) => {
                const row = dashboard.rows.find((r) => r.id === c.staffId);
                return (
                  <div key={c.staffId} className="rounded-lg border border-white/10 bg-white/[0.02] p-3">
                    <div className="flex items-center justify-between">
                      <p className="text-[13px] font-semibold text-white">{c.staffName}</p>
                      <span className="text-[10px] text-[#7cc4ff]">{row?.preset ?? "staff"}</span>
                    </div>
                    <p className="mt-0.5 text-[10.5px] text-white/45">
                      {row?.specializations.join(", ") || "General Fitness"} · Capacity {row?.ptMembers ?? 0} / {row?.capacity || "—"}
                    </p>
                    <div className="mt-2 grid grid-cols-2 gap-1 text-center text-[10px] sm:grid-cols-5">
                      <div className="rounded bg-white/[0.03] px-1 py-1">
                        <p className="font-bold text-white tabular-nums">{c.ptSessions}</p>
                        <p className="text-white/35">PT sessions</p>
                      </div>
                      <div className="rounded bg-white/[0.03] px-1 py-1">
                        <p className="font-bold text-emerald-300 tabular-nums">{money(c.ptEarnings)}</p>
                        <p className="text-white/35">PT earned</p>
                      </div>
                      <div className="rounded bg-white/[0.03] px-1 py-1">
                        <p className="font-bold text-amber-300 tabular-nums">{money(c.storeCommission)}</p>
                        <p className="text-white/35">Store comm.</p>
                      </div>
                      <div className="rounded bg-white/[0.03] px-1 py-1">
                        <p className="font-bold text-amber-300 tabular-nums">{c.ratingAvg > 0 ? `${c.ratingAvg.toFixed(1)}★` : "—"}</p>
                        <p className="text-white/35">Rating{c.ratingCount > 0 ? ` (${c.ratingCount})` : ""}</p>
                      </div>
                      <div className="rounded bg-white/[0.03] px-1 py-1">
                        <p className={`font-bold tabular-nums ${c.noShowPct > 15 ? "text-rose-300" : "text-white"}`}>{c.noShowPct}%</p>
                        <p className="text-white/35">No-show</p>
                      </div>
                    </div>
                    <p className="mt-1.5 text-right text-[11px] font-semibold text-[#7cc4ff]">
                      Total {money(c.total)}
                    </p>
                  </div>
                );
              })
            )}
          </div>
          {isOwner && (
            <SectionCard
              title="Reassign trainer members"
              hint="Moves PT packs, members, batches and classes to another trainer (use on leave / exit)."
            >
              <div className="flex flex-wrap gap-2">
                <select value={reassignFrom} onChange={(e) => setReassignFrom(e.target.value)} className={SELECT_CLASS} aria-label="From trainer">
                  <option value="">From trainer…</option>
                  {dashboard.rows.filter((x) => x.preset === "trainer").map((x) => (
                    <option key={x.id} value={x.id}>{x.name}</option>
                  ))}
                </select>
                <select value={reassignTo} onChange={(e) => setReassignTo(e.target.value)} className={SELECT_CLASS} aria-label="To trainer">
                  <option value="">To trainer…</option>
                  {dashboard.rows.filter((x) => x.preset === "trainer" && x.id !== reassignFrom).map((x) => (
                    <option key={x.id} value={x.id}>{x.name}</option>
                  ))}
                </select>
                <Button
                  size="sm"
                  disabled={busy === "reassign" || !reassignFrom || !reassignTo}
                  onClick={() =>
                    run(
                      "reassign",
                      async () => {
                        const res = await reassignTrainerAction({ fromStaffId: reassignFrom, toStaffId: reassignTo });
                        return res.ok
                          ? { ok: true, message: `Reassigned ${res.reassigned ?? 0} PT pack(s) ✓` }
                          : res;
                      },
                      "Members reassigned ✓"
                    )
                  }
                >
                  Reassign
                </Button>
              </div>
            </SectionCard>
          )}
          </>
        )}

        {/* ---------------------------------------------------------- */}
        {tab === "documents" && (
          <>
            <div className="grid gap-2.5 lg:grid-cols-2">
              {dashboard.rows.map((r) => {
                const docs = dashboard.documents.filter((d) => d.staffId === r.id);
                const certs = dashboard.certifications.filter((c) => c.staffId === r.id);
                return (
                  <div key={r.id} className="rounded-lg border border-white/10 bg-white/[0.02] p-3">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-[12.5px] font-semibold text-white">{r.name}</p>
                      {r.phone && canManage && (
                        <a
                          href={`https://wa.me/91${r.phone.replace(/\D/g, "").slice(-10)}?text=${encodeURIComponent(
                            `Hi ${r.name}, please upload your pending staff documents (Aadhaar / PAN / certificates) on the FREAK staff app.`
                          )}`}
                          target="_blank"
                          rel="noreferrer"
                          className="rounded border border-emerald-400/25 px-1.5 py-0.5 text-[9.5px] text-emerald-300 hover:bg-emerald-400/10"
                        >
                          Request docs
                        </a>
                      )}
                    </div>
                    <ul className="mt-1.5 space-y-1 text-[10.5px]">
                      {docs.length === 0 && certs.length === 0 && (
                        <li className="text-amber-300">No documents uploaded</li>
                      )}
                      {docs.map((d) => (
                        <li key={d.id} className="flex items-center justify-between gap-2">
                          <span className="text-white/65">
                            <span className="uppercase text-white/40">{d.docType}</span> · {d.numberMasked ?? "no number"}
                            {d.expiryDate ? ` · exp ${d.expiryDate}` : ""}
                          </span>
                          <span className="flex items-center gap-1.5">
                            {d.fileUrl && (
                              <a href={d.fileUrl} target="_blank" rel="noreferrer" className="text-[#7cc4ff] hover:underline">
                                View
                              </a>
                            )}
                            {isOwner && (
                              <button
                                type="button"
                                onClick={() =>
                                  run(`doc-${d.id}`, () => removeStaffDocumentAction(d.id), "Document removed ✓")
                                }
                                className="text-rose-300 hover:text-rose-200"
                              >
                                ×
                              </button>
                            )}
                          </span>
                        </li>
                      ))}
                      {certs.map((c) => (
                        <li key={c.id} className="flex items-center justify-between gap-2">
                          <span className="text-white/65">
                            <FileCheck2 className="mr-1 inline h-3 w-3 text-emerald-400" />
                            {c.name}
                            {c.expiryDate ? ` · exp ${c.expiryDate}` : ""}
                          </span>
                          {isOwner && (
                            <button
                              type="button"
                              onClick={() =>
                                run(`cert-${c.id}`, () => removeCertificationAction(c.id), "Certification removed ✓")
                              }
                              className="text-rose-300 hover:text-rose-200"
                            >
                              ×
                            </button>
                          )}
                        </li>
                      ))}
                    </ul>
                  </div>
                );
              })}
            </div>

            <div className="grid gap-2.5 lg:grid-cols-2">
              <SectionCard title="Add ID document" hint="Numbers are stored encrypted and shown masked.">
                <div className="grid gap-2 sm:grid-cols-2">
                  <select value={docStaff} onChange={(e) => setDocStaff(e.target.value)} className={SELECT_CLASS} aria-label="Staff">
                    <option value="">Staff…</option>
                    {staffOptions.map((r) => (
                      <option key={r.id} value={r.id}>{r.name}</option>
                    ))}
                  </select>
                  <select value={docType} onChange={(e) => setDocType(e.target.value)} className={SELECT_CLASS} aria-label="Document type">
                    {["aadhaar", "pan", "dl", "certificate", "offer_letter", "other"].map((t) => (
                      <option key={t} value={t}>{t}</option>
                    ))}
                  </select>
                  <Input placeholder="Document number" value={docNumber} onChange={(e) => setDocNumber(e.target.value)} />
                  <Input type="date" value={docExpiry} onChange={(e) => setDocExpiry(e.target.value)} aria-label="Expiry" />
                  <Input className="sm:col-span-2" placeholder="File URL (image / PDF link)" value={docUrl} onChange={(e) => setDocUrl(e.target.value)} />
                </div>
                <Button
                  size="sm"
                  className="mt-2"
                  disabled={busy === "doc" || !docStaff}
                  onClick={() =>
                    run(
                      "doc",
                      () =>
                        addStaffDocumentAction({
                          staffId: docStaff,
                          docType: docType as "aadhaar",
                          number: docNumber || undefined,
                          fileUrl: docUrl || undefined,
                          expiryDate: docExpiry || undefined,
                        }),
                      "Document saved ✓"
                    )
                  }
                >
                  <FolderOpen className="h-3.5 w-3.5" /> Save document
                </Button>
              </SectionCard>

              <SectionCard title="Add certification" hint="Expiry alerts appear 30 days before the date.">
                <div className="grid gap-2 sm:grid-cols-2">
                  <select value={certStaff} onChange={(e) => setCertStaff(e.target.value)} className={SELECT_CLASS} aria-label="Staff">
                    <option value="">Staff…</option>
                    {dashboard.rows.map((r) => (
                      <option key={r.id} value={r.id}>{r.name}</option>
                    ))}
                  </select>
                  <Input placeholder="Certification name" value={certName} onChange={(e) => setCertName(e.target.value)} />
                  <Input placeholder="Issuing body" value={certIssuer} onChange={(e) => setCertIssuer(e.target.value)} />
                  <Input type="date" value={certExpiry} onChange={(e) => setCertExpiry(e.target.value)} aria-label="Expiry" />
                  <Input className="sm:col-span-2" placeholder="Certificate file URL" value={certUrl} onChange={(e) => setCertUrl(e.target.value)} />
                </div>
                <Button
                  size="sm"
                  className="mt-2"
                  disabled={busy === "cert" || !certStaff || certName.trim().length < 2}
                  onClick={() =>
                    run(
                      "cert",
                      () =>
                        addCertificationAction({
                          staffId: certStaff,
                          name: certName,
                          issuer: certIssuer || undefined,
                          expiryDate: certExpiry || undefined,
                          fileUrl: certUrl || undefined,
                        }),
                      "Certification saved ✓"
                    )
                  }
                >
                  <FileCheck2 className="h-3.5 w-3.5" /> Save certification
                </Button>
              </SectionCard>
            </div>
          </>
        )}

        {/* ---------------------------------------------------------- */}
        {tab === "permissions" && (
          <div className="space-y-3">
            {dashboard.rows.map((r) => {
              const perms = permDraft[r.id] ?? [];
              const isSelf = myStaffId === r.id;
              const dirty =
                perms.length !== r.permissions.length || perms.some((p) => !r.permissions.includes(p));
              return (
                <div key={r.id} className="rounded-lg border border-white/10 bg-white/[0.02] p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="text-[12.5px] font-semibold text-white">{r.name}</p>
                      <p className="text-[10px] capitalize text-white/40">
                        {r.preset} · {r.accessLevel.replace("_", " ")} · max store discount {r.storeDiscountLimit}%
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      {isSelf && (
                        <span className="rounded border border-amber-400/30 px-2 py-0.5 text-[9.5px] text-amber-200">
                          You cannot change your own permissions
                        </span>
                      )}
                      {isOwner && (
                        <Button
                          size="sm"
                          disabled={isSelf || !dirty || busy === `perm-${r.id}`}
                          onClick={() =>
                            run(
                              `perm-${r.id}`,
                              () => updateStaffPermissionsAction(r.id, perms),
                              "Permissions updated ✓"
                            )
                          }
                        >
                          Save
                        </Button>
                      )}
                    </div>
                  </div>
                  <div className="mt-2 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                    {PERMISSION_GROUPS.map((group) => (
                      <div key={group.label} className="rounded border border-white/[0.07] p-2">
                        <p className="mb-1 text-[9.5px] font-semibold uppercase tracking-wider text-white/35">
                          {group.label}
                        </p>
                        <div className="space-y-0.5">
                          {group.perms.map((perm) => (
                            <label key={perm} className="flex cursor-pointer items-center gap-1.5 text-[10px] text-white/60">
                              <input
                                type="checkbox"
                                checked={perms.includes(perm)}
                                disabled={!isOwner || isSelf}
                                onChange={() => togglePerm(r.id, perm)}
                                className="h-3 w-3 accent-[#0a8cff]"
                              />
                              {perm}
                            </label>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* ---------------------------------------------------------- */}
        {tab === "leaves" && (
          <>
            {dashboard.leaveTypes.length === 0 ? (
              <div className="rounded-lg border border-amber-400/30 bg-amber-400/10 p-3 text-[11.5px] text-amber-200">
                No leave types configured yet.
                {canManage && (
                  <Button
                    size="sm"
                    variant="outline"
                    className="ml-2"
                    disabled={busy === "leavetypes"}
                    onClick={() =>
                      run("leavetypes", () => ensureLeaveTypesAction(), "Default leave types created ✓")
                    }
                  >
                    Create default leave types
                  </Button>
                )}
              </div>
            ) : (
              <>
                <div className="overflow-x-auto rounded-lg border border-white/10">
                  <table className="w-full min-w-[720px] text-left text-[11.5px]">
                    <thead className="border-b border-white/10 text-[9.5px] uppercase tracking-wider text-white/40">
                      <tr>
                        <th className="px-3 py-2">Staff</th>
                        <th className="px-2 py-2">Type</th>
                        <th className="px-2 py-2">Dates</th>
                        <th className="px-2 py-2 text-right">Days</th>
                        <th className="px-2 py-2">Status</th>
                        <th className="px-2 py-2">Replacement</th>
                        <th className="px-2 py-2" />
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/[0.06]">
                      {dashboard.leaves.length === 0 ? (
                        <tr>
                          <td colSpan={7} className="px-3 py-6 text-center text-white/30">
                            No leave requests yet.
                          </td>
                        </tr>
                      ) : (
                        dashboard.leaves.slice(0, 30).map((l) => (
                          <LeaveTableRow
                            key={l.id}
                            l={l}
                            staffOptions={dashboard.rows}
                            canManage={canManage}
                            replacement={replacementFor[l.id] ?? ""}
                            setReplacement={(v) => setReplacementFor((prev) => ({ ...prev, [l.id]: v }))}
                            busy={busy}
                            onDecide={(decision) =>
                              run(
                                `leave-${l.id}`,
                                () =>
                                  decideLeaveAction({
                                    leaveId: l.id,
                                    decision,
                                    replacementStaffId: replacementFor[l.id] || undefined,
                                  }),
                                `Leave ${decision} ✓`
                              )
                            }
                          />
                        ))
                      )}
                    </tbody>
                  </table>
                </div>

                <SectionCard title="Request leave" hint="Staff can apply from the staff app; owners can apply for anyone.">
                  <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-5">
                    <select value={leaveStaff} onChange={(e) => setLeaveStaff(e.target.value)} className={SELECT_CLASS} aria-label="Staff">
                      <option value="">Staff…</option>
                      {staffOptions.map((r) => (
                        <option key={r.id} value={r.id}>{r.name}</option>
                      ))}
                    </select>
                    <select value={leaveType} onChange={(e) => setLeaveType(e.target.value)} className={SELECT_CLASS} aria-label="Leave type">
                      <option value="">Leave type…</option>
                      {dashboard.leaveTypes.map((t) => (
                        <option key={t.id} value={t.id}>{t.name} ({t.paid ? "paid" : "unpaid"})</option>
                      ))}
                    </select>
                    <Input type="date" value={leaveFrom} onChange={(e) => setLeaveFrom(e.target.value)} aria-label="From" />
                    <Input type="date" value={leaveTo} onChange={(e) => setLeaveTo(e.target.value)} aria-label="To" />
                    <Input placeholder="Reason" value={leaveReason} onChange={(e) => setLeaveReason(e.target.value)} />
                  </div>
                  <Button
                    size="sm"
                    className="mt-2"
                    disabled={busy === "leave" || !leaveStaff || !leaveType || !leaveFrom || !leaveTo}
                    onClick={() =>
                      run(
                        "leave",
                        () =>
                          requestLeaveAction({
                            staffId: leaveStaff,
                            typeId: leaveType,
                            fromDate: leaveFrom,
                            toDate: leaveTo,
                            reason: leaveReason || undefined,
                          }),
                        "Leave request submitted ✓"
                      )
                    }
                  >
                    <CalendarDays className="h-3.5 w-3.5" /> Submit leave request
                  </Button>
                </SectionCard>
              </>
            )}
          </>
        )}

        {/* ---------------------------------------------------------- */}
        {tab === "roster" && (
          <>
            <div className="overflow-x-auto rounded-lg border border-white/10">
              <table className="w-full min-w-[860px] text-left text-[11px]">
                <thead className="border-b border-white/10 text-[9.5px] uppercase tracking-wider text-white/40">
                  <tr>
                    <th className="px-3 py-2">Staff</th>
                    {weekDates.map((d) => (
                      <th key={d} className="px-1.5 py-2 text-center">
                        {d.slice(8)} <span className="text-white/25">{new Date(`${d}T00:00:00Z`).toLocaleDateString("en-IN", { weekday: "short", timeZone: "UTC" })}</span>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.06]">
                  {dashboard.rows.map((r) => (
                    <tr key={r.id}>
                      <td className="px-3 py-2 font-medium text-white">{r.name}</td>
                      {weekDates.map((d) => {
                        const entry = dashboard.roster.find((x) => x.staffId === r.id && x.workDate === d);
                        return (
                          <td key={d} className="px-1 py-1.5">
                            <select
                              value={entry?.shiftId ?? ""}
                              disabled={!canManage || busy === `ros-${r.id}-${d}`}
                              onChange={(e) =>
                                run(
                                  `ros-${r.id}-${d}`,
                                  () =>
                                    saveRosterAction({
                                      staffId: r.id,
                                      workDate: d,
                                      shiftId: e.target.value || null,
                                    }),
                                  "Roster saved ✓"
                                )
                              }
                              className="h-7 w-full rounded border border-white/10 bg-[#0d131c] px-1 text-[10px] text-white/75"
                              aria-label={`${r.name} ${d}`}
                            >
                              <option value="">Off</option>
                              {dashboard.shifts.map((s) => (
                                <option key={s.id} value={s.id}>{s.name}</option>
                              ))}
                            </select>
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="grid gap-2.5 lg:grid-cols-2">
              <SectionCard title="Shifts" hint="Morning / evening / full day presets.">
                <ul className="space-y-1 text-[11px]">
                  {dashboard.shifts.length === 0 && <li className="text-white/35">No shifts created.</li>}
                  {dashboard.shifts.map((s) => (
                    <li key={s.id} className="flex items-center justify-between rounded border border-white/[0.07] px-2 py-1.5">
                      <span className="font-medium text-white">{s.name}</span>
                      <span className="text-white/45 tabular-nums">{s.startTime} – {s.endTime} · grace {s.graceMinutes}m</span>
                    </li>
                  ))}
                </ul>
              </SectionCard>

              {canManage && (
                <SectionCard title="Create shift">
                  <div className="grid gap-2 sm:grid-cols-4">
                    <Input placeholder="Name" value={shiftName} onChange={(e) => setShiftName(e.target.value)} />
                    <Input type="time" value={shiftStart} onChange={(e) => setShiftStart(e.target.value)} aria-label="Start" />
                    <Input type="time" value={shiftEnd} onChange={(e) => setShiftEnd(e.target.value)} aria-label="End" />
                    <Button
                      size="sm"
                      disabled={busy === "shift" || !shiftName.trim()}
                      onClick={() =>
                        run(
                          "shift",
                          () => createShiftAction({ name: shiftName, startTime: shiftStart, endTime: shiftEnd }),
                          "Shift created ✓"
                        )
                      }
                    >
                      Add
                    </Button>
                  </div>
                </SectionCard>
              )}
            </div>
          </>
        )}

        {/* ---------------------------------------------------------- */}
        {tab === "hr" && (
          <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
            <div className="rounded-lg border border-white/10 bg-white/[0.02] p-3">
              <h4 className="flex items-center gap-1.5 text-[11.5px] font-semibold text-white">
                <Gift className="h-3.5 w-3.5 text-pink-300" /> Birthdays & anniversaries
              </h4>
              <ul className="mt-2 space-y-1 text-[11px]">
                {dashboard.birthdays.length === 0 && <li className="text-white/35">Nothing this week.</li>}
                {dashboard.birthdays.map((b) => (
                  <li key={`${b.staffId}-${b.type}`} className="flex items-center justify-between">
                    <span className="text-white/70">{b.name}</span>
                    <span className="text-white/40">
                      {b.type === "birthday" ? "🎂" : "🏁"} {b.daysAway === 0 ? "today" : `in ${b.daysAway}d`}
                    </span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="rounded-lg border border-white/10 bg-white/[0.02] p-3">
              <h4 className="flex items-center gap-1.5 text-[11.5px] font-semibold text-white">
                <UserRound className="h-3.5 w-3.5 text-[#7cc4ff]" /> Probation / contract endings
              </h4>
              <ul className="mt-2 space-y-1 text-[11px]">
                {dashboard.rows.filter((r) => r.probationEnd).length === 0 && (
                  <li className="text-white/35">No probation dates set.</li>
                )}
                {dashboard.rows
                  .filter((r) => r.probationEnd)
                  .map((r) => (
                    <li key={r.id} className="flex items-center justify-between">
                      <span className="text-white/70">{r.name}</span>
                      <span className="text-white/40">{r.probationEnd}</span>
                    </li>
                  ))}
              </ul>
            </div>

            <div className="rounded-lg border border-white/10 bg-white/[0.02] p-3">
              <h4 className="flex items-center gap-1.5 text-[11.5px] font-semibold text-white">
                <AlertTriangle className="h-3.5 w-3.5 text-amber-300" /> All action-needed items
              </h4>
              <ul className="mt-2 max-h-52 space-y-1 overflow-y-auto text-[11px]">
                {dashboard.alerts.length === 0 && <li className="text-white/35">All clear.</li>}
                {dashboard.alerts.map((a) => (
                  <li key={a.id} className="flex items-start gap-1.5">
                    <span
                      className={cn(
                        "mt-1 h-1.5 w-1.5 shrink-0 rounded-full",
                        a.severity === "red" ? "bg-rose-400" : a.severity === "yellow" ? "bg-amber-300" : "bg-emerald-400"
                      )}
                    />
                    <span className="text-white/60">{a.message}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function PayslipTableRow({
  p,
  isOwner,
  payingId,
  busy,
  payAmount,
  setPayAmount,
  payMode,
  setPayMode,
  payRef,
  setPayRef,
  onStartPay,
  onCancelPay,
  onPay,
}: {
  p: PayslipRow;
  isOwner: boolean;
  payingId: string | null;
  busy: string | null;
  payAmount: string;
  setPayAmount: (v: string) => void;
  payMode: "cash" | "upi" | "bank" | "cheque";
  setPayMode: (v: "cash" | "upi" | "bank" | "cheque") => void;
  payRef: string;
  setPayRef: (v: string) => void;
  onStartPay: () => void;
  onCancelPay: () => void;
  onPay: () => void;
}) {
  const due = Math.max(0, p.net - p.paidAmount);
  return (
    <>
      <tr>
        <td className="px-3 py-2 font-medium text-white">{p.staffName}</td>
        <td className="px-2 py-2 text-white/55">{p.month}</td>
        <td className="px-2 py-2 text-right tabular-nums text-white/70">{money(p.baseSalary)}</td>
        <td className="px-2 py-2 text-right tabular-nums text-white/70">{money(p.overtimePay)}</td>
        <td className="px-2 py-2 text-right tabular-nums text-white/70">{money(p.ptEarnings)}</td>
        <td className="px-2 py-2 text-right tabular-nums text-white/70">{money(p.commissionAmount)}</td>
        <td className="px-2 py-2 text-right tabular-nums text-rose-300">{money(p.deductions)}</td>
        <td className="px-2 py-2 text-right font-semibold tabular-nums text-emerald-300">{money(p.net)}</td>
        <td className="px-2 py-2 text-right tabular-nums text-white/60">{money(p.paidAmount)}</td>
        <td className="px-2 py-2">
          <span
            className={cn(
              "rounded border px-1.5 py-0.5 text-[9.5px] font-semibold uppercase",
              p.status === "paid"
                ? "border-emerald-400/30 text-emerald-300"
                : p.status === "partial"
                  ? "border-amber-400/30 text-amber-300"
                  : p.status === "locked"
                    ? "border-[#0a8cff]/30 text-[#7cc4ff]"
                    : "border-white/15 text-white/45"
            )}
          >
            {p.status}
          </span>
        </td>
        <td className="px-2 py-2 text-right">
          <a
            href={`/api/v1/staff/payslips/${p.id}/pdf`}
            target="_blank"
            rel="noreferrer"
            className="mr-1 inline-flex rounded border border-white/15 px-2 py-1 text-[10px] font-semibold text-white/70 hover:bg-white/5"
          >
            PDF
          </a>
          {isOwner && due > 0 && (
            <button
              type="button"
              onClick={onStartPay}
              className="rounded border border-emerald-400/30 px-2 py-1 text-[10px] font-semibold text-emerald-300 hover:bg-emerald-400/10"
            >
              Pay
            </button>
          )}
        </td>
      </tr>
      {payingId === p.id && (
        <tr className="bg-white/[0.02]">
          <td colSpan={11} className="px-3 py-2">
            <div className="flex flex-wrap items-end gap-2">
              <div>
                <Label className="text-[10px]">Amount</Label>
                <Input className="h-8 w-28" value={payAmount} onChange={(e) => setPayAmount(e.target.value)} />
              </div>
              <div>
                <Label className="text-[10px]">Mode</Label>
                <select
                  value={payMode}
                  onChange={(e) => setPayMode(e.target.value as "cash" | "upi" | "bank" | "cheque")}
                  className={SELECT_CLASS}
                >
                  {["cash", "upi", "bank", "cheque"].map((m) => (
                    <option key={m} value={m}>{m}</option>
                  ))}
                </select>
              </div>
              <div>
                <Label className="text-[10px]">Reference / UTR</Label>
                <Input className="h-8 w-40" value={payRef} onChange={(e) => setPayRef(e.target.value)} placeholder="optional" />
              </div>
              <Button size="sm" disabled={busy === `pay-${p.id}`} onClick={onPay}>
                {busy === `pay-${p.id}` ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <CheckCircle2 className="h-3.5 w-3.5" />}
                Record payment
              </Button>
              <Button size="sm" variant="outline" onClick={onCancelPay}>
                Cancel
              </Button>
            </div>
          </td>
        </tr>
      )}
    </>
  );
}

function LeaveTableRow({
  l,
  staffOptions,
  canManage,
  replacement,
  setReplacement,
  busy,
  onDecide,
}: {
  l: LeaveRow;
  staffOptions: StaffDetailRow[];
  canManage: boolean;
  replacement: string;
  setReplacement: (v: string) => void;
  busy: string | null;
  onDecide: (decision: "approved" | "rejected") => void;
}) {
  return (
    <tr>
      <td className="px-3 py-2 font-medium text-white">{l.staffName}</td>
      <td className="px-2 py-2 text-white/60">
        {l.typeName} <span className="text-white/30">({l.paid ? "paid" : "unpaid"})</span>
      </td>
      <td className="px-2 py-2 text-white/55">{l.fromDate} → {l.toDate}</td>
      <td className="px-2 py-2 text-right tabular-nums text-white/70">{l.days}</td>
      <td className="px-2 py-2">
        <span
          className={cn(
            "rounded border px-1.5 py-0.5 text-[9.5px] font-semibold uppercase",
            l.status === "approved"
              ? "border-emerald-400/30 text-emerald-300"
              : l.status === "rejected"
                ? "border-rose-400/30 text-rose-300"
                : "border-amber-400/30 text-amber-300"
          )}
        >
          {l.status}
        </span>
      </td>
      <td className="px-2 py-2">
        {l.status === "pending" && canManage ? (
          <select value={replacement} onChange={(e) => setReplacement(e.target.value)} className="h-7 rounded border border-white/10 bg-[#0d131c] px-1 text-[10px] text-white/70" aria-label="Replacement trainer">
            <option value="">Replacement…</option>
            {staffOptions.filter((s) => s.id !== l.staffId).map((s) => (
              <option key={s.id} value={s.id}>{s.name}</option>
            ))}
          </select>
        ) : (
          <span className="text-white/35">—</span>
        )}
      </td>
      <td className="px-2 py-2 text-right">
        {l.status === "pending" && canManage ? (
          <span className="inline-flex gap-1">
            <button
              type="button"
              disabled={busy === `leave-${l.id}`}
              onClick={() => onDecide("approved")}
              className="rounded border border-emerald-400/30 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-300 hover:bg-emerald-400/10 disabled:opacity-50"
            >
              <CheckCircle2 className="inline h-3 w-3" /> Approve
            </button>
            <button
              type="button"
              disabled={busy === `leave-${l.id}`}
              onClick={() => onDecide("rejected")}
              className="rounded border border-rose-400/30 px-1.5 py-0.5 text-[10px] font-semibold text-rose-300 hover:bg-rose-400/10 disabled:opacity-50"
            >
              <XCircle className="inline h-3 w-3" /> Reject
            </button>
          </span>
        ) : (
          <span className="text-white/35">—</span>
        )}
      </td>
    </tr>
  );
}
