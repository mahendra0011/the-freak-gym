"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useForm, type Resolver } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { History, Plus, ShieldCheck, UserCog } from "lucide-react";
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

export default function StaffBoard({
  staffRows,
  audit,
  demo = false,
}: {
  staffRows: StaffRow[];
  audit: AuditRow[];
  demo?: boolean;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<z.infer<typeof schema>>({
    resolver: zodResolver(schema) as unknown as Resolver<z.infer<typeof schema>>,
    defaultValues: { preset: "receptionist", accessLevel: "no_delete", revenueVisible: false, name: "", phone: "", email: "" },
  });

  const submit = async (data: z.infer<typeof schema>) => {
    setError(null);
    const res = editingId
      ? await updateStaffAction({ staffId: editingId, ...data })
      : await createStaffAction(data);
    if (res.ok) {
      setOpen(false);
      setEditingId(null);
      reset();
      router.refresh();
    } else setError(res.error ?? "Staff could not be saved. Please try again");
  };

  const openEdit = (s: StaffRow) => {
    setEditingId(s.id);
    setError(null);
    reset({
      name: s.name,
      phone: s.phone ?? "",
      email: s.email ?? "",
      preset: (PRESETS as readonly string[]).includes(s.preset) ? (s.preset as (typeof PRESETS)[number]) : "receptionist",
      accessLevel: (LEVELS as readonly string[]).includes(s.accessLevel)
        ? (s.accessLevel as (typeof LEVELS)[number])
        : "no_delete",
      revenueVisible: s.revenueVisible,
      salaryAmount: s.salaryAmount ?? undefined,
    });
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
          <Button
            onClick={() => {
              setEditingId(null);
              reset();
              setOpen(true);
            }}
          >
            <Plus className="h-4 w-4" /> Add staff
          </Button>
        }
      />

      {error && (
        <p className="mt-4 rounded-lg border border-[#ff4d4d]/30 bg-[#ff4d4d]/10 px-3.5 py-2.5 text-xs text-[#ff8a8a]">{error}</p>
      )}

      <div className="mt-5 grid gap-4 lg:grid-cols-3">
        <div className="overflow-hidden rounded-xl border border-white/[0.07] bg-[#0a0e13] lg:col-span-2">
          <div className="flex items-center gap-2 border-b border-white/[0.07] px-5 py-4">
            <UserCog className="h-4 w-4 text-[#0a8cff]" />
            <h2 className="font-accent text-[11px] font-bold tracking-[0.18em] text-white/60 uppercase">
              Team members ({staffRows.length})
            </h2>
          </div>
          {staffRows.length === 0 ? (
            <p className="px-5 py-10 text-center text-[12px] text-white/30">No staff yet. Add your first staff member.</p>
          ) : (
            <ul className="divide-y divide-white/[0.05]">
              {staffRows.map((s) => (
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
                    <button
                      type="button"
                      onClick={() => openEdit(s)}
                      className="rounded-md border border-white/10 px-2.5 py-1 text-[11px] font-semibold text-white/70 transition hover:bg-white/[0.06] hover:text-white"
                    >
                      Edit
                    </button>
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

      <Dialog
        open={open}
        onOpenChange={(v) => {
          setOpen(v);
          if (!v) setEditingId(null);
        }}
      >
        <DialogModalContent>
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
