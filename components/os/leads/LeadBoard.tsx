"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useForm, type Resolver } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Plus, Target } from "lucide-react";
import {
  Dialog,
  DialogModalContent,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import PageHeader from "@/components/os/PageHeader";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { formatDateIST } from "@/lib/os/format";
import { todayIST } from "@/lib/os/membership";
import {
  LEAD_STAGES,
  LEAD_STAGE_LABEL,
  LEAD_TEMPERATURES,
  leadSchema,
  type LeadValues,
} from "@/lib/os/lead-schema";
import { createLeadAction, moveLeadStageAction, startTrialAction } from "@/app/actions/leads";
import type { LeadRow } from "@/lib/os/leads";
import { cn } from "@/lib/utils";

const TEMP_STYLE: Record<string, string> = {
  hot: "border-[#ff4d4d]/30 bg-[#ff4d4d]/10 text-[#ff8a8a]",
  warm: "border-amber-400/30 bg-amber-400/10 text-amber-300",
  cold: "border-[#0a8cff]/30 bg-[#0a8cff]/10 text-[#7cc4ff]",
};

function sourceBadge(source: string | null | undefined) {
  const s = (source || "walk-in").trim().toLowerCase();
  if (s.includes("insta")) return { label: source || "Instagram", cls: "border-pink-400/30 bg-pink-500/10 text-pink-300" };
  if (s.includes("ref")) return { label: source || "Referral", cls: "border-emerald-400/30 bg-emerald-500/10 text-emerald-300" };
  if (s.includes("web") || s.includes("site")) return { label: source || "Website", cls: "border-cyan-400/30 bg-cyan-500/10 text-cyan-300" };
  if (s.includes("goog")) return { label: source || "Google", cls: "border-amber-400/30 bg-amber-500/10 text-amber-300" };
  return { label: source || "Walk-in", cls: "border-[#0a8cff]/30 bg-[#0a8cff]/10 text-[#7cc4ff]" };
}

const SELECT_CLASS =
  "flex h-10 w-full rounded-lg border border-input bg-secondary/60 px-3.5 py-2 text-sm text-foreground transition-colors focus:border-primary focus:bg-secondary focus-visible:outline-none";

export default function LeadBoard({
  leads,
  demo = false,
}: {
  leads: LeadRow[];
  demo?: boolean;
}) {
  const router = useRouter();
  const [addOpen, setAddOpen] = useState(false);
  const [tempFilter, setTempFilter] = useState<string>("all");
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<LeadValues>({
    resolver: zodResolver(leadSchema) as unknown as Resolver<LeadValues>,
    defaultValues: {
      temperature: "warm",
      name: "",
      phone: "",
      source: "",
      interest: "",
      followUpDate: "",
      notes: "",
    },
  });

  const visible = leads.filter(
    (l) => tempFilter === "all" || l.temperature === tempFilter
  );

  const submit = async (data: LeadValues) => {
    setError(null);
    const res = await createLeadAction(data);
    if (res.ok) {
      setAddOpen(false);
      reset();
      router.refresh();
    } else {
      setError(res.error ?? "Lead could not be saved. Please try again");
    }
  };

  const move = (lead: LeadRow, stage: string) => {
    setError(null);
    setBusyId(lead.id);
    startTransition(async () => {
      const res = await moveLeadStageAction(lead.id, stage);
      setBusyId(null);
      if (res.ok) router.refresh();
      else setError(res.error ?? "Stage could not be updated. Please try again");
    });
  };

  const startTrial = (lead: LeadRow) => {
    setError(null);
    setBusyId(lead.id);
    startTransition(async () => {
      const res = await startTrialAction(lead.id);
      setBusyId(null);
      if (res.ok) router.refresh();
      else setError(res.error ?? "Trial could not be started. Please try again");
    });
  };

  return (
    <>
      <PageHeader
        eyebrow="Pipeline"
        title={
          <>
            Leads{" "}
            <span className="rounded-full bg-os-raised px-2.5 py-1 align-middle text-[11px] font-medium text-os-muted tabular-nums normal-case">
              {leads.length}
            </span>
          </>
        }
        subtitle="From new enquiry to joined — pipeline with temperature tags."
        actions={
          <div className="flex items-center gap-2">
          <div className="os-segmented">
            {["all", ...LEAD_TEMPERATURES].map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setTempFilter(t)}
                data-active={tempFilter === t}
                className="os-segmented-item uppercase"
              >
                {t}
              </button>
            ))}
          </div>
          <Button onClick={() => setAddOpen(true)}>
            <Plus className="h-4 w-4" /> Add lead
          </Button>
          <a href="/api/v1/leads/export" className="os-btn os-btn-secondary os-btn-sm">
            Export CSV
          </a>
          </div>
        }
      />

      {error && (
        <p className="mt-4 rounded-lg border border-[#ff4d4d]/30 bg-[#ff4d4d]/10 px-3.5 py-2.5 text-xs text-[#ff8a8a]">
          {error}
        </p>
      )}

      <div className="relative mt-4 overflow-hidden rounded-2xl border border-os-line bg-os-surface">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/images/generated/crm-leads-banner.jpg"
          alt="Gym reception walk-in enquiries"
          className="h-28 w-full object-cover opacity-50 sm:h-36"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-[#05070a] via-[#05070a]/75 to-transparent" />
        <div className="absolute inset-0 flex flex-col justify-center px-5">
          <p className="text-[10px] font-bold tracking-[0.18em] text-[#7cc4ff] uppercase">
            Walk-ins &amp; Social CRM
          </p>
          <p className="mt-1 text-base font-semibold text-white sm:text-lg">
            Enquiry to Admission Pipeline
          </p>
          <p className="mt-0.5 text-[11px] text-white/60">
            Track walk-ins, Instagram DMs, website leads, and 1-tap trial conversions.
          </p>
        </div>
      </div>

      <div className="mt-5 flex gap-3 overflow-x-auto pb-2">
        {LEAD_STAGES.map((stage) => {
          const items = visible.filter((l) => l.stage === stage);
          return (
            <div
              key={stage}
              className="w-[228px] shrink-0 rounded-xl border border-os-line bg-os-surface"
            >
              <div className="flex items-center justify-between border-b border-os-line px-3 py-2.5">
                <span className="flex items-center gap-1.5 text-[10px] font-semibold tracking-[0.08em] text-os-secondary uppercase">
                  <span className="h-1.5 w-1.5 rounded-full bg-os-accent" />
                  {LEAD_STAGE_LABEL[stage]}
                </span>
                <span className="rounded-full bg-os-raised px-1.5 text-[10px] text-os-muted tabular-nums">
                  {items.length}
                </span>
              </div>

              <div className="space-y-2 p-2">
                {items.length === 0 ? (
                  <p className="px-2 py-5 text-center text-[10px] text-os-muted">
                    Empty
                  </p>
                ) : (
                  items.map((lead) => {
                    const due =
                      lead.followUpDate &&
                      lead.followUpDate <= todayIST() &&
                      stage !== "joined" &&
                      stage !== "lost";
                    const src = sourceBadge(lead.source);
                    const initials = lead.name
                      .split(" ")
                      .map((p) => p[0])
                      .slice(0, 2)
                      .join("")
                      .toUpperCase();
                    return (
                      <div
                        key={lead.id}
                        className="rounded-lg border border-os-line bg-os-inset/50 p-2.5 transition-colors hover:border-os-line-strong hover:bg-os-raised/60"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex min-w-0 items-center gap-2">
                            {/* Lead rows contain no photo field; use the generated brand avatar as a consistent fallback. */}
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                              src="/images/generated/lead-visitor-avatar.svg"
                              alt=""
                              className="h-7 w-7 shrink-0 rounded-full border border-[#0a8cff]/30 bg-[#0a8cff]/10 object-cover"
                              title={initials}
                            />
                            <div className="min-w-0">
                              <p className="truncate text-[12px] font-semibold text-os-text">
                                {lead.name}
                              </p>
                              <span
                                className={cn(
                                  "mt-0.5 inline-block rounded border px-1.5 py-px text-[9px] font-semibold",
                                  src.cls
                                )}
                              >
                                {src.label}
                              </span>
                            </div>
                          </div>
                          <span
                            className={cn(
                              "shrink-0 rounded border px-1.5 py-0.5 text-[9px] font-bold uppercase",
                              TEMP_STYLE[lead.temperature] ?? TEMP_STYLE.warm
                            )}
                          >
                            {lead.temperature}
                          </span>
                        </div>
                        <p className="mt-0.5 text-[10px] text-white/35">
                          +91 {lead.phone}
                        </p>
                        {lead.interest && (
                          <p className="mt-1 truncate text-[10px] text-white/40">
                            {lead.interest}
                          </p>
                        )}
                        {lead.followUpDate && (
                          <p
                            className={cn(
                              "mt-1 text-[10px]",
                              due ? "text-[#ff8a8a]" : "text-white/30"
                            )}
                          >
                            Follow-up {formatDateIST(lead.followUpDate)}
                            {due ? " · due" : ""}
                          </p>
                        )}

                        <select
                          value={lead.stage}
                          disabled={pending && busyId === lead.id}
                          onChange={(e) => move(lead, e.target.value)}
                          aria-label={`Move ${lead.name}`}
                          className="mt-2 h-7 w-full rounded-md border border-white/[0.08] bg-[#05070a] px-1.5 text-[10px] text-white/60 focus:border-[#0a8cff]/50 focus:outline-none"
                        >
                          {LEAD_STAGES.map((s) => (
                            <option key={s} value={s}>
                              {LEAD_STAGE_LABEL[s]}
                            </option>
                          ))}
                        </select>

                        {(stage === "new" || stage === "contacted" || stage === "trial_booked") && (
                          <button
                            type="button"
                            disabled={pending && busyId === lead.id}
                            onClick={() => startTrial(lead)}
                            className="mt-2 w-full rounded-md border border-[#00e676]/30 bg-[#00e676]/10 py-1.5 text-[10px] font-semibold text-[#7dffb8] transition hover:bg-[#00e676]/20 disabled:opacity-50"
                          >
                            Start 3-day free trial
                          </button>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          );
        })}
      </div>

      {demo && (
        <p className="mt-2 text-[10px] text-white/30">
          Demo leads · the real pipeline will appear once DATABASE_URL is connected.
        </p>
      )}

      <Dialog open={addOpen} onOpenChange={setAddOpen}>
        <DialogModalContent>
          <DialogTitle className="text-[19px] font-semibold tracking-[-0.02em]">
            New Lead
          </DialogTitle>

          <form onSubmit={handleSubmit(submit)} className="mt-5 space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <Label htmlFor="lead-name">Name *</Label>
                <Input id="lead-name" placeholder="Enquiry name" {...register("name")} />
                {errors.name && (
                  <p className="mt-1 text-[11px] text-[#ff8a8a]">{errors.name.message}</p>
                )}
              </div>

              <div>
                <Label htmlFor="lead-phone">Phone *</Label>
                <Input
                  id="lead-phone"
                  inputMode="numeric"
                  maxLength={10}
                  placeholder="98765 43210"
                  {...register("phone")}
                />
                {errors.phone && (
                  <p className="mt-1 text-[11px] text-[#ff8a8a]">{errors.phone.message}</p>
                )}
              </div>

              <div>
                <Label htmlFor="lead-temp">Temperature</Label>
                <select id="lead-temp" className={SELECT_CLASS} {...register("temperature")}>
                  {LEAD_TEMPERATURES.map((t) => (
                    <option key={t} value={t}>
                      {t.toUpperCase()}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <Label htmlFor="lead-followup">Follow-up date</Label>
                <Input id="lead-followup" type="date" {...register("followUpDate")} />
              </div>

              <div>
                <Label htmlFor="lead-source">Source</Label>
                <Input id="lead-source" placeholder="Walk-in / Instagram…" {...register("source")} />
              </div>

              <div>
                <Label htmlFor="lead-interest">Interested in</Label>
                <Input id="lead-interest" placeholder="3 months plan…" {...register("interest")} />
              </div>

              <div className="sm:col-span-2">
                <Label htmlFor="lead-notes">Notes</Label>
                <Textarea id="lead-notes" rows={2} placeholder="Budget, goal, what they need…" {...register("notes")} />
              </div>
            </div>

            {error && (
              <p className="rounded-lg border border-[#ff4d4d]/30 bg-[#ff4d4d]/10 px-3 py-2 text-xs text-[#ff8a8a]">
                {error}
              </p>
            )}

            <Button type="submit" disabled={isSubmitting} className="w-full" size="lg">
              {isSubmitting ? (
                "Saving…"
              ) : (
                <>
                  <Target className="h-4 w-4" /> Save lead
                </>
              )}
            </Button>
          </form>
        </DialogModalContent>
      </Dialog>
    </>
  );
}
