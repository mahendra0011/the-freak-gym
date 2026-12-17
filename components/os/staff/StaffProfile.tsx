"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  Award,
  Banknote,
  CalendarDays,
  CheckCircle2,
  Clock,
  FileText,
  History,
  KeyRound,
  Loader2,
  MessageCircle,
  Phone,
  Plus,
  Star,
  UserRound,
  Wallet,
  XCircle,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { Permission } from "@/lib/auth/permissions";
import type { StaffProfileDetail } from "@/lib/os/staff-hr";
import { PERMISSION_GROUPS } from "@/lib/os/staff-permissions";
import {
  addCertificationAction,
  addCommissionAction,
  addIncrementAction,
  addNoteAction,
  addRatingAction,
  addStaffDocumentAction,
  addWarningAction,
  decideLeaveAction,
  markAttendanceAction,
  recordAdvanceAction,
  recordSalaryPaymentAction,
  recoverAdvanceAction,
  removeCertificationAction,
  removeStaffDocumentAction,
  requestLeaveAction,
  saveStaffEmploymentAction,
  saveStaffPayrollAction,
  saveStaffTrainerAction,
  sendStaffInviteAction,
  updateStaffPermissionsAction,
} from "@/app/actions/staff-hr";
import { cn } from "@/lib/utils";

const SELECT_CLASS =
  "flex h-9 w-full rounded-lg border border-input bg-secondary/60 px-2.5 text-xs text-foreground transition-colors focus:border-primary focus:bg-secondary focus-visible:outline-none";

const TABS = [
  { id: "overview", label: "Overview", icon: UserRound },
  { id: "attendance", label: "Attendance", icon: Clock },
  { id: "payroll", label: "Payroll", icon: Banknote },
  { id: "documents", label: "Documents", icon: FileText },
  { id: "permissions", label: "Permissions", icon: KeyRound },
  { id: "leaves", label: "Leaves", icon: CalendarDays },
  { id: "activity", label: "Activity", icon: History },
  { id: "hr", label: "HR", icon: AlertTriangle },
] as const;

type TabId = (typeof TABS)[number]["id"];

function money(n: number): string {
  return `₹${Math.round(n).toLocaleString("en-IN")}`;
}

function Card({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) {
  return (
    <div className="rounded-lg border border-white/[0.08] bg-white/[0.02] p-3.5">
      <h4 className="text-[12px] font-semibold text-white">{title}</h4>
      {hint && <p className="mt-0.5 text-[10.5px] text-white/40">{hint}</p>}
      <div className="mt-2.5">{children}</div>
    </div>
  );
}

export default function StaffProfile({
  detail,
  isOwner,
  canManage,
  myStaffId,
}: {
  detail: StaffProfileDetail;
  isOwner: boolean;
  canManage: boolean;
  myStaffId: string | null;
}) {
  const router = useRouter();
  const r = detail.row;
  const isSelf = myStaffId === r.id;

  const [tab, setTab] = useState<TabId>("overview");
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // payroll settings
  const [salaryType, setSalaryType] = useState(detail.payroll.salaryType);
  const [monthlySalary, setMonthlySalary] = useState(String(detail.payroll.monthlySalary));
  const [perSession, setPerSession] = useState(String(detail.payroll.perSessionRate));
  const [commPct, setCommPct] = useState(String(detail.payroll.commissionPercent));
  const [prodCommPct, setProdCommPct] = useState(String(detail.payroll.productCommissionPercent));
  const [overtimeRate, setOvertimeRate] = useState(String(detail.payroll.overtimeRate));
  const [lateDeduction, setLateDeduction] = useState(String(detail.payroll.lateDeductionPerHour));
  const [paymentMode, setPaymentMode] = useState<"bank" | "upi" | "cash">(
    detail.payroll.paymentMode as "bank" | "upi" | "cash"
  );
  const [bankAccount, setBankAccount] = useState("");
  const [ifsc, setIfsc] = useState(detail.payroll.ifsc ?? "");
  const [upiId, setUpiId] = useState(detail.payroll.upiId ?? "");
  const [canViewRevenue, setCanViewRevenue] = useState(detail.payroll.canViewRevenue);

  // employment
  const [joiningDate, setJoiningDate] = useState(r.joiningDate ?? "");
  const [employmentType, setEmploymentType] = useState(r.employmentType);
  const [probationEnd, setProbationEnd] = useState(r.probationEnd ?? "");
  const [weeklyOff, setWeeklyOff] = useState(r.weeklyOff.join(", "));

  // trainer
  const [specializations, setSpecializations] = useState(detail.trainer.specializations.join(", "));
  const [experienceYears, setExperienceYears] = useState(String(detail.trainer.experienceYears));
  const [capacity, setCapacity] = useState(String(detail.trainer.capacity));
  const [bio, setBio] = useState(detail.trainer.bio ?? "");
  const [showOnApp, setShowOnApp] = useState(detail.trainer.showOnApp);

  // permissions
  const [permDraft, setPermDraft] = useState<string[]>([...r.permissions]);

  // documents
  const [docType, setDocType] = useState("aadhaar");
  const [docNumber, setDocNumber] = useState("");
  const [docUrl, setDocUrl] = useState("");
  const [docExpiry, setDocExpiry] = useState("");
  const [certName, setCertName] = useState("");
  const [certIssuer, setCertIssuer] = useState("");
  const [certExpiry, setCertExpiry] = useState("");
  const [certUrl, setCertUrl] = useState("");

  // leave
  const [leaveType, setLeaveType] = useState(detail.leaveBalances[0]?.typeId ?? "");
  const [leaveFrom, setLeaveFrom] = useState("");
  const [leaveTo, setLeaveTo] = useState("");
  const [leaveReason, setLeaveReason] = useState("");

  // attendance edit
  const [attDate, setAttDate] = useState("");
  const [attStatus, setAttStatus] = useState("present");
  const [attReason, setAttReason] = useState("");

  // money
  const [incSalary, setIncSalary] = useState("");
  const [incDate, setIncDate] = useState("");
  const [incReason, setIncReason] = useState("");
  const [advAmount, setAdvAmount] = useState("");
  const [advDate, setAdvDate] = useState("");
  const [advRecovery, setAdvRecovery] = useState("");
  const [commAmount, setCommAmount] = useState("");
  const [commMonth, setCommMonth] = useState(new Date().toISOString().slice(0, 7));
  const [payingId, setPayingId] = useState<string | null>(null);
  const [payAmount, setPayAmount] = useState("");
  const [payMode, setPayMode] = useState<"cash" | "upi" | "bank" | "cheque">("bank");
  const [payRef, setPayRef] = useState("");

  // HR
  const [warningNote, setWarningNote] = useState("");
  const [warningSeverity, setWarningSeverity] = useState<"info" | "warning" | "serious">("warning");
  const [noteText, setNoteText] = useState("");
  const [rating, setRating] = useState("5");
  const [ratingComment, setRatingComment] = useState("");

  const run = async (
    key: string,
    fn: () => Promise<{ ok: boolean; error?: string; message?: string; devCode?: string }>,
    okMsg: string
  ) => {
    setBusy(key);
    setError(null);
    setNotice(null);
    try {
      const res = await fn();
      if (res.ok) {
        setNotice(res.devCode ? `${res.message ?? okMsg} (dev OTP: ${res.devCode})` : res.message ?? okMsg);
        router.refresh();
      } else setError(res.error ?? "Something went wrong");
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="mx-auto max-w-6xl">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3 rounded-xl border border-white/[0.08] bg-[#0a0e13] p-4">
        <div className="flex items-center gap-3">
          <span className="flex h-12 w-12 items-center justify-center rounded-full border border-[#0a8cff]/30 bg-[#0a8cff]/10 text-sm font-bold text-[#7cc4ff]">
            {r.name.split(" ").map((p) => p[0]).slice(0, 2).join("").toUpperCase()}
          </span>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-[18px] font-semibold text-white">{r.name}</h1>
              <span className="rounded border border-[#0a8cff]/25 bg-[#0a8cff]/10 px-1.5 py-0.5 text-[9.5px] font-semibold uppercase text-[#7cc4ff]">
                {r.preset}
              </span>
              <span
                className={cn(
                  "rounded border px-1.5 py-0.5 text-[9.5px] font-semibold uppercase",
                  r.isActive
                    ? "border-emerald-400/30 bg-emerald-400/10 text-emerald-300"
                    : "border-rose-400/30 bg-rose-400/10 text-rose-300"
                )}
              >
                {r.isActive ? "Active" : "Inactive"}
              </span>
            </div>
            <p className="mt-0.5 text-[11px] text-white/45">
              {r.employeeId ?? "No employee ID"} · {r.phone ? `+91 ${r.phone}` : "No phone"}
              {r.email ? ` · ${r.email}` : ""}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {r.phone && (
            <>
              <a
                href={`tel:+91${r.phone.replace(/\D/g, "").slice(-10)}`}
                className="inline-flex items-center gap-1 rounded-md border border-white/10 px-2 py-1 text-[11px] text-white/70 hover:text-white"
              >
                <Phone className="h-3 w-3 text-[#0a8cff]" /> Call
              </a>
              <a
                href={`https://wa.me/91${r.phone.replace(/\D/g, "").slice(-10)}`}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 rounded-md border border-emerald-500/25 px-2 py-1 text-[11px] text-emerald-300 hover:bg-emerald-500/10"
              >
                <MessageCircle className="h-3 w-3" /> WhatsApp
              </a>
            </>
          )}
          {canManage && (
            <Button
              size="sm"
              variant="outline"
              disabled={busy === "invite"}
              onClick={() => run("invite", () => sendStaffInviteAction(r.id), "Login invite sent ✓")}
            >
              {busy === "invite" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <KeyRound className="h-3.5 w-3.5" />}
              Send login invite
            </Button>
          )}
        </div>
      </div>

      {(error || notice) && (
        <div className="mt-3 space-y-2">
          {error && <p className="rounded-lg border border-[#ff4d4d]/30 bg-[#ff4d4d]/10 px-3 py-2 text-[11px] text-[#ff8a8a]">{error}</p>}
          {notice && <p className="rounded-lg border border-[#00e676]/25 bg-[#00e676]/10 px-3 py-2 text-[11px] text-[#7dffb8]">{notice}</p>}
        </div>
      )}

      {/* Tabs */}
      <div className="mt-3 flex flex-wrap gap-1.5">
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

      <div className="mt-3 space-y-3 pb-10">
        {/* OVERVIEW ------------------------------------------------- */}
        {tab === "overview" && (
          <div className="grid gap-3 lg:grid-cols-3">
            <Card title="Today" hint="Live attendance state">
              <p className="text-lg font-semibold uppercase text-[#7cc4ff]">{r.todayStatus.replace("_", " ")}</p>
              <p className="mt-1 text-[11px] text-white/45">
                Shift: {r.shift.replace("_", " ")} · Week off: {r.weeklyOff.join(", ") || "Sunday"}
              </p>
              <p className="mt-2 text-[11px] text-white/60">
                This month: {r.presentDays} present · {r.absentDays} absent · {r.lateCount} late · {r.hoursThisMonth}h
              </p>
            </Card>

            <Card title="Employment" hint="Owner can edit these">
              <div className="grid gap-2 sm:grid-cols-2">
                <div>
                  <Label className="text-[10px]">Joining date</Label>
                  <Input type="date" className="h-8" value={joiningDate} onChange={(e) => setJoiningDate(e.target.value)} disabled={!isOwner} />
                </div>
                <div>
                  <Label className="text-[10px]">Employment type</Label>
                  <select value={employmentType} onChange={(e) => setEmploymentType(e.target.value)} disabled={!isOwner} className={SELECT_CLASS}>
                    {["full_time", "part_time", "contract", "freelance"].map((t) => (
                      <option key={t} value={t}>{t.replace("_", " ")}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <Label className="text-[10px]">Probation end</Label>
                  <Input type="date" className="h-8" value={probationEnd} onChange={(e) => setProbationEnd(e.target.value)} disabled={!isOwner} />
                </div>
                <div>
                  <Label className="text-[10px]">Weekly off (comma separated)</Label>
                  <Input className="h-8" value={weeklyOff} onChange={(e) => setWeeklyOff(e.target.value)} disabled={!isOwner} placeholder="Sunday" />
                </div>
              </div>
              {isOwner && (
                <Button
                  size="sm"
                  className="mt-2"
                  disabled={busy === "employment"}
                  onClick={() =>
                    run(
                      "employment",
                      () =>
                        saveStaffEmploymentAction({
                          staffId: r.id,
                          joiningDate: joiningDate || undefined,
                          employmentType: employmentType as "full_time",
                          probationEnd: probationEnd || undefined,
                          weeklyOff: weeklyOff.split(",").map((s) => s.trim()).filter(Boolean),
                        }),
                      "Employment details saved ✓"
                    )
                  }
                >
                  Save employment
                </Button>
              )}
            </Card>

            <Card title="HR info" hint="Emergency contact & medical">
              <dl className="space-y-1.5 text-[11px]">
                <div className="flex justify-between gap-2"><dt className="text-white/40">Blood group</dt><dd className="font-semibold text-rose-300">{r.bloodGroup ?? "—"}</dd></div>
                <div className="flex justify-between gap-2"><dt className="text-white/40">Emergency contact</dt><dd className="text-white/70">{r.emergencyName ?? "—"}{r.emergencyRelation ? ` (${r.emergencyRelation})` : ""}</dd></div>
                <div className="flex justify-between gap-2">
                  <dt className="text-white/40">Emergency phone</dt>
                  <dd>
                    {r.emergencyPhone ? (
                      <a href={`tel:+91${r.emergencyPhone.replace(/\D/g, "").slice(-10)}`} className="inline-flex items-center gap-1 font-medium text-[#7cc4ff] hover:underline">
                        <Phone className="h-3 w-3" /> {r.emergencyPhone}
                      </a>
                    ) : "—"}
                  </dd>
                </div>
                <div className="flex justify-between gap-2"><dt className="text-white/40">Address</dt><dd className="max-w-[60%] text-right text-white/70">{r.address ?? "—"}</dd></div>
                <div className="flex justify-between gap-2"><dt className="text-white/40">Date of birth</dt><dd className="text-white/70">{r.dob ?? "—"}</dd></div>
              </dl>
            </Card>

            <Card title="Salary this month" hint={isOwner || isSelf ? "Visible to you" : "Restricted"}>
              <p className="text-lg font-bold text-emerald-300 tabular-nums">{isOwner || isSelf ? money(detail.payroll.monthlySalary) : "••••"}</p>
              <p className="mt-1 text-[11px] text-white/45 capitalize">{detail.payroll.salaryType.replace("_", " + ")}</p>
              <p className="mt-1 text-[11px] text-white/60">
                Pending: {isOwner || isSelf ? money(r.pendingSalary) : "••••"} · Advance: {isOwner || isSelf ? money(r.openAdvance) : "••••"}
              </p>
            </Card>

            <Card title="Commission" hint={`${new Date().toISOString().slice(0, 7)}`}>
              <p className="text-lg font-bold text-[#7cc4ff] tabular-nums">{money(detail.commission.total)}</p>
              <p className="mt-1 text-[11px] text-white/50">
                PT {detail.commission.ptSessions} sessions ({money(detail.commission.ptEarnings)}) · Store {money(detail.commission.storeCommission)}
              </p>
            </Card>

            <Card title="Documents" hint="IDs & certifications">
              <p className="text-[11px] text-white/60">
                {detail.documents.length} document(s) · {detail.certifications.length} certification(s)
              </p>
              <p className="mt-1 text-[10.5px] text-white/35">
                Expiry alerts appear on the staff board.
              </p>
            </Card>
          </div>
        )}

        {/* ATTENDANCE ---------------------------------------------- */}
        {tab === "attendance" && (
          <>
            {canManage && (
              <Card title="Manual entry / correction" hint="Reason required when editing an existing day">
                <div className="grid gap-2 sm:grid-cols-4">
                  <Input type="date" value={attDate} onChange={(e) => setAttDate(e.target.value)} aria-label="Date" />
                  <select value={attStatus} onChange={(e) => setAttStatus(e.target.value)} className={SELECT_CLASS} aria-label="Status">
                    {["present", "late", "absent", "leave", "half_day", "week_off", "holiday"].map((s) => (
                      <option key={s} value={s}>{s.replace("_", " ")}</option>
                    ))}
                  </select>
                  <Input placeholder="Reason" value={attReason} onChange={(e) => setAttReason(e.target.value)} />
                  <Button
                    size="sm"
                    disabled={busy === "att" || !attDate}
                    onClick={() =>
                      run(
                        "att",
                        () =>
                          markAttendanceAction({
                            staffId: r.id,
                            workDate: attDate,
                            status: attStatus as "present",
                            editReason: attReason || undefined,
                          }),
                        "Attendance saved ✓"
                      )
                    }
                  >
                    Save
                  </Button>
                </div>
              </Card>
            )}

            <div className="overflow-x-auto rounded-lg border border-white/10">
              <table className="w-full min-w-[680px] text-left text-[11.5px]">
                <thead className="border-b border-white/10 text-[9.5px] uppercase tracking-wider text-white/40">
                  <tr>
                    <th className="px-3 py-2">Date</th>
                    <th className="px-2 py-2">In</th>
                    <th className="px-2 py-2">Out</th>
                    <th className="px-2 py-2 text-right">Hours</th>
                    <th className="px-2 py-2">Status</th>
                    <th className="px-2 py-2">Method</th>
                    <th className="px-2 py-2">Edit reason</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.06]">
                  {detail.attendance.length === 0 ? (
                    <tr><td colSpan={7} className="px-3 py-6 text-center text-white/30">No attendance records.</td></tr>
                  ) : (
                    detail.attendance.map((a) => (
                      <tr key={a.id}>
                        <td className="px-3 py-2 text-white/70">{a.workDate ?? a.inAt?.slice(0, 10) ?? "—"}</td>
                        <td className="px-2 py-2 tabular-nums text-white/55">{a.inAt ? new Date(a.inAt).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" }) : "—"}</td>
                        <td className="px-2 py-2 tabular-nums text-white/55">{a.outAt ? new Date(a.outAt).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" }) : "open"}</td>
                        <td className="px-2 py-2 text-right tabular-nums text-white/70">{a.hours}h</td>
                        <td className="px-2 py-2 capitalize text-white/60">{a.status.replace("_", " ")}</td>
                        <td className="px-2 py-2 uppercase text-white/40">{a.method}</td>
                        <td className="px-2 py-2 text-white/40">{a.editReason ?? "—"}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </>
        )}

        {/* PAYROLL --------------------------------------------------- */}
        {tab === "payroll" && (
          <>
            {isOwner && (
              <Card title="Salary structure" hint="Sensitive: bank account is encrypted and never shown in full">
                <div className="grid gap-2 sm:grid-cols-3 lg:grid-cols-4">
                  <div>
                    <Label className="text-[10px]">Salary type</Label>
                    <select value={salaryType} onChange={(e) => setSalaryType(e.target.value)} className={SELECT_CLASS}>
                      <option value="fixed">Fixed</option>
                      <option value="per_session">Per session</option>
                      <option value="fixed_commission">Fixed + Commission</option>
                    </select>
                  </div>
                  <div>
                    <Label className="text-[10px]">Monthly salary ₹</Label>
                    <Input className="h-8" value={monthlySalary} onChange={(e) => setMonthlySalary(e.target.value)} inputMode="numeric" />
                  </div>
                  <div>
                    <Label className="text-[10px]">Per session ₹</Label>
                    <Input className="h-8" value={perSession} onChange={(e) => setPerSession(e.target.value)} inputMode="numeric" />
                  </div>
                  <div>
                    <Label className="text-[10px]">Commission %</Label>
                    <Input className="h-8" value={commPct} onChange={(e) => setCommPct(e.target.value)} inputMode="decimal" />
                  </div>
                  <div>
                    <Label className="text-[10px]">Product commission %</Label>
                    <Input className="h-8" value={prodCommPct} onChange={(e) => setProdCommPct(e.target.value)} inputMode="decimal" />
                  </div>
                  <div>
                    <Label className="text-[10px]">Overtime ₹/hour</Label>
                    <Input className="h-8" value={overtimeRate} onChange={(e) => setOvertimeRate(e.target.value)} inputMode="numeric" />
                  </div>
                  <div>
                    <Label className="text-[10px]">Late deduction ₹/hour</Label>
                    <Input className="h-8" value={lateDeduction} onChange={(e) => setLateDeduction(e.target.value)} inputMode="numeric" />
                  </div>
                  <div>
                    <Label className="text-[10px]">Payment mode</Label>
                    <select value={paymentMode} onChange={(e) => setPaymentMode(e.target.value as "bank")} className={SELECT_CLASS}>
                      {["bank", "upi", "cash"].map((m) => (
                        <option key={m} value={m}>{m}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <Label className="text-[10px]">Bank account {detail.payroll.bankAccountMasked ? `(saved ${detail.payroll.bankAccountMasked})` : ""}</Label>
                    <Input className="h-8" value={bankAccount} onChange={(e) => setBankAccount(e.target.value)} placeholder="Leave blank to keep" />
                  </div>
                  <div>
                    <Label className="text-[10px]">IFSC</Label>
                    <Input className="h-8" value={ifsc} onChange={(e) => setIfsc(e.target.value)} />
                  </div>
                  <div>
                    <Label className="text-[10px]">UPI ID</Label>
                    <Input className="h-8" value={upiId} onChange={(e) => setUpiId(e.target.value)} />
                  </div>
                  <label className="flex items-end gap-1.5 pb-2 text-[10.5px] text-white/60">
                    <input type="checkbox" checked={canViewRevenue} onChange={(e) => setCanViewRevenue(e.target.checked)} className="h-3.5 w-3.5 accent-[#0a8cff]" />
                    Can view revenue
                  </label>
                </div>
                <Button
                  size="sm"
                  className="mt-2"
                  disabled={busy === "payroll"}
                  onClick={() =>
                    run(
                      "payroll",
                      () =>
                        saveStaffPayrollAction({
                          staffId: r.id,
                          salaryType: salaryType as "fixed",
                          monthlySalary: Number(monthlySalary) || 0,
                          perSessionRate: Number(perSession) || 0,
                          commissionPercent: Number(commPct) || 0,
                          productCommissionPercent: Number(prodCommPct) || 0,
                          overtimeRate: Number(overtimeRate) || 0,
                          lateDeductionPerHour: Number(lateDeduction) || 0,
                          paymentMode,
                          bankAccount: bankAccount || undefined,
                          ifsc: ifsc || undefined,
                          upiId: upiId || undefined,
                          canViewRevenue,
                        }),
                      "Payroll settings saved ✓"
                    )
                  }
                >
                  Save salary structure
                </Button>
              </Card>
            )}

            {r.preset === "trainer" && isOwner && (
              <Card title="Trainer profile" hint="Shown on the member app when enabled">
                <div className="grid gap-2 sm:grid-cols-3">
                  <div>
                    <Label className="text-[10px]">Specializations (comma separated)</Label>
                    <Input className="h-8" value={specializations} onChange={(e) => setSpecializations(e.target.value)} />
                  </div>
                  <div>
                    <Label className="text-[10px]">Experience (years)</Label>
                    <Input className="h-8" value={experienceYears} onChange={(e) => setExperienceYears(e.target.value)} inputMode="numeric" />
                  </div>
                  <div>
                    <Label className="text-[10px]">Max PT capacity</Label>
                    <Input className="h-8" value={capacity} onChange={(e) => setCapacity(e.target.value)} inputMode="numeric" />
                  </div>
                  <div className="sm:col-span-3">
                    <Label className="text-[10px]">Bio</Label>
                    <Input className="h-8" value={bio} onChange={(e) => setBio(e.target.value)} />
                  </div>
                  <label className="flex items-center gap-1.5 text-[10.5px] text-white/60">
                    <input type="checkbox" checked={showOnApp} onChange={(e) => setShowOnApp(e.target.checked)} className="h-3.5 w-3.5 accent-[#0a8cff]" />
                    Show on member app
                  </label>
                </div>
                <Button
                  size="sm"
                  className="mt-2"
                  disabled={busy === "trainer"}
                  onClick={() =>
                    run(
                      "trainer",
                      () =>
                        saveStaffTrainerAction({
                          staffId: r.id,
                          specializations: specializations.split(",").map((s) => s.trim()).filter(Boolean),
                          experienceYears: Number(experienceYears) || 0,
                          capacity: Number(capacity) || 25,
                          bio: bio || undefined,
                          showOnApp,
                        }),
                      "Trainer profile saved ✓"
                    )
                  }
                >
                  Save trainer profile
                </Button>
              </Card>
            )}

            <div className="overflow-x-auto rounded-lg border border-white/10">
              <table className="w-full min-w-[720px] text-left text-[11.5px]">
                <thead className="border-b border-white/10 text-[9.5px] uppercase tracking-wider text-white/40">
                  <tr>
                    <th className="px-3 py-2">Month</th>
                    <th className="px-2 py-2 text-right">Net</th>
                    <th className="px-2 py-2 text-right">Paid</th>
                    <th className="px-2 py-2">Status</th>
                    <th className="px-2 py-2" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.06]">
                  {detail.payslips.length === 0 ? (
                    <tr><td colSpan={5} className="px-3 py-6 text-center text-white/30">No payslips yet.</td></tr>
                  ) : (
                    detail.payslips.map((p) => (
                      <tr key={p.id}>
                        <td className="px-3 py-2 text-white/70">{p.month}</td>
                        <td className="px-2 py-2 text-right font-semibold tabular-nums text-emerald-300">{money(p.net)}</td>
                        <td className="px-2 py-2 text-right tabular-nums text-white/55">{money(p.paidAmount)}</td>
                        <td className="px-2 py-2 uppercase text-white/50">{p.status}</td>
                        <td className="px-2 py-2 text-right">
                          <a
                            href={`/api/v1/staff/payslips/${p.id}/pdf`}
                            target="_blank"
                            rel="noreferrer"
                            className="mr-1 inline-flex rounded border border-white/15 px-2 py-1 text-[10px] font-semibold text-white/70 hover:bg-white/5"
                          >
                            PDF
                          </a>
                          {isOwner && p.net > p.paidAmount && payingId !== p.id && (
                            <button
                              type="button"
                              onClick={() => {
                                setPayingId(p.id);
                                setPayAmount(String(p.net - p.paidAmount));
                              }}
                              className="rounded border border-emerald-400/30 px-2 py-1 text-[10px] font-semibold text-emerald-300 hover:bg-emerald-400/10"
                            >
                              Pay
                            </button>
                          )}
                          {payingId === p.id && (
                            <span className="inline-flex flex-wrap items-center justify-end gap-1">
                              <Input className="h-7 w-20" value={payAmount} onChange={(e) => setPayAmount(e.target.value)} />
                              <select value={payMode} onChange={(e) => setPayMode(e.target.value as "bank")} className="h-7 rounded border border-white/10 bg-[#0d131c] px-1 text-[10px] text-white/70" aria-label="Mode">
                                {["cash", "upi", "bank", "cheque"].map((m) => <option key={m} value={m}>{m}</option>)}
                              </select>
                              <Input className="h-7 w-24" placeholder="Ref" value={payRef} onChange={(e) => setPayRef(e.target.value)} />
                              <Button
                                size="sm"
                                disabled={busy === `pay-${p.id}`}
                                onClick={() =>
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
                              >
                                Save
                              </Button>
                              <button type="button" onClick={() => setPayingId(null)} className="text-white/40">×</button>
                            </span>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            <div className="grid gap-3 lg:grid-cols-2">
              <Card title="Advances" hint={isOwner ? "Recover from salary or manually" : ""}>
                <ul className="space-y-1 text-[11px]">
                  {detail.advances.length === 0 && <li className="text-white/35">No advances.</li>}
                  {detail.advances.map((a) => (
                    <li key={a.id} className="flex items-center justify-between gap-2 rounded border border-white/[0.07] px-2 py-1.5">
                      <span className="text-white/65">{a.givenOn} · {money(a.amount)}</span>
                      <span className="text-amber-300 tabular-nums">bal {money(a.balance)}</span>
                      {isOwner && a.balance > 0 && (
                        <button
                          type="button"
                          disabled={busy === `rec-${a.id}`}
                          onClick={() => run(`rec-${a.id}`, () => recoverAdvanceAction(a.id, a.monthlyRecovery || a.balance), "Recovered ✓")}
                          className="rounded border border-emerald-400/30 px-1.5 py-0.5 text-[9.5px] text-emerald-300"
                        >
                          Recover
                        </button>
                      )}
                    </li>
                  ))}
                </ul>
                {isOwner && (
                  <div className="mt-2 grid gap-1.5 sm:grid-cols-4">
                    <Input className="h-7" placeholder="₹" value={advAmount} onChange={(e) => setAdvAmount(e.target.value)} />
                    <Input className="h-7" type="date" value={advDate} onChange={(e) => setAdvDate(e.target.value)} aria-label="Date" />
                    <Input className="h-7" placeholder="Monthly recovery" value={advRecovery} onChange={(e) => setAdvRecovery(e.target.value)} />
                    <Button
                      size="sm"
                      disabled={busy === "adv" || !advAmount || !advDate}
                      onClick={() =>
                        run(
                          "adv",
                          () =>
                            recordAdvanceAction({
                              staffId: r.id,
                              amount: Number(advAmount),
                              givenOn: advDate,
                              monthlyRecovery: Number(advRecovery) || 0,
                            }),
                          "Advance recorded ✓"
                        )
                      }
                    >
                      Add
                    </Button>
                  </div>
                )}
              </Card>

              <Card title="Increments" hint="Salary history">
                <ul className="space-y-1 text-[11px]">
                  {detail.increments.length === 0 && <li className="text-white/35">No increments.</li>}
                  {detail.increments.map((i) => (
                    <li key={i.id} className="flex items-center justify-between gap-2 rounded border border-white/[0.07] px-2 py-1.5">
                      <span className="text-white/65">{i.effectiveDate} · {money(i.oldSalary)} → {money(i.newSalary)}</span>
                      <span className="text-white/35">{i.reason ?? ""}</span>
                    </li>
                  ))}
                </ul>
                {isOwner && (
                  <div className="mt-2 grid gap-1.5 sm:grid-cols-4">
                    <Input className="h-7" placeholder="New salary ₹" value={incSalary} onChange={(e) => setIncSalary(e.target.value)} />
                    <Input className="h-7" type="date" value={incDate} onChange={(e) => setIncDate(e.target.value)} aria-label="Effective date" />
                    <Input className="h-7" placeholder="Reason" value={incReason} onChange={(e) => setIncReason(e.target.value)} />
                    <Button
                      size="sm"
                      disabled={busy === "inc" || !incSalary || !incDate}
                      onClick={() =>
                        run(
                          "inc",
                          () =>
                            addIncrementAction({
                              staffId: r.id,
                              newSalary: Number(incSalary),
                              effectiveDate: incDate,
                              reason: incReason || undefined,
                            }),
                          "Increment saved ✓"
                        )
                      }
                    >
                      Add
                    </Button>
                  </div>
                )}
              </Card>

              <Card title="Commission entries">
                <div className="grid gap-1.5 sm:grid-cols-4">
                  <Input className="h-7" placeholder="Amount ₹" value={commAmount} onChange={(e) => setCommAmount(e.target.value)} />
                  <Input className="h-7" type="month" value={commMonth} onChange={(e) => setCommMonth(e.target.value)} aria-label="Month" />
                  <Button
                    size="sm"
                    disabled={busy === "comm" || !commAmount || !isOwner}
                    onClick={() =>
                      run(
                        "comm",
                        () =>
                          addCommissionAction({
                            staffId: r.id,
                            amount: Number(commAmount),
                            month: commMonth,
                          }),
                        "Commission saved ✓"
                      )
                    }
                  >
                    Add
                  </Button>
                </div>
              </Card>

              <Card title="Payslip lock & payouts">
                <p className="text-[11px] text-white/50">
                  Payslips are generated in Payroll on the main staff page. Recorded payouts:
                </p>
                <ul className="mt-1.5 space-y-1 text-[11px]">
                  {detail.payments.length === 0 && <li className="text-white/35">No payouts yet.</li>}
                  {detail.payments.map((p) => (
                    <li key={p.id} className="flex items-center justify-between rounded border border-white/[0.07] px-2 py-1">
                      <span className="text-white/60">{p.paidOn} · {p.mode} {p.reference ? `· ${p.reference}` : ""}</span>
                      <span className="tabular-nums text-emerald-300">{money(p.amount)}</span>
                    </li>
                  ))}
                </ul>
              </Card>
            </div>
          </>
        )}

        {/* DOCUMENTS ------------------------------------------------ */}
        {tab === "documents" && (
          <>
            <div className="grid gap-3 lg:grid-cols-2">
              <Card title="ID documents" hint="Masked numbers; files open in a new tab">
                <ul className="space-y-1 text-[11px]">
                  {detail.documents.length === 0 && <li className="text-white/35">No documents.</li>}
                  {detail.documents.map((d) => (
                    <li key={d.id} className="flex items-center justify-between gap-2 rounded border border-white/[0.07] px-2 py-1.5">
                      <span className="text-white/65">
                        <span className="uppercase text-white/40">{d.docType}</span> · {d.numberMasked ?? "no number"}
                        {d.expiryDate ? ` · exp ${d.expiryDate}` : ""}
                      </span>
                      <span className="flex items-center gap-2">
                        {d.fileUrl && <a href={d.fileUrl} target="_blank" rel="noreferrer" className="text-[#7cc4ff] hover:underline">View</a>}
                        {isOwner && (
                          <button type="button" onClick={() => run(`doc-${d.id}`, () => removeStaffDocumentAction(d.id), "Document removed ✓")} className="text-rose-300">×</button>
                        )}
                      </span>
                    </li>
                  ))}
                </ul>
              </Card>

              <Card title="Certifications">
                <ul className="space-y-1 text-[11px]">
                  {detail.certifications.length === 0 && <li className="text-white/35">No certifications.</li>}
                  {detail.certifications.map((c) => (
                    <li key={c.id} className="flex items-center justify-between gap-2 rounded border border-white/[0.07] px-2 py-1.5">
                      <span className="text-white/65"><Award className="mr-1 inline h-3 w-3 text-emerald-400" />{c.name}{c.expiryDate ? ` · exp ${c.expiryDate}` : ""}</span>
                      {isOwner && (
                        <button type="button" onClick={() => run(`cert-${c.id}`, () => removeCertificationAction(c.id), "Certification removed ✓")} className="text-rose-300">×</button>
                      )}
                    </li>
                  ))}
                </ul>
              </Card>
            </div>

            <Card title="Add document" hint="You can upload your own documents; owners can manage everyone's">
              <div className="grid gap-2 sm:grid-cols-4">
                <select value={docType} onChange={(e) => setDocType(e.target.value)} className={SELECT_CLASS} aria-label="Type">
                  {["aadhaar", "pan", "dl", "certificate", "offer_letter", "other"].map((t) => <option key={t} value={t}>{t}</option>)}
                </select>
                <Input className="h-8" placeholder="Number" value={docNumber} onChange={(e) => setDocNumber(e.target.value)} />
                <Input className="h-8" type="date" value={docExpiry} onChange={(e) => setDocExpiry(e.target.value)} aria-label="Expiry" />
                <Input className="h-8" placeholder="File URL" value={docUrl} onChange={(e) => setDocUrl(e.target.value)} />
              </div>
              <Button
                size="sm"
                className="mt-2"
                disabled={busy === "doc"}
                onClick={() =>
                  run(
                    "doc",
                    () =>
                      addStaffDocumentAction({
                        staffId: r.id,
                        docType: docType as "aadhaar",
                        number: docNumber || undefined,
                        fileUrl: docUrl || undefined,
                        expiryDate: docExpiry || undefined,
                      }),
                    "Document saved ✓"
                  )
                }
              >
                <Plus className="h-3.5 w-3.5" /> Save document
              </Button>
            </Card>

            {canManage && (
              <Card title="Add certification">
                <div className="grid gap-2 sm:grid-cols-4">
                  <Input className="h-8" placeholder="Name" value={certName} onChange={(e) => setCertName(e.target.value)} />
                  <Input className="h-8" placeholder="Issuer" value={certIssuer} onChange={(e) => setCertIssuer(e.target.value)} />
                  <Input className="h-8" type="date" value={certExpiry} onChange={(e) => setCertExpiry(e.target.value)} aria-label="Expiry" />
                  <Input className="h-8" placeholder="File URL" value={certUrl} onChange={(e) => setCertUrl(e.target.value)} />
                </div>
                <Button
                  size="sm"
                  className="mt-2"
                  disabled={busy === "cert" || certName.trim().length < 2}
                  onClick={() =>
                    run(
                      "cert",
                      () =>
                        addCertificationAction({
                          staffId: r.id,
                          name: certName,
                          issuer: certIssuer || undefined,
                          expiryDate: certExpiry || undefined,
                          fileUrl: certUrl || undefined,
                        }),
                      "Certification saved ✓"
                    )
                  }
                >
                  Save certification
                </Button>
              </Card>
            )}
          </>
        )}

        {/* PERMISSIONS ---------------------------------------------- */}
        {tab === "permissions" && (
          <div className="rounded-lg border border-white/10 bg-white/[0.02] p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-[12.5px] font-semibold text-white">Permission matrix</p>
                <p className="text-[10px] text-white/40">
                  {isSelf ? "You cannot change your own permissions." : "Changes take effect immediately and are audit-logged."}
                </p>
              </div>
              {isOwner && (
                <Button
                  size="sm"
                  disabled={isSelf || busy === "perm"}
                  onClick={() =>
                    run("perm", () => updateStaffPermissionsAction(r.id, permDraft), "Permissions updated ✓")
                  }
                >
                  Save permissions
                </Button>
              )}
            </div>
            <div className="mt-2 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {PERMISSION_GROUPS.map((group) => (
                <div key={group.label} className="rounded border border-white/[0.07] p-2">
                  <p className="mb-1 text-[9.5px] font-semibold uppercase tracking-wider text-white/35">{group.label}</p>
                  <div className="space-y-0.5">
                    {group.perms.map((perm: Permission) => (
                      <label key={perm} className="flex cursor-pointer items-center gap-1.5 text-[10px] text-white/60">
                        <input
                          type="checkbox"
                          checked={permDraft.includes(perm)}
                          disabled={!isOwner || isSelf}
                          onChange={() =>
                            setPermDraft((prev) => prev.includes(perm) ? prev.filter((p) => p !== perm) : [...prev, perm])
                          }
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
        )}

        {/* LEAVES --------------------------------------------------- */}
        {tab === "leaves" && (
          <>
            <div className="flex flex-wrap gap-2">
              {detail.leaveBalances.length === 0 && (
                <p className="text-[11px] text-white/40">No leave balances yet. Approving a leave creates them.</p>
              )}
              {detail.leaveBalances.map((b) => (
                <span key={b.id} className="rounded-lg border border-white/10 bg-white/[0.02] px-2.5 py-1.5 text-[10.5px] text-white/60">
                  {b.typeName} {b.year}: <strong className="text-white">{Math.max(0, b.quota - b.used)}</strong> left
                  <span className="text-white/30"> / {b.quota}</span>
                </span>
              ))}
            </div>

            <div className="overflow-x-auto rounded-lg border border-white/10">
              <table className="w-full min-w-[640px] text-left text-[11.5px]">
                <thead className="border-b border-white/10 text-[9.5px] uppercase tracking-wider text-white/40">
                  <tr>
                    <th className="px-3 py-2">Type</th>
                    <th className="px-2 py-2">Dates</th>
                    <th className="px-2 py-2 text-right">Days</th>
                    <th className="px-2 py-2">Status</th>
                    <th className="px-2 py-2" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.06]">
                  {detail.leaveRequests.length === 0 ? (
                    <tr><td colSpan={5} className="px-3 py-6 text-center text-white/30">No leave requests.</td></tr>
                  ) : (
                    detail.leaveRequests.map((l) => (
                      <tr key={l.id}>
                        <td className="px-3 py-2 text-white/70">{l.typeName} <span className="text-white/30">({l.paid ? "paid" : "unpaid"})</span></td>
                        <td className="px-2 py-2 text-white/55">{l.fromDate} → {l.toDate}</td>
                        <td className="px-2 py-2 text-right tabular-nums text-white/70">{l.days}</td>
                        <td className="px-2 py-2 uppercase text-white/50">{l.status}</td>
                        <td className="px-2 py-2 text-right">
                          {canManage && l.status === "pending" && (
                            <span className="inline-flex gap-1">
                              <button type="button" disabled={busy === `leave-${l.id}`} onClick={() => run(`leave-${l.id}`, () => decideLeaveAction({ leaveId: l.id, decision: "approved" }), "Leave approved ✓")} className="rounded border border-emerald-400/30 px-1.5 py-0.5 text-[10px] text-emerald-300"><CheckCircle2 className="inline h-3 w-3" /> Approve</button>
                              <button type="button" disabled={busy === `leave-${l.id}`} onClick={() => run(`leave-${l.id}`, () => decideLeaveAction({ leaveId: l.id, decision: "rejected" }), "Leave rejected ✓")} className="rounded border border-rose-400/30 px-1.5 py-0.5 text-[10px] text-rose-300"><XCircle className="inline h-3 w-3" /> Reject</button>
                            </span>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            <Card title="Request leave">
              <div className="grid gap-2 sm:grid-cols-4">
                <select value={leaveType} onChange={(e) => setLeaveType(e.target.value)} className={SELECT_CLASS} aria-label="Leave type">
                  <option value="">Type…</option>
                  {detail.leaveBalances.map((b) => (
                    <option key={b.id} value={b.typeId}>{b.typeName}</option>
                  ))}
                </select>
                <Input type="date" value={leaveFrom} onChange={(e) => setLeaveFrom(e.target.value)} aria-label="From" />
                <Input type="date" value={leaveTo} onChange={(e) => setLeaveTo(e.target.value)} aria-label="To" />
                <Input placeholder="Reason" value={leaveReason} onChange={(e) => setLeaveReason(e.target.value)} />
              </div>
              <Button
                size="sm"
                className="mt-2"
                disabled={busy === "leave" || !leaveType || !leaveFrom || !leaveTo}
                onClick={() =>
                  run(
                    "leave",
                    () =>
                      requestLeaveAction({
                        staffId: r.id,
                        typeId: leaveType,
                        fromDate: leaveFrom,
                        toDate: leaveTo,
                        reason: leaveReason || undefined,
                      }),
                    "Leave request submitted ✓"
                  )
                }
              >
                Submit
              </Button>
              {detail.leaveBalances.length === 0 && (
                <p className="mt-1 text-[10px] text-white/35">Leave types must be created first (Leaves tab on the staff board).</p>
              )}
            </Card>
          </>
        )}

        {/* ACTIVITY ------------------------------------------------- */}
        {tab === "activity" && (
          <div className="rounded-lg border border-white/10 bg-white/[0.02] p-3">
            <ul className="divide-y divide-white/[0.06] text-[11px]">
              {detail.activity.length === 0 && <li className="py-3 text-white/35">No activity recorded.</li>}
              {detail.activity.map((a) => (
                <li key={a.id} className="flex items-center justify-between gap-2 py-1.5">
                  <span className="text-white/65">
                    <span className="font-semibold text-white">{a.actorName ?? "System"}</span> {a.action}
                    <span className="text-white/30"> ({a.entity})</span>
                  </span>
                  <span className="shrink-0 text-[10px] text-white/30">{new Date(a.at).toLocaleString("en-IN")}</span>
                </li>
              ))}
            </ul>
          </div>
        )}

        {/* HR ------------------------------------------------------- */}
        {tab === "hr" && (
          <div className="grid gap-3 lg:grid-cols-2">
            <Card title="Warnings (owner only)" hint="Complaints, incidents and disciplinary notes">
              <ul className="space-y-1 text-[11px]">
                {detail.warnings.length === 0 && <li className="text-white/35">No warnings.</li>}
                {detail.warnings.map((w) => (
                  <li key={w.id} className="flex items-start justify-between gap-2 rounded border border-white/[0.07] px-2 py-1.5">
                    <span className="text-white/65">{w.note}</span>
                    <span className={cn("shrink-0 rounded px-1.5 text-[9px] uppercase", w.severity === "serious" ? "bg-rose-400/15 text-rose-300" : w.severity === "warning" ? "bg-amber-400/15 text-amber-300" : "bg-white/10 text-white/50")}>{w.severity}</span>
                  </li>
                ))}
              </ul>
              {isOwner && (
                <div className="mt-2 flex flex-wrap gap-1.5">
                  <Input className="h-7 flex-1" placeholder="Warning note" value={warningNote} onChange={(e) => setWarningNote(e.target.value)} />
                  <select value={warningSeverity} onChange={(e) => setWarningSeverity(e.target.value as "warning")} className="h-7 rounded border border-white/10 bg-[#0d131c] px-1 text-[10px] text-white/70" aria-label="Severity">
                    {["info", "warning", "serious"].map((s) => <option key={s} value={s}>{s}</option>)}
                  </select>
                  <Button
                    size="sm"
                    disabled={busy === "warn" || warningNote.trim().length < 3}
                    onClick={() => run("warn", () => addWarningAction({ staffId: r.id, note: warningNote, severity: warningSeverity }), "Warning saved ✓")}
                  >
                    Add
                  </Button>
                </div>
              )}
            </Card>

            <Card title="Internal notes">
              <ul className="space-y-1 text-[11px]">
                {detail.notes.length === 0 && <li className="text-white/35">No notes.</li>}
                {detail.notes.map((n) => (
                  <li key={n.id} className="rounded border border-white/[0.07] px-2 py-1.5 text-white/65">{n.note}</li>
                ))}
              </ul>
              {canManage && (
                <div className="mt-2 flex gap-1.5">
                  <Input className="h-7 flex-1" placeholder="Note" value={noteText} onChange={(e) => setNoteText(e.target.value)} />
                  <Button
                    size="sm"
                    disabled={busy === "note" || noteText.trim().length < 2}
                    onClick={() => run("note", () => addNoteAction({ staffId: r.id, note: noteText }), "Note saved ✓")}
                  >
                    Add
                  </Button>
                </div>
              )}
            </Card>

            <Card title="Member ratings / feedback">
              <ul className="space-y-1 text-[11px]">
                {detail.ratings.length === 0 && <li className="text-white/35">No ratings yet.</li>}
                {detail.ratings.map((x) => (
                  <li key={x.id} className="flex items-center justify-between gap-2 rounded border border-white/[0.07] px-2 py-1.5">
                    <span className="text-amber-300">{"★".repeat(x.rating)}{"☆".repeat(5 - x.rating)} <span className="text-white/55">{x.comment ?? ""}</span></span>
                    <span className="text-[10px] text-white/30">{x.createdAt.slice(0, 10)}</span>
                  </li>
                ))}
              </ul>
              {canManage && (
                <div className="mt-2 flex gap-1.5">
                  <select value={rating} onChange={(e) => setRating(e.target.value)} className="h-7 rounded border border-white/10 bg-[#0d131c] px-1 text-[10px] text-white/70" aria-label="Rating">
                    {[5, 4, 3, 2, 1].map((n) => <option key={n} value={n}>{n}★</option>)}
                  </select>
                  <Input className="h-7 flex-1" placeholder="Comment" value={ratingComment} onChange={(e) => setRatingComment(e.target.value)} />
                  <Button
                    size="sm"
                    disabled={busy === "rating"}
                    onClick={() => run("rating", () => addRatingAction({ staffId: r.id, rating: Number(rating), comment: ratingComment || undefined }), "Rating saved ✓")}
                  >
                    <Star className="h-3.5 w-3.5" /> Add
                  </Button>
                </div>
              )}
            </Card>

            <Card title="Member app trainer profile">
              <p className="text-[11px] text-white/55">
                {detail.trainer.bio || "No bio set."} · {detail.trainer.specializations.join(", ") || "General fitness"}
              </p>
              <p className="mt-1 text-[10.5px] text-white/35">
                {detail.trainer.experienceYears} yrs experience · capacity {r.ptMembers}/{detail.trainer.capacity} · {detail.trainer.showOnApp ? "visible on app" : "hidden from app"}
              </p>
              <ul className="mt-2 space-y-1 text-[11px]">
                {detail.ptMembers.map((m, i) => (
                  <li key={`${m.memberName}-${i}`} className="flex items-center justify-between rounded border border-white/[0.07] px-2 py-1">
                    <span className="text-white/65">{m.memberName}</span>
                    <span className="text-white/40">{m.sessionsLeft} sessions left{m.expiry ? ` · exp ${m.expiry}` : ""}</span>
                  </li>
                ))}
              </ul>
            </Card>
          </div>
        )}
      </div>
    </div>
  );
}
