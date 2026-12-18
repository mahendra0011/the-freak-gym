"use client";

import { useMemo, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useForm, type Resolver } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  CalendarClock,
  Check,
  Columns3,
  Download,
  LayoutGrid,
  MessageCircle,
  MoreVertical,
  Phone,
  Plus,
  Search,
  Tag,
  Target,
  Trash2,
} from "lucide-react";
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
import { createLeadAction, deleteLeadAction, moveLeadStageAction, startTrialAction } from "@/app/actions/leads";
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

type StagePill =
  | "all"
  | "new"
  | "contacted"
  | "overdue"
  | "trial_booked"
  | "trial_done"
  | "negotiation"
  | "joined"
  | "lost";

const STAGE_PILLS: { value: StagePill; label: string }[] = [
  { value: "all", label: "All" },
  { value: "new", label: "New" },
  { value: "contacted", label: "Contacted" },
  { value: "overdue", label: "Follow-up overdue" },
  { value: "trial_booked", label: "Trial booked" },
  { value: "trial_done", label: "Trial done" },
  { value: "negotiation", label: "Negotiation" },
  { value: "joined", label: "Joined" },
  { value: "lost", label: "Not joined" },
];

export default function LeadBoard({
  leads,
  demo = false,
}: {
  leads: LeadRow[];
  demo?: boolean;
}) {
  const router = useRouter();
  const today = todayIST();
  const [view, setView] = useState<"cards" | "board">("cards");
  const [query, setQuery] = useState("");
  const [stagePill, setStagePill] = useState<StagePill>("all");
  const [limit, setLimit] = useState(36);
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);
  const [addOpen, setAddOpen] = useState(false);
  const [tempFilter, setTempFilter] = useState<string>("all");
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [dragLeadId, setDragLeadId] = useState<string | null>(null);
  const [dragOverStage, setDragOverStage] = useState<string | null>(null);
  const [optimisticStages, setOptimisticStages] = useState<Record<string, string>>({});
  const topScrollRef = useRef<HTMLDivElement>(null);
  const boardScrollRef = useRef<HTMLDivElement>(null);
  const syncingScroll = useRef<"top" | "board" | null>(null);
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
      source: "walk-in",
      interest: "",
      followUpDate: "",
      notes: "",
    },
  });

  const effectiveLeads = useMemo(
    () =>
      leads.map((l) =>
        optimisticStages[l.id] ? { ...l, stage: optimisticStages[l.id] } : l
      ),
    [leads, optimisticStages]
  );

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return effectiveLeads.filter((l) => {
      if (tempFilter !== "all" && l.temperature !== tempFilter) return false;
      if (q) {
        const hit =
          l.name.toLowerCase().includes(q) ||
          (l.phone ?? "").includes(q) ||
          (l.interest ?? "").toLowerCase().includes(q);
        if (!hit) return false;
      }
      if (
        stagePill !== "all" &&
        stagePill !== "overdue" &&
        l.stage !== stagePill
      ) {
        return false;
      }
      if (stagePill === "overdue") {
        const isOverdue =
          Boolean(l.followUpDate) &&
          l.followUpDate! <= today &&
          l.stage !== "joined" &&
          l.stage !== "lost";
        if (!isOverdue) return false;
      }
      return true;
    });
  }, [effectiveLeads, tempFilter, query, stagePill, today]);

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
    setOptimisticStages((prev) => ({ ...prev, [lead.id]: stage }));
    startTransition(async () => {
      const res = await moveLeadStageAction(lead.id, stage);
      setBusyId(null);
      if (!res.ok) {
        setOptimisticStages((prev) => {
          const next = { ...prev };
          delete next[lead.id];
          return next;
        });
        setError(res.error ?? "Stage could not be updated. Please try again");
      }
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
            Enquiries{" "}
            <span className="rounded-full bg-os-raised px-2.5 py-1 align-middle text-[11px] font-medium text-os-muted tabular-nums normal-case">
              {leads.length}
            </span>
          </>
        }
        subtitle="Walk-ins and phone leads. Follow up and convert them to members."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-lg border border-os-line bg-os-inset p-0.5">
              <button
                type="button"
                onClick={() => setView("cards")}
                aria-label="Cards view"
                className={cn(
                  "rounded-md p-1.5 transition",
                  view === "cards" ? "bg-os-accent text-white" : "text-os-muted hover:text-os-text"
                )}
              >
                <LayoutGrid className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setView("board")}
                aria-label="Kanban board view"
                className={cn(
                  "rounded-md p-1.5 transition",
                  view === "board" ? "bg-os-accent text-white" : "text-os-muted hover:text-os-text"
                )}
              >
                <Columns3 className="h-3.5 w-3.5" />
              </button>
            </div>
            <a href="/api/v1/leads/export" className="os-btn os-btn-secondary os-btn-sm">
              <Download className="h-3.5 w-3.5" /> Export CSV
            </a>
            <Button onClick={() => setAddOpen(true)}>
              <Plus className="h-4 w-4" /> Add enquiry
            </Button>
          </div>
        }
      />

      <div className="mt-4 space-y-3 rounded-2xl border border-os-line bg-os-surface p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            {STAGE_PILLS.map((p) => {
              const active = stagePill === p.value;
              return (
                <button
                  key={p.value}
                  type="button"
                  onClick={() => {
                    setStagePill(p.value);
                    setLimit(36);
                  }}
                  className={cn(
                    "inline-flex items-center gap-1 rounded-full border px-3 py-1.5 text-[11px] font-semibold transition",
                    active
                      ? "border-os-accent bg-os-accent-soft text-os-accent"
                      : "border-os-line bg-os-inset text-os-secondary hover:text-os-text"
                  )}
                >
                  {active && <Check className="h-3 w-3" />}
                  {p.label}
                </button>
              );
            })}
          </div>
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
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <label className="relative flex w-full max-w-md items-center">
            <Search className="pointer-events-none absolute left-3 h-4 w-4 text-os-muted" />
            <input
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setLimit(36);
              }}
              type="search"
              placeholder="Search name, mobile or plan…"
              className="os-input h-9 pl-9 text-[12px]"
            />
          </label>
          <span className="text-[11px] text-os-muted tabular-nums">
            Showing {visible.length} of {leads.length}
          </span>
        </div>
      </div>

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

      {view === "cards" ? (
        <div className="mt-5 space-y-4">
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {visible.slice(0, limit).map((lead) => {
              const due =
                Boolean(lead.followUpDate) &&
                lead.followUpDate! <= today &&
                lead.stage !== "joined" &&
                lead.stage !== "lost";
              const digits = (lead.phone ?? "").replace(/\D/g, "").slice(-10);
              const initials = lead.name
                .split(" ")
                .map((p) => p[0])
                .slice(0, 2)
                .join("")
                .toUpperCase();
              const stageLabel =
                lead.stage === "new"
                  ? "Initial Discussion"
                  : LEAD_STAGE_LABEL[lead.stage as keyof typeof LEAD_STAGE_LABEL] ?? lead.stage;

              return (
                <div
                  key={lead.id}
                  className="flex flex-col justify-between rounded-2xl border border-os-line bg-os-surface p-4 transition hover:border-os-accent/40"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-3">
                        <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-os-accent-soft text-xs font-bold text-os-accent">
                          {initials || "?"}
                        </span>
                        <div className="min-w-0">
                          <p className="truncate text-[14px] font-semibold text-os-text">
                            {lead.name}
                          </p>
                          <p className="truncate text-[11px] text-os-muted tabular-nums">
                            {digits ? `+91 ${digits}` : lead.phone ?? "No phone"}
                          </p>
                        </div>
                      </div>

                      <div className="relative shrink-0">
                        <button
                          type="button"
                          aria-label={`Actions for ${lead.name}`}
                          onClick={() =>
                            setOpenMenuId((cur) => (cur === lead.id ? null : lead.id))
                          }
                          className="rounded-lg p-1 text-os-muted hover:bg-os-inset hover:text-os-text"
                        >
                          <MoreVertical className="h-4 w-4" />
                        </button>
                        {openMenuId === lead.id && (
                          <div
                            onMouseLeave={() => setOpenMenuId(null)}
                            className="absolute right-0 top-7 z-20 w-44 rounded-xl border border-os-line bg-os-raised p-1.5 shadow-xl"
                          >
                            {!demo &&
                              lead.stage !== "trial_booked" &&
                              lead.stage !== "joined" && (
                                <button
                                  type="button"
                                  disabled={pending && busyId === lead.id}
                                  onClick={() => {
                                    setOpenMenuId(null);
                                    startTrial(lead);
                                  }}
                                  className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-[12px] text-os-accent hover:bg-os-inset"
                                >
                                  Start 1-day trial
                                </button>
                              )}
                            {LEAD_STAGES.filter((s) => s !== lead.stage).map((s) => (
                              <button
                                key={s}
                                type="button"
                                disabled={demo || (pending && busyId === lead.id)}
                                onClick={() => {
                                  setOpenMenuId(null);
                                  move(lead, s);
                                }}
                                className="flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-[12px] text-os-text hover:bg-os-inset disabled:opacity-40"
                              >
                                <span>Move: {LEAD_STAGE_LABEL[s]}</span>
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="mt-3 flex flex-wrap items-center gap-2">
                      <span className="rounded-md border border-os-accent/30 bg-os-accent-soft px-2 py-0.5 text-[10px] font-semibold text-os-accent">
                        {stageLabel}
                      </span>
                      {lead.interest && (
                        <span className="inline-flex items-center gap-1 text-[11px] text-os-secondary">
                          <Tag className="h-3 w-3 text-os-muted" />
                          {lead.interest}
                        </span>
                      )}
                    </div>

                    <div className="mt-2.5 space-y-1 text-[11px]">
                      {lead.followUpDate ? (
                        <p
                          className={cn(
                            "flex items-center gap-1.5 font-medium",
                            due ? "text-rose-400" : "text-os-secondary"
                          )}
                        >
                          <CalendarClock className="h-3.5 w-3.5" />
                          {due ? "Follow-up overdue" : "Follow-up"} ·{" "}
                          {formatDateIST(lead.followUpDate)}
                        </p>
                      ) : (
                        <p className="flex items-center gap-1.5 text-os-muted">
                          <CalendarClock className="h-3.5 w-3.5" />
                          No follow-up set
                        </p>
                      )}
                      <p className="text-[10px] text-os-muted">
                        Added {formatDateIST(lead.createdAt.slice(0, 10))}
                      </p>
                    </div>
                  </div>

                  <div className="mt-3.5 flex items-center justify-between gap-2 border-t border-os-line/70 pt-2.5">
                    <div className="flex items-center gap-3">
                      {digits ? (
                        <>
                          <a
                            href={`tel:+91${digits}`}
                            className="inline-flex items-center gap-1 text-[11px] font-semibold text-os-secondary hover:text-os-accent"
                          >
                            <Phone className="h-3.5 w-3.5" /> Call
                          </a>
                          <a
                            href={`https://wa.me/91${digits}?text=${encodeURIComponent(
                              `Hi ${lead.name}, following up on your enquiry at THE FREAK GYM!`
                            )}`}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-400 hover:text-emerald-300"
                          >
                            <MessageCircle className="h-3.5 w-3.5" /> WhatsApp
                          </a>
                        </>
                      ) : (
                        <span className="text-[11px] text-os-muted">No phone</span>
                      )}
                    </div>

                    <div className="flex items-center gap-2.5">
                      {lead.stage !== "joined" && (
                        <Link
                          href={`/owner/members/new?name=${encodeURIComponent(lead.name)}&phone=${encodeURIComponent(digits)}&source=${encodeURIComponent(lead.source || "walk-in")}`}
                          className="text-[11px] font-semibold text-emerald-400 hover:underline"
                        >
                          Become member
                        </Link>
                      )}
                      <button
                        type="button"
                        disabled={demo || (pending && busyId === lead.id)}
                        onClick={() =>
                          move(lead, lead.stage === "new" ? "contacted" : "negotiation")
                        }
                        className="text-[11px] font-semibold text-os-accent hover:underline disabled:opacity-40"
                      >
                        Follow up
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
          {visible.length > limit && (
            <div className="flex justify-center">
              <button
                type="button"
                onClick={() => setLimit((n) => n + 36)}
                className="os-btn os-btn-secondary"
              >
                Load {Math.min(36, visible.length - limit)} more ({visible.length - limit} remaining)
              </button>
            </div>
          )}
        </div>
      ) : (
      <div className="mt-5 space-y-2">
        <div
          ref={topScrollRef}
          onScroll={() => {
            if (syncingScroll.current === "board") return;
            syncingScroll.current = "top";
            if (boardScrollRef.current && topScrollRef.current) {
              boardScrollRef.current.scrollLeft = topScrollRef.current.scrollLeft;
            }
            requestAnimationFrame(() => {
              syncingScroll.current = null;
            });
          }}
          className="overflow-x-auto pb-1"
        >
          <div style={{ width: LEAD_STAGES.length * 240 }} className="h-1" />
        </div>
        <div
          ref={boardScrollRef}
          onScroll={() => {
            if (syncingScroll.current === "top") return;
            syncingScroll.current = "board";
            if (topScrollRef.current && boardScrollRef.current) {
              topScrollRef.current.scrollLeft = boardScrollRef.current.scrollLeft;
            }
            requestAnimationFrame(() => {
              syncingScroll.current = null;
            });
          }}
          className="flex gap-3 overflow-x-auto pb-2"
        >
        {LEAD_STAGES.map((stage) => {
          const items = visible.filter((l) => l.stage === stage);
          const isDropTarget = dragOverStage === stage;
          return (
            <div
              key={stage}
              onDragOver={(e) => {
                if (demo) return;
                e.preventDefault();
                e.dataTransfer.dropEffect = "move";
                if (dragOverStage !== stage) setDragOverStage(stage);
              }}
              onDragLeave={() => {
                if (dragOverStage === stage) setDragOverStage(null);
              }}
              onDrop={(e) => {
                e.preventDefault();
                setDragOverStage(null);
                const id = e.dataTransfer.getData("text/plain") || dragLeadId;
                setDragLeadId(null);
                if (!id || demo) return;
                const dropped = leads.find((l) => l.id === id);
                if (dropped && dropped.stage !== stage) void move(dropped, stage);
              }}
              className={cn(
                "w-[228px] shrink-0 rounded-xl border bg-os-surface transition-colors",
                isDropTarget ? "border-os-accent ring-1 ring-os-accent/40" : "border-os-line"
              )}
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

              <div className="min-h-[260px] space-y-2 p-2">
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
                        draggable={!demo}
                        onDragStart={(e) => {
                          setDragLeadId(lead.id);
                          e.dataTransfer.setData("text/plain", lead.id);
                          e.dataTransfer.effectAllowed = "move";
                        }}
                        onDragEnd={() => {
                          setDragLeadId(null);
                          setDragOverStage(null);
                        }}
                        className={cn(
                          "rounded-lg border border-os-line bg-os-inset/50 p-2.5 transition-colors hover:border-os-line-strong hover:bg-os-raised/60",
                          !demo && "cursor-grab active:cursor-grabbing",
                          dragLeadId === lead.id && "opacity-50"
                        )}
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
                        {!demo && (
                          <button
                            type="button"
                            disabled={busyId === lead.id}
                            onClick={async () => {
                              if (!window.confirm(`Delete lead "${lead.name}"?`)) return;
                              setError(null);
                              setBusyId(lead.id);
                              const res = await deleteLeadAction(lead.id);
                              setBusyId(null);
                              if (res.ok) router.refresh();
                              else setError(res.error ?? "Lead could not be deleted");
                            }}
                            className="mt-1.5 inline-flex w-full items-center justify-center gap-1 rounded-md border border-rose-500/25 bg-rose-500/10 py-1 text-[10px] font-semibold text-rose-300 transition hover:bg-rose-500/20 disabled:opacity-50"
                          >
                            <Trash2 className="h-3 w-3" /> Delete lead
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
      </div>
      )}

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
                <Label htmlFor="lead-stage">Stage</Label>
                <select id="lead-stage" className={SELECT_CLASS} defaultValue="new">
                  {LEAD_STAGES.map((s) => (
                    <option key={s} value={s}>
                      {LEAD_STAGE_LABEL[s]}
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
                <select id="lead-source" className={SELECT_CLASS} {...register("source")}>
                  <option value="walk-in">Walk-in</option>
                  <option value="instagram">Instagram</option>
                  <option value="referral">Referral</option>
                  <option value="google">Google</option>
                  <option value="website">Website</option>
                  <option value="justdial">Justdial</option>
                </select>
              </div>

              <div>
                <Label htmlFor="lead-interest">Interested in</Label>
                <Input id="lead-interest" placeholder="3 months plan…" {...register("interest")} />
              </div>

              <div>
                <Label htmlFor="lead-email">Email (optional)</Label>
                <Input id="lead-email" type="email" placeholder="name@example.com" />
              </div>

              <div>
                <Label htmlFor="lead-gender">Gender</Label>
                <select id="lead-gender" className={SELECT_CLASS} defaultValue="">
                  <option value="">Select</option>
                  <option value="male">Male</option>
                  <option value="female">Female</option>
                  <option value="other">Other</option>
                </select>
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
