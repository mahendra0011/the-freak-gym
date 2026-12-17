"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { useForm, type Resolver } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Eye, EyeOff, History, MessageCircle, Phone, Plus, ShieldCheck, UserCog } from "lucide-react";
import { Dialog, DialogModalContent, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import PageHeader from "@/components/os/PageHeader";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { formatDateTimeIST } from "@/lib/os/format";
import { createStaffAction, setStaffActiveAction, updateStaffAction } from "@/app/actions/staff";
import type { AuditRow, StaffRow } from "@/lib/os/staff";
import { cn } from "@/lib/utils";

const PRESETS = ["manager", "trainer", "receptionist", "accountant"] as const;
const LEVELS = ["full", "add_only", "edit_only", "no_delete"] as const;

const SELECT_CLASS =
  "flex h-10 w-full rounded-lg border border-input bg-secondary/60 px-3.5 py-2 text-sm text-foreground transition-colors focus:border-primary focus:bg-secondary focus-visible:outline-none";

const schema = z.object({
  name: z.string().min(2, "Enter the name"),
  phone: z.string().regex(/^[6-9]\d{9}$/, "Enter a valid 10-digit mobile number"),
  email: z.union([z.string().email("Enter a valid email"), z.literal("")]).optional(),
  preset: z.enum(PRESETS),
  accessLevel: z.enum(LEVELS),
  revenueVisible: z.boolean(),
  // Empty numeric input arrives as NaN via valueAsNumber — treat as unset.
  salaryAmount: z.preprocess(
    (v) => (v === "" || v == null || (typeof v === "number" && Number.isNaN(v)) ? undefined : v),
    z.coerce.number().min(0).optional()
  ),
});

const ALL_SECTIONS = [
  "Overview",
  "Members",
  "Attendance",
  "Billing & Dues",
  "Leads",
  "PT",
  "Classes",
  "Plans",
  "Expenses",
  "Cash book",
  "Reports",
  "Inventory & Equipment",
  "Lockers",
  "Messages & Campaigns",
  "Workouts & Diet",
  "Form checks",
  "Challenges",
  "Staff",
  "Settings",
  "Store POS",
  "Audit",
] as const;

function maskSensitive(val?: string): string {
  if (!val) return "—";
  const clean = val.trim();
  if (clean.length <= 4) return clean;
  return `${"•".repeat(Math.min(8, clean.length - 4))}${clean.slice(-4)}`;
}

const SECTION_ACCESS: Record<string, string[]> = {
  manager: [
    "Overview",
    "Members",
    "Attendance",
    "Billing & Dues",
    "Leads",
    "PT",
    "Classes",
    "Plans",
    "Expenses",
    "Cash book",
    "Reports",
    "Inventory & Equipment",
    "Lockers",
    "Messages & Campaigns",
    "Staff",
  ],
  receptionist: [
    "Overview",
    "Members",
    "Attendance",
    "Billing & Dues",
    "Leads",
    "Classes",
    "Lockers",
    "Messages & Campaigns",
  ],
  trainer: [
    "Members (assigned)",
    "Attendance",
    "PT",
    "Classes",
    "Workouts & Diet",
    "Form checks",
    "Challenges",
  ],
  accountant: [
    "Overview",
    "Billing & Dues",
    "Expenses",
    "Cash book",
    "Reports",
    "Audit",
  ],
};

export default function StaffBoard({
  staffRows,
  audit,
  demo = false,
  canManage = true,
}: {
  staffRows: StaffRow[];
  audit: AuditRow[];
  demo?: boolean;
  canManage?: boolean;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [selectedSections, setSelectedSections] = useState<string[]>(SECTION_ACCESS.receptionist);
  const [staffAddress, setStaffAddress] = useState("");
  const [staffJoinDate, setStaffJoinDate] = useState("");
  const [staffGender, setStaffGender] = useState("");
  const [staffDob, setStaffDob] = useState("");
  const [staffBlood, setStaffBlood] = useState("");
  const [staffShift, setStaffShift] = useState("full_day");
  const [staffEmpType, setStaffEmpType] = useState("full_time");
  const [staffSalaryType, setStaffSalaryType] = useState("fixed");
  const [staffWeeklyOff, setStaffWeeklyOff] = useState("Sunday");
  const [staffEmName, setStaffEmName] = useState("");
  const [staffEmPhone, setStaffEmPhone] = useState("");
  const [staffEmRelation, setStaffEmRelation] = useState("");
  const [staffBank, setStaffBank] = useState("");
  const [staffSpec, setStaffSpec] = useState("");
  const [staffExp, setStaffExp] = useState("");
  const [staffCert, setStaffCert] = useState("");
  const [staffCertExpiry, setStaffCertExpiry] = useState("");
  const [staffMaxCap, setStaffMaxCap] = useState("");
  const [staffComm, setStaffComm] = useState("");
  const [staffPerSession, setStaffPerSession] = useState("");
  const [staffDiscountLimit, setStaffDiscountLimit] = useState("");
  const [staffDocType, setStaffDocType] = useState("aadhaar");
  const [staffDocNum, setStaffDocNum] = useState("");
  const [staffDocUrl, setStaffDocUrl] = useState("");
  const [uploadingDoc, setUploadingDoc] = useState(false);
  const [revealSensitive, setRevealSensitive] = useState<Record<string, boolean>>({});
  const [showInsights, setShowInsights] = useState(false);
  const [staffSearch, setStaffSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState<"all" | "active" | "inactive">("all");

  useEffect(() => {
    try {
      if (localStorage.getItem("freak:staff:insights") === "open") setShowInsights(true);
    } catch {}
  }, []);

  const toggleInsights = () => {
    setShowInsights((prev) => {
      const next = !prev;
      try {
        localStorage.setItem("freak:staff:insights", next ? "open" : "closed");
      } catch {}
      return next;
    });
  };

  const filteredStaff = useMemo(() => {
    const q = staffSearch.trim().toLowerCase();
    return staffRows.filter((s) => {
      if (roleFilter !== "all" && s.preset !== roleFilter) return false;
      if (statusFilter === "active" && !s.isActive) return false;
      if (statusFilter === "inactive" && s.isActive) return false;
      if (q && !s.name.toLowerCase().includes(q) && !(s.phone ?? "").includes(q)) return false;
      return true;
    });
  }, [staffRows, staffSearch, roleFilter, statusFilter]);
  const [insightTab, setInsightTab] = useState<
    "attendance" | "payroll" | "trainers" | "docs" | "permissions" | "leaves" | "hr"
  >("attendance");
  const [busyId, setBusyId] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    reset,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<z.infer<typeof schema>>({
    resolver: zodResolver(schema) as unknown as Resolver<z.infer<typeof schema>>,
    defaultValues: { preset: "receptionist", accessLevel: "no_delete", revenueVisible: false, name: "", phone: "", email: "" },
  });

  const resetExtraFields = (presetVal: string = "receptionist") => {
    setSelectedSections(SECTION_ACCESS[presetVal] ?? SECTION_ACCESS.receptionist);
    setStaffAddress("");
    setStaffJoinDate("");
    setStaffGender("");
    setStaffDob("");
    setStaffBlood("");
    setStaffShift("full_day");
    setStaffEmpType("full_time");
    setStaffSalaryType("fixed");
    setStaffWeeklyOff("Sunday");
    setStaffEmName("");
    setStaffEmPhone("");
    setStaffEmRelation("");
    setStaffBank("");
    setStaffSpec("");
    setStaffExp("");
    setStaffCert("");
    setStaffCertExpiry("");
    setStaffMaxCap("");
    setStaffComm("");
    setStaffPerSession("");
    setStaffDiscountLimit(presetVal === "manager" ? "20" : presetVal === "receptionist" ? "5" : "0");
    setStaffDocType("aadhaar");
    setStaffDocNum("");
    setStaffDocUrl("");
  };

  const submit = async (data: z.infer<typeof schema>) => {
    setError(null);
    const payload = {
      ...data,
      gender: staffGender || undefined,
      dob: staffDob || undefined,
      storeDiscountLimit: staffDiscountLimit ? Number(staffDiscountLimit) : 0,
      profile: {
        joiningDate: staffJoinDate || undefined,
        bloodGroup: staffBlood || undefined,
        address: staffAddress || undefined,
        shift: staffShift || "full_day",
        employmentType: staffEmpType || "full_time",
        weeklyOff: staffWeeklyOff || "Sunday",
        salaryType: staffSalaryType || "fixed",
        perSessionRate: staffPerSession ? Number(staffPerSession) : undefined,
        commissionPercent: staffComm ? Number(staffComm) : undefined,
        bankOrUpi: staffBank || undefined,
        emergencyName: staffEmName || undefined,
        emergencyPhone: staffEmPhone || undefined,
        emergencyRelation: staffEmRelation || undefined,
        specialization: staffSpec || undefined,
        experienceYears: staffExp ? Number(staffExp) : undefined,
        certifications: staffCert || undefined,
        certExpiry: staffCertExpiry || undefined,
        maxCapacity: staffMaxCap ? Number(staffMaxCap) : undefined,
        docType: staffDocType || undefined,
        docNumber: staffDocNum || undefined,
        docUrl: staffDocUrl || undefined,
        selectedSections,
      },
    };
    const res = editingId
      ? await updateStaffAction({ staffId: editingId, ...payload })
      : await createStaffAction(payload);
    if (res.ok) {
      setOpen(false);
      setEditingId(null);
      reset();
      resetExtraFields();
      router.refresh();
    } else setError(res.error ?? "Staff could not be saved. Please try again");
  };

  const openEdit = (s: StaffRow) => {
    setEditingId(s.id);
    setError(null);
    const p = s.profile ?? {};
    const validPreset = (PRESETS as readonly string[]).includes(s.preset)
      ? (s.preset as (typeof PRESETS)[number])
      : "receptionist";
    reset({
      name: s.name,
      phone: s.phone ?? "",
      email: s.email ?? "",
      preset: validPreset,
      accessLevel: (LEVELS as readonly string[]).includes(s.accessLevel)
        ? (s.accessLevel as (typeof LEVELS)[number])
        : "no_delete",
      revenueVisible: s.revenueVisible,
      salaryAmount: s.salaryAmount ?? undefined,
    });
    setSelectedSections(p.selectedSections?.length ? p.selectedSections : SECTION_ACCESS[validPreset] ?? SECTION_ACCESS.receptionist);
    setStaffAddress(p.address ?? "");
    setStaffJoinDate(p.joiningDate ?? "");
    setStaffGender(s.gender ?? "");
    setStaffDob(s.dob ?? "");
    setStaffBlood(p.bloodGroup ?? "");
    setStaffShift(p.shift ?? "full_day");
    setStaffEmpType(p.employmentType ?? "full_time");
    setStaffSalaryType(p.salaryType ?? "fixed");
    setStaffWeeklyOff(p.weeklyOff ?? "Sunday");
    setStaffEmName(p.emergencyName ?? "");
    setStaffEmPhone(p.emergencyPhone ?? "");
    setStaffEmRelation(p.emergencyRelation ?? "");
    setStaffBank(p.bankOrUpi ?? "");
    setStaffSpec(p.specialization ?? "");
    setStaffExp(p.experienceYears != null ? String(p.experienceYears) : "");
    setStaffCert(p.certifications ?? "");
    setStaffCertExpiry(p.certExpiry ?? "");
    setStaffMaxCap(p.maxCapacity != null ? String(p.maxCapacity) : "");
    setStaffComm(p.commissionPercent != null ? String(p.commissionPercent) : "");
    setStaffPerSession(p.perSessionRate != null ? String(p.perSessionRate) : "");
    setStaffDiscountLimit(String(s.storeDiscountLimit ?? 0));
    setStaffDocType(p.docType ?? "aadhaar");
    setStaffDocNum(p.docNumber ?? "");
    setStaffDocUrl(p.docUrl ?? "");
    setOpen(true);
  };

  const toggleActive = async (s: StaffRow) => {
    setError(null);
    setBusyId(s.id);
    const res = await setStaffActiveAction(s.id, !s.isActive);
    setBusyId(null);
    if (res.ok) router.refresh();
    else setError(res.error ?? "Could not update staff access");
  };

  return (
    <>
      <PageHeader
        eyebrow="Team"
        title="Staff"
        subtitle="Preset roles, permission levels and revenue visibility."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={toggleInsights}
            >
              {showInsights ? "Hide insights" : "Show all staff sections"}
            </Button>
            <Button
              onClick={() => {
                setEditingId(null);
                reset();
                resetExtraFields("receptionist");
                setOpen(true);
              }}
              disabled={!canManage}
              className={cn(!canManage && "hidden")}
            >
              <Plus className="h-4 w-4" /> Add staff
            </Button>
          </div>
        }
      />

      {/* Quick Stats + Alerts */}
      <div className="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="rounded-xl border border-white/[0.07] bg-[#0a0e13] px-4 py-3">
          <p className="text-[10px] font-semibold tracking-wider text-white/40 uppercase">Total staff</p>
          <p className="mt-1 text-xl font-bold text-white tabular-nums">
            {staffRows.filter((s) => s.isActive).length} active
            <span className="ml-1.5 text-xs font-normal text-white/40">/ {staffRows.length}</span>
          </p>
        </div>
        <div className="rounded-xl border border-white/[0.07] bg-[#0a0e13] px-4 py-3">
          <p className="text-[10px] font-semibold tracking-wider text-white/40 uppercase">Active trainers</p>
          <p className="mt-1 text-xl font-bold text-[#7cc4ff] tabular-nums">
            {staffRows.filter((s) => s.preset === "trainer" && s.isActive).length}
          </p>
        </div>
        <div className="rounded-xl border border-white/[0.07] bg-[#0a0e13] px-4 py-3">
          <p className="text-[10px] font-semibold tracking-wider text-white/40 uppercase">Monthly payroll</p>
          <p className="mt-1 text-xl font-bold text-emerald-400 tabular-nums">
            ₹{staffRows.filter((s) => s.isActive).reduce((a, b) => a + (b.salaryAmount ?? 0), 0).toLocaleString("en-IN")}
          </p>
        </div>
        <div className="rounded-xl border border-amber-400/20 bg-amber-400/[0.05] px-4 py-3">
          <p className="text-[10px] font-semibold tracking-wider text-amber-300/80 uppercase">Action needed</p>
          <p className="mt-1 text-xs font-medium text-amber-200 tabular-nums">
            {staffRows.filter((s) => !s.profile?.docUrl).length} missing docs · {staffRows.filter((s) => !s.profile?.bankOrUpi).length} missing Bank/UPI
          </p>
        </div>
      </div>

      {error && (
        <p className="mt-4 rounded-lg border border-[#ff4d4d]/30 bg-[#ff4d4d]/10 px-3.5 py-2.5 text-xs text-[#ff8a8a]">{error}</p>
      )}

      <div className="mt-5 grid gap-4 lg:grid-cols-3">
        <div className="overflow-hidden rounded-xl border border-white/[0.07] bg-[#0a0e13] lg:col-span-2">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.07] px-5 py-4">
            <div className="flex items-center gap-2">
              <UserCog className="h-4 w-4 text-[#0a8cff]" />
              <h2 className="font-accent text-[11px] font-bold tracking-[0.18em] text-white/60 uppercase">
                Team members ({filteredStaff.length} / {staffRows.length})
              </h2>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Input
                placeholder="Search name or phone…"
                value={staffSearch}
                onChange={(e) => setStaffSearch(e.target.value)}
                className="h-8 w-44 text-xs"
              />
              <select
                value={roleFilter}
                onChange={(e) => setRoleFilter(e.target.value)}
                className="h-8 rounded-lg border border-white/10 bg-[#0d131c] px-2 text-xs text-white/80"
              >
                <option value="all">All roles</option>
                {PRESETS.map((p) => (
                  <option key={p} value={p}>{p}</option>
                ))}
              </select>
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as "all" | "active" | "inactive")}
                className="h-8 rounded-lg border border-white/10 bg-[#0d131c] px-2 text-xs text-white/80"
              >
                <option value="all">All</option>
                <option value="active">Active</option>
                <option value="inactive">Inactive</option>
              </select>
            </div>
          </div>
          {filteredStaff.length === 0 ? (
            <p className="px-5 py-10 text-center text-[12px] text-white/30">No matching staff members.</p>
          ) : (
            <ul className="divide-y divide-white/[0.05]">
              {filteredStaff.map((s) => (
                <li key={s.id} className="px-5 py-4">
                  <div className="flex flex-wrap items-center gap-2.5">
                    {s.name.toLowerCase().includes("anshul") || s.preset === "manager" ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src="/images/founder-portrait.webp"
                        alt={s.name}
                        className="h-10 w-10 shrink-0 rounded-full border border-[#0a8cff]/40 object-cover"
                      />
                    ) : (
                      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-[#0a8cff]/30 bg-[#0a8cff]/10 text-[12px] font-bold text-[#7cc4ff]">
                        {s.name.split(" ").map((p) => p[0]).slice(0, 2).join("").toUpperCase()}
                      </span>
                    )}
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[13px] font-semibold text-white">{s.name}</p>
                      <p className="text-[11px] text-white/35">
                        {s.phone ? `+91 ${s.phone}` : "—"}
                        {s.email ? ` · ${s.email}` : ""}
                      </p>
                    </div>
                    <span className="rounded-md border border-[#0a8cff]/25 bg-[#0a8cff]/10 px-2 py-0.5 text-[10px] font-semibold uppercase text-[#7cc4ff]">
                      {s.preset}
                    </span>
                    <span className="rounded-md border border-white/10 px-2 py-0.5 text-[10px] text-white/45">
                      {s.accessLevel.replace("_", " ")}
                    </span>
                    <span
                      className={cn(
                        "rounded-md border px-2 py-0.5 text-[10px] font-semibold",
                        s.revenueVisible
                          ? "border-[#00e676]/25 bg-[#00e676]/10 text-[#7dffb8]"
                          : "border-[#ff4d4d]/25 bg-[#ff4d4d]/10 text-[#ff8a8a]"
                      )}
                    >
                      Revenue {s.revenueVisible ? "visible" : "hidden"}
                    </span>
                    {s.salaryAmount != null && (
                      <span className="rounded-md border border-white/10 px-2 py-0.5 text-[10px] text-white/55 tabular-nums">
                        ₹{s.salaryAmount.toLocaleString("en-IN")}/mo · {s.hoursThisMonth}h
                      </span>
                    )}
                  </div>
                  <div className="mt-2.5 flex flex-wrap gap-1">
                    {s.permissions.map((p) => (
                      <span key={p} className="rounded border border-white/[0.08] px-1.5 py-0.5 text-[9px] text-white/40">
                        {p}
                      </span>
                    ))}
                  </div>
                  <div className="mt-2.5 flex flex-wrap items-center gap-2">
                    {!s.isActive && (
                      <span className="rounded-md border border-[#ff4d4d]/30 bg-[#ff4d4d]/10 px-2 py-0.5 text-[10px] font-semibold text-[#ff8a8a]">
                        Inactive — login blocked
                      </span>
                    )}
                    <span className="rounded-md border border-white/10 px-2 py-0.5 text-[10px] text-white/45 capitalize">
                      {(s.profile?.shift ?? "full_day").replace("_", " ")} · {(s.profile?.employmentType ?? "full_time").replace("_", " ")}
                    </span>
                    {canManage && (
                      <button
                        type="button"
                        onClick={() => openEdit(s)}
                        className="rounded-md border border-white/10 px-2.5 py-1 text-[11px] font-semibold text-white/70 transition hover:bg-white/[0.06] hover:text-white"
                      >
                        Edit
                      </button>
                    )}
                    {!demo && (
                      <Link
                        href={`/owner/staff/${s.id}`}
                        className="rounded-md border border-[#0a8cff]/25 px-2.5 py-1 text-[11px] font-semibold text-[#7cc4ff] transition hover:bg-[#0a8cff]/10"
                      >
                        View profile
                      </Link>
                    )}
                    {s.phone && (
                      <>
                        <a
                          href={`tel:+91${s.phone.replace(/\D/g, "").slice(-10)}`}
                          className="inline-flex items-center gap-1 rounded-md border border-white/10 px-2 py-1 text-[11px] text-white/70 hover:text-white"
                        >
                          <Phone className="h-3 w-3 text-[#0a8cff]" /> Call
                        </a>
                        <a
                          href={`https://wa.me/91${s.phone.replace(/\D/g, "").slice(-10)}`}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 rounded-md border border-emerald-500/25 px-2 py-1 text-[11px] text-emerald-300 hover:bg-emerald-500/10"
                        >
                          <MessageCircle className="h-3 w-3" /> WhatsApp
                        </a>
                      </>
                    )}
                    {canManage && (
                      <button
                        type="button"
                        disabled={busyId === s.id}
                        onClick={() => toggleActive(s)}
                        className={cn(
                          "rounded-md border px-2.5 py-1 text-[11px] font-semibold transition disabled:opacity-50",
                          s.isActive
                            ? "border-[#ff4d4d]/30 text-[#ff8a8a] hover:bg-[#ff4d4d]/10"
                            : "border-emerald-500/30 text-emerald-300 hover:bg-emerald-500/10"
                        )}
                      >
                        {busyId === s.id ? "Saving…" : s.isActive ? "Deactivate" : "Reactivate"}
                      </button>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="overflow-hidden rounded-xl border border-white/[0.07] bg-[#0a0e13]">
          <div className="flex items-center gap-2 border-b border-white/[0.07] px-5 py-4">
            <History className="h-4 w-4 text-[#0a8cff]" />
            <h2 className="font-accent text-[11px] font-bold tracking-[0.18em] text-white/60 uppercase">
              Audit log
            </h2>
          </div>
          {audit.length === 0 ? (
            <p className="px-5 py-8 text-center text-[12px] text-white/30">
              No activity log yet. Entries will appear here as actions happen.
            </p>
          ) : (
            <ul className="divide-y divide-white/[0.05]">
              {audit.map((a) => (
                <li key={a.id} className="px-5 py-3 text-[12px]">
                  <p className="text-white/70">
                    <span className="font-semibold text-white">{a.actorName ?? "System"}</span>{" "}
                    {a.action} <span className="text-white/35">({a.entity})</span>
                  </p>
                  <p className="mt-0.5 text-[10px] text-white/30">{formatDateTimeIST(a.at)}</p>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      {demo && <p className="mt-3 text-[10px] text-white/30">Demo data · real staff will appear once DATABASE_URL is connected.</p>}

      {/* Collapsible Staff Insights & Operations */}
      <div className="mt-5 rounded-xl border border-white/[0.08] bg-[#0a0e13]">
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
          <div>
            <h3 className="text-[13px] font-semibold text-white">
              Staff Operations &amp; Insights
            </h3>
            <p className="text-[11px] text-white/40">
              Alerts, attendance &amp; shifts, payroll &amp; advances, trainer PT load, documents, permissions, leaves &amp; HR.
            </p>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={toggleInsights}
          >
            {showInsights ? "Hide details" : "Show all staff sections"}
          </Button>
        </div>

        {showInsights && (
          <div className="border-t border-white/[0.07] p-4 space-y-4">
            {/* Staff Alerts + Filters */}
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-400/25 bg-amber-400/10 px-3 py-2 text-[11px] text-amber-200">
              <span>
                <strong>Action needed:</strong> {staffRows.filter((s) => !s.salaryAmount).length} staff missing salary ·{" "}
                {staffRows.filter((s) => s.preset === "trainer").length} active trainers ·{" "}
                {staffRows.filter((s) => !s.isActive).length} inactive
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Input
                placeholder="Search staff name or phone…"
                value={staffSearch}
                onChange={(e) => setStaffSearch(e.target.value)}
                className="h-8 w-56 text-xs"
              />
              <select
                value={roleFilter}
                onChange={(e) => setRoleFilter(e.target.value)}
                className="h-8 rounded-lg border border-white/10 bg-[#0d131c] px-2.5 text-xs text-white/80"
              >
                <option value="all">All roles</option>
                {PRESETS.map((p) => (
                  <option key={p} value={p}>{p}</option>
                ))}
              </select>
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as "all" | "active" | "inactive")}
                className="h-8 rounded-lg border border-white/10 bg-[#0d131c] px-2.5 text-xs text-white/80"
              >
                <option value="all">All status</option>
                <option value="active">Active</option>
                <option value="inactive">Inactive</option>
              </select>
            </div>
            <div className="flex flex-wrap gap-1.5 border-b border-white/[0.07] pb-3">
              {(
                [
                  { id: "attendance", label: "Attendance & Shifts" },
                  { id: "payroll", label: "Payroll & Advances" },
                  { id: "trainers", label: "Trainers & PT Load" },
                  { id: "docs", label: "Documents & Certs" },
                  { id: "permissions", label: "Permissions Matrix" },
                  { id: "leaves", label: "Leaves & Weekly Off" },
                  { id: "hr", label: "Emergency & HR" },
                ] as const
              ).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setInsightTab(t.id)}
                  className={`rounded-lg px-3 py-1.5 text-[11px] font-medium transition-colors ${
                    insightTab === t.id
                      ? "bg-[#0a8cff]/20 text-[#7cc4ff] border border-[#0a8cff]/40"
                      : "bg-white/[0.03] text-white/55 border border-white/10 hover:text-white"
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            {insightTab === "attendance" && (
              <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                {filteredStaff.map((s) => (
                  <div key={s.id} className="rounded-lg border border-white/10 bg-white/[0.02] p-3">
                    <div className="flex items-center justify-between">
                      <p className="text-[13px] font-semibold text-white">{s.name}</p>
                      <span className={`text-[10px] font-semibold ${s.isActive ? "text-emerald-400" : "text-white/40"}`}>
                        {s.isActive ? "Active" : "Inactive"}
                      </span>
                    </div>
                    <p className="mt-0.5 text-[11px] text-white/45 capitalize">
                      {s.preset} · {(s.profile?.shift ?? "full_day").replace("_", " ")} shift · Week off: {s.profile?.weeklyOff ?? "Sunday"}
                    </p>
                    <p className="mt-2 text-[12px] text-[#7cc4ff] tabular-nums">{s.hoursThisMonth}h logged this month</p>
                  </div>
                ))}
              </div>
            )}

            {insightTab === "payroll" && (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-[12px]">
                  <thead className="border-b border-white/10 text-[10px] uppercase tracking-wider text-white/40">
                    <tr>
                      <th className="py-2">Staff</th>
                      <th className="py-2">Role</th>
                      <th className="py-2">Monthly Salary</th>
                      <th className="py-2">Type</th>
                      <th className="py-2">Bank / UPI</th>
                      <th className="py-2">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/[0.06]">
                    {filteredStaff.map((s) => {
                      const bankKey = `bank:${s.id}`;
                      const shown = !!revealSensitive[bankKey];
                      return (
                        <tr key={s.id}>
                          <td className="py-2 font-medium text-white">{s.name}</td>
                          <td className="py-2 capitalize text-white/60">{s.preset}</td>
                          <td className="py-2 text-white tabular-nums">
                            {s.salaryAmount ? `₹${Number(s.salaryAmount).toLocaleString("en-IN")}` : "—"}
                          </td>
                          <td className="py-2 capitalize text-white/60">
                            {(s.profile?.salaryType ?? "fixed").replace("_", " + ")}
                          </td>
                          <td className="py-2 text-white/70">
                            {s.profile?.bankOrUpi ? (
                              <button
                                type="button"
                                onClick={() =>
                                  setRevealSensitive((prev) => ({ ...prev, [bankKey]: !prev[bankKey] }))
                                }
                                className="inline-flex items-center gap-1.5 text-[11px] hover:text-white"
                              >
                                <span className="font-mono">
                                  {shown ? s.profile.bankOrUpi : maskSensitive(s.profile.bankOrUpi)}
                                </span>
                                {shown ? <EyeOff className="h-3 w-3 text-white/40" /> : <Eye className="h-3 w-3 text-[#0a8cff]" />}
                              </button>
                            ) : (
                              <span className="text-amber-300">Missing</span>
                            )}
                          </td>
                          <td className={`py-2 ${s.isActive ? "text-emerald-400" : "text-rose-400"}`}>
                            {s.isActive ? "Active" : "Inactive"}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}

            {insightTab === "trainers" && (
              <div className="grid gap-2.5 sm:grid-cols-2">
                {filteredStaff.filter((s) => s.preset === "trainer").length === 0 ? (
                  <p className="text-xs text-white/45">No trainers matching current filters.</p>
                ) : (
                  filteredStaff
                    .filter((s) => s.preset === "trainer")
                    .map((t) => (
                      <div key={t.id} className="rounded-lg border border-white/10 bg-white/[0.02] p-3">
                        <div className="flex items-center justify-between">
                          <p className="text-[13px] font-semibold text-white">{t.name}</p>
                          <span className="text-[10px] text-[#7cc4ff]">
                            {t.profile?.experienceYears != null ? `${t.profile.experienceYears} yrs exp` : "Trainer"}
                          </span>
                        </div>
                        <p className="mt-0.5 text-[11px] text-white/50">
                          {t.profile?.specialization || "General Fitness & Strength"}
                          {t.profile?.maxCapacity ? ` · Max ${t.profile.maxCapacity} PT clients` : ""}
                        </p>
                        <p className="mt-1.5 text-[11px] text-white/60">
                          Certs: {t.profile?.certifications || "—"}
                          {t.profile?.certExpiry ? ` (Exp: ${t.profile.certExpiry})` : ""}
                        </p>
                        <p className="mt-1.5 text-[11px] text-[#7cc4ff]">
                          Hours: {t.hoursThisMonth}h · PT Commission: {t.profile?.commissionPercent != null ? `${t.profile.commissionPercent}%` : "Not set"}
                          {t.profile?.perSessionRate != null ? ` · ₹${t.profile.perSessionRate}/session` : ""}
                        </p>
                      </div>
                    ))
                )}
              </div>
            )}

            {insightTab === "docs" && (
              <div className="space-y-2 text-[12px] text-white/60">
                {filteredStaff.map((s) => {
                  const docKey = `doc:${s.id}`;
                  const shown = !!revealSensitive[docKey];
                  return (
                    <div key={s.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-white/10 bg-white/[0.02] px-3 py-2">
                      <div>
                        <span className="font-medium text-white">{s.name}</span>
                        <span className="ml-2 text-[11px] uppercase text-white/45">
                          {s.profile?.docType ?? "Aadhaar"}
                        </span>
                        {s.profile?.docNumber && (
                          <button
                            type="button"
                            onClick={() =>
                              setRevealSensitive((prev) => ({ ...prev, [docKey]: !prev[docKey] }))
                            }
                            className="ml-2 inline-flex items-center gap-1 font-mono text-[11px] text-[#7cc4ff]"
                          >
                            {shown ? s.profile.docNumber : maskSensitive(s.profile.docNumber)}
                            {shown ? <EyeOff className="h-3 w-3" /> : <Eye className="h-3 w-3" />}
                          </button>
                        )}
                      </div>
                      <div className="flex items-center gap-2">
                        {s.profile?.docUrl ? (
                          <a
                            href={s.profile.docUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="rounded border border-emerald-400/30 bg-emerald-400/10 px-2 py-0.5 text-[11px] text-emerald-300 hover:bg-emerald-400/20"
                          >
                            ✓ View file
                          </a>
                        ) : (
                          <button
                            type="button"
                            onClick={() => openEdit(s)}
                            className="rounded border border-amber-400/30 bg-amber-400/10 px-2 py-0.5 text-[11px] text-amber-300 hover:bg-amber-400/20"
                          >
                            + Upload doc
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {insightTab === "permissions" && (
              <div className="space-y-2">
                {filteredStaff.map((s) => (
                  <div key={s.id} className="rounded-lg border border-white/10 bg-white/[0.02] p-3">
                    <div className="flex items-center justify-between">
                      <span className="text-[13px] font-semibold text-white">{s.name}</span>
                      <span className="text-[11px] capitalize text-[#7cc4ff]">
                        {s.preset} · {s.accessLevel.replace("_", " ")} · Max store disc {s.storeDiscountLimit}%
                      </span>
                    </div>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {(s.profile?.selectedSections?.length
                        ? s.profile.selectedSections
                        : SECTION_ACCESS[s.preset] ?? SECTION_ACCESS.receptionist
                      ).map((sec) => (
                        <span key={sec} className="rounded border border-white/10 bg-white/[0.03] px-2 py-0.5 text-[10px] text-white/70">
                          ✓ {sec}
                        </span>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}

            {insightTab === "leaves" && (
              <div className="space-y-2 text-[12px] text-white/60">
                {filteredStaff.map((s) => (
                  <div key={s.id} className="flex items-center justify-between rounded-lg border border-white/10 bg-white/[0.02] px-3 py-2">
                    <span className="font-medium text-white">{s.name}</span>
                    <span className="text-[11px] text-white/50">
                      Weekly off: {s.profile?.weeklyOff ?? "Sunday"} · Shift: {(s.profile?.shift ?? "full_day").replace("_", " ")} · Joined: {s.profile?.joiningDate || "—"}
                    </span>
                  </div>
                ))}
              </div>
            )}

            {insightTab === "hr" && (
              <div className="grid gap-2.5 sm:grid-cols-2">
                {filteredStaff.map((s) => (
                  <div key={s.id} className="rounded-lg border border-white/10 bg-white/[0.02] p-3">
                    <div className="flex items-center justify-between">
                      <p className="text-[13px] font-semibold text-white">{s.name}</p>
                      {s.profile?.bloodGroup && (
                        <span className="rounded border border-rose-400/30 bg-rose-400/10 px-1.5 py-0.5 text-[10px] font-semibold text-rose-300">
                          {s.profile.bloodGroup}
                        </span>
                      )}
                    </div>
                    <p className="mt-0.5 text-[11px] text-white/50">
                      Phone: {s.phone || "—"} · Email: {s.email || "—"} · DOB: {s.dob || "—"}
                    </p>
                    <p className="mt-1 text-[11px] text-white/45">Address: {s.profile?.address || "—"}</p>
                    <div className="mt-1.5 flex items-center justify-between text-[11px]">
                      <span className="text-white/50">
                        Emergency: {s.profile?.emergencyName || "—"}
                        {s.profile?.emergencyRelation ? ` (${s.profile.emergencyRelation})` : ""}
                      </span>
                      {s.profile?.emergencyPhone && (
                        <a
                          href={`tel:+91${s.profile.emergencyPhone.replace(/\D/g, "").slice(-10)}`}
                          className="inline-flex items-center gap-1 font-medium text-[#7cc4ff] hover:underline"
                        >
                          <Phone className="h-3 w-3" /> {s.profile.emergencyPhone}
                        </a>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      <Dialog
        open={open}
        onOpenChange={(v) => {
          setOpen(v);
          if (!v) setEditingId(null);
        }}
      >
        <DialogModalContent className="max-w-2xl">
          <DialogTitle className="flex items-center gap-2 text-[19px] font-semibold tracking-[-0.02em]">
            <ShieldCheck className="h-5 w-5 text-[#0a8cff]" /> {editingId ? "Edit Staff" : "Add Staff"}
          </DialogTitle>
          <p className="mt-1 text-xs text-white/40">Staff log in with phone OTP. No password needed.</p>

          <form onSubmit={handleSubmit(submit)} className="mt-5 space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <Label htmlFor="st-name">Name</Label>
                <Input id="st-name" placeholder="Staff name" {...register("name")} />
                {errors.name && <p className="mt-1 text-[11px] text-[#ff8a8a]">{errors.name.message}</p>}
              </div>
              <div>
                <Label htmlFor="st-phone">Phone</Label>
                <Input id="st-phone" inputMode="numeric" maxLength={10} placeholder="98765 43210" {...register("phone")} />
                {errors.phone && <p className="mt-1 text-[11px] text-[#ff8a8a]">{errors.phone.message}</p>}
              </div>
              <div>
                <Label htmlFor="st-email">Email (optional)</Label>
                <Input id="st-email" type="email" placeholder="optional" {...register("email")} />
              </div>
              <div>
                <Label htmlFor="st-preset">Preset role</Label>
                <select id="st-preset" className={SELECT_CLASS} {...register("preset")}>
                  {PRESETS.map((p) => (
                    <option key={p} value={p}>{p}</option>
                  ))}
                </select>
              </div>
              <div>
                <Label htmlFor="st-level">Access level</Label>
                <select id="st-level" className={SELECT_CLASS} {...register("accessLevel")}>
                  <option value="full">Full Access</option>
                  <option value="add_only">Add Only</option>
                  <option value="edit_only">Edit Only</option>
                  <option value="no_delete">No Delete</option>
                </select>
              </div>
              <label className="flex items-center gap-2.5 self-end pb-2 text-[12px] text-white/60">
                <input type="checkbox" className="h-4 w-4 accent-[#0a8cff]" {...register("revenueVisible")} />
                Can view revenue reports
              </label>
              <div>
                <Label htmlFor="st-salary">Salary (₹/month, optional)</Label>
                <Input id="st-salary" type="number" min={0} placeholder="18000" {...register("salaryAmount", { valueAsNumber: true })} />
              </div>
              <div>
                <Label htmlFor="st-join">Joining date (optional)</Label>
                <Input id="st-join" type="date" value={staffJoinDate} onChange={(e) => setStaffJoinDate(e.target.value)} />
              </div>
              <div>
                <Label htmlFor="st-gender">Gender</Label>
                <select id="st-gender" className={SELECT_CLASS} value={staffGender} onChange={(e) => setStaffGender(e.target.value)}>
                  <option value="">Select</option>
                  <option value="male">Male</option>
                  <option value="female">Female</option>
                  <option value="other">Other</option>
                </select>
              </div>
              <div>
                <Label htmlFor="st-dob">Date of birth</Label>
                <Input id="st-dob" type="date" value={staffDob} onChange={(e) => setStaffDob(e.target.value)} />
              </div>
              <div>
                <Label htmlFor="st-blood">Blood group</Label>
                <select id="st-blood" className={SELECT_CLASS} value={staffBlood} onChange={(e) => setStaffBlood(e.target.value)}>
                  <option value="">Select</option>
                  {["A+", "A-", "B+", "B-", "O+", "O-", "AB+", "AB-"].map((bg) => (
                    <option key={bg} value={bg}>{bg}</option>
                  ))}
                </select>
              </div>
              <div>
                <Label htmlFor="st-shift">Shift timing</Label>
                <select id="st-shift" className={SELECT_CLASS} value={staffShift} onChange={(e) => setStaffShift(e.target.value)}>
                  <option value="morning">Morning (6 AM – 12 PM)</option>
                  <option value="evening">Evening (4 PM – 10 PM)</option>
                  <option value="full_day">Full day</option>
                  <option value="custom">Custom</option>
                </select>
              </div>
              <div>
                <Label htmlFor="st-emp">Employment type</Label>
                <select id="st-emp" className={SELECT_CLASS} value={staffEmpType} onChange={(e) => setStaffEmpType(e.target.value)}>
                  <option value="full_time">Full-time</option>
                  <option value="part_time">Part-time</option>
                  <option value="contract">Contract</option>
                  <option value="freelance">Freelance</option>
                </select>
              </div>
              <div>
                <Label htmlFor="st-saltype">Salary type</Label>
                <select id="st-saltype" className={SELECT_CLASS} value={staffSalaryType} onChange={(e) => setStaffSalaryType(e.target.value)}>
                  <option value="fixed">Fixed monthly</option>
                  <option value="per_session">Per session</option>
                  <option value="fixed_commission">Fixed + Commission</option>
                </select>
              </div>
              <div>
                <Label htmlFor="st-off">Weekly off day</Label>
                <select id="st-off" className={SELECT_CLASS} value={staffWeeklyOff} onChange={(e) => setStaffWeeklyOff(e.target.value)}>
                  {["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"].map((d) => (
                    <option key={d} value={d}>{d}</option>
                  ))}
                </select>
              </div>
              <div>
                <Label htmlFor="st-disc">Max Store discount %</Label>
                <Input id="st-disc" type="number" min={0} max={100} placeholder="e.g. 5" value={staffDiscountLimit} onChange={(e) => setStaffDiscountLimit(e.target.value)} />
              </div>
              <div>
                <Label htmlFor="st-em-name">Emergency contact name</Label>
                <Input id="st-em-name" placeholder="Contact person" value={staffEmName} onChange={(e) => setStaffEmName(e.target.value)} />
              </div>
              <div>
                <Label htmlFor="st-em-phone">Emergency contact phone</Label>
                <Input id="st-em-phone" inputMode="numeric" maxLength={10} placeholder="98765 43210" value={staffEmPhone} onChange={(e) => setStaffEmPhone(e.target.value)} />
              </div>
              <div>
                <Label htmlFor="st-em-rel">Emergency relation</Label>
                <Input id="st-em-rel" placeholder="Father / Spouse…" value={staffEmRelation} onChange={(e) => setStaffEmRelation(e.target.value)} />
              </div>
              <div>
                <Label htmlFor="st-bank">Bank A/C + IFSC or UPI ID</Label>
                <Input id="st-bank" placeholder="UPI ID or Account / IFSC" value={staffBank} onChange={(e) => setStaffBank(e.target.value)} />
              </div>
              {watch("preset") === "trainer" && (
                <>
                  <div>
                    <Label htmlFor="st-spec">Specialization</Label>
                    <Input id="st-spec" placeholder="Strength, Fat loss, Yoga, CrossFit…" value={staffSpec} onChange={(e) => setStaffSpec(e.target.value)} />
                  </div>
                  <div>
                    <Label htmlFor="st-exp">Experience (years)</Label>
                    <Input id="st-exp" type="number" min={0} placeholder="3" value={staffExp} onChange={(e) => setStaffExp(e.target.value)} />
                  </div>
                  <div>
                    <Label htmlFor="st-cert">Certifications</Label>
                    <Input id="st-cert" placeholder="ACE, NASM, ISSA…" value={staffCert} onChange={(e) => setStaffCert(e.target.value)} />
                  </div>
                  <div>
                    <Label htmlFor="st-cert-exp">Certification expiry</Label>
                    <Input id="st-cert-exp" type="date" value={staffCertExpiry} onChange={(e) => setStaffCertExpiry(e.target.value)} />
                  </div>
                  <div>
                    <Label htmlFor="st-comm">Commission %</Label>
                    <Input id="st-comm" type="number" min={0} max={100} placeholder="20" value={staffComm} onChange={(e) => setStaffComm(e.target.value)} />
                  </div>
                  <div>
                    <Label htmlFor="st-sess">Per session rate (₹)</Label>
                    <Input id="st-sess" type="number" min={0} placeholder="500" value={staffPerSession} onChange={(e) => setStaffPerSession(e.target.value)} />
                  </div>
                  <div>
                    <Label htmlFor="st-cap">Max PT clients capacity</Label>
                    <Input id="st-cap" type="number" min={1} placeholder="25" value={staffMaxCap} onChange={(e) => setStaffMaxCap(e.target.value)} />
                  </div>
                </>
              )}
              <div className="sm:col-span-2">
                <Label htmlFor="st-addr">Address (optional)</Label>
                <Input id="st-addr" placeholder="Full residential address" value={staffAddress} onChange={(e) => setStaffAddress(e.target.value)} />
              </div>
              <div className="sm:col-span-2">
                <Label htmlFor="st-doc">ID / Document (optional)</Label>
                <div className="mt-1 flex flex-wrap items-center gap-2">
                  <select
                    value={staffDocType}
                    onChange={(e) => setStaffDocType(e.target.value)}
                    className="h-9 rounded-lg border border-white/10 bg-[#0d131c] px-2.5 text-xs text-white/80"
                  >
                    <option value="aadhaar">Aadhaar</option>
                    <option value="pan">PAN</option>
                    <option value="dl">Driving License</option>
                    <option value="certificate">Certificate</option>
                  </select>
                  <Input
                    className="w-36"
                    placeholder="Last 4 / No."
                    value={staffDocNum}
                    onChange={(e) => setStaffDocNum(e.target.value)}
                  />
                  <Input
                    id="st-doc"
                    className="flex-1"
                    placeholder="Upload document or paste link"
                    value={staffDocUrl}
                    onChange={(e) => setStaffDocUrl(e.target.value)}
                  />
                  <label className="inline-flex h-9 shrink-0 cursor-pointer items-center rounded-lg border border-white/15 bg-white/[0.04] px-3 text-xs font-medium text-white/80 hover:bg-white/[0.08]">
                    {uploadingDoc ? "Uploading…" : "Upload"}
                    <input
                      type="file"
                      accept="image/*,.pdf"
                      className="hidden"
                      disabled={uploadingDoc}
                      onChange={async (e) => {
                        const file = e.target.files?.[0];
                        if (!file) return;
                        setUploadingDoc(true);
                        try {
                          const dataUrl = await new Promise<string>((res, rej) => {
                            const r = new FileReader();
                            r.onload = () => res(String(r.result));
                            r.onerror = () => rej(new Error("read failed"));
                            r.readAsDataURL(file);
                          });
                          const resp = await fetch("/api/v1/media/upload", {
                            method: "POST",
                            headers: { "Content-Type": "application/json" },
                            body: JSON.stringify({ dataUrl, kind: "staff-doc", folder: "freak-gym/staff" }),
                          });
                          const json = (await resp.json().catch(() => ({}))) as { url?: string };
                          if (resp.ok && json.url) setStaffDocUrl(json.url);
                        } finally {
                          setUploadingDoc(false);
                        }
                      }}
                    />
                  </label>
                </div>
              </div>
              <div className="sm:col-span-2 rounded-xl border border-white/10 bg-white/[0.02] p-3">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-white/50">
                    Section access (click to toggle)
                  </p>
                  <button
                    type="button"
                    onClick={() =>
                      setSelectedSections(
                        SECTION_ACCESS[watch("preset") || "receptionist"] ?? SECTION_ACCESS.receptionist
                      )
                    }
                    className="text-[10px] font-medium text-[#7cc4ff] hover:underline"
                  >
                    Reset to {watch("preset") || "receptionist"} defaults
                  </button>
                </div>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {ALL_SECTIONS.map((sec) => {
                    const active = selectedSections.includes(sec);
                    return (
                      <button
                        key={sec}
                        type="button"
                        onClick={() =>
                          setSelectedSections((prev) =>
                            prev.includes(sec) ? prev.filter((x) => x !== sec) : [...prev, sec]
                          )
                        }
                        className={`rounded-md border px-2 py-0.5 text-[11px] font-medium transition-colors ${
                          active
                            ? "border-[#0a8cff]/40 bg-[#0a8cff]/15 text-[#7cc4ff]"
                            : "border-white/10 bg-white/[0.02] text-white/40 hover:text-white/70"
                        }`}
                      >
                        {active ? "✓ " : "+ "}
                        {sec}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
            {error && (
              <p className="rounded-lg border border-[#ff4d4d]/30 bg-[#ff4d4d]/10 px-3 py-2 text-xs text-[#ff8a8a]">{error}</p>
            )}
            <Button type="submit" disabled={isSubmitting} className="w-full" size="lg">
              {isSubmitting ? "Saving…" : editingId ? "Save changes" : "Add staff"}
            </Button>
          </form>
        </DialogModalContent>
      </Dialog>
    </>
  );
}
