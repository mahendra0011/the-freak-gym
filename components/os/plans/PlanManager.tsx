"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useForm, type Resolver } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Plus, Power, Tags } from "lucide-react";
import {
  Dialog,
  DialogModalContent,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import PageHeader from "@/components/os/PageHeader";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { formatINR } from "@/lib/os/format";
import {
  PLAN_TYPES,
  PLAN_TYPE_LABEL,
  planSchema,
  type PlanValues,
} from "@/lib/os/plan-schema";
import { savePlanAction, togglePlanAction } from "@/app/actions/plans";
import type { PlanRow } from "@/lib/os/plans";

const SELECT_CLASS =
  "flex h-10 w-full rounded-lg border border-input bg-secondary/60 px-3.5 py-2 text-sm text-foreground transition-colors focus:border-primary focus:bg-secondary focus-visible:outline-none";

export default function PlanManager({
  plans,
  demo = false,
}: {
  plans: PlanRow[];
  demo?: boolean;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<PlanValues>({
    resolver: zodResolver(planSchema) as unknown as Resolver<PlanValues>,
    defaultValues: {
      name: "",
      type: "monthly",
      durationDays: 30,
      price: 1500,
      joiningFee: 0,
      gstPercent: 18,
      freezeDaysAllowed: 0,
      bonusDays: 0,
    },
  });

  const submit = async (data: PlanValues) => {
    setError(null);
    const res = await savePlanAction({ ...data, id: editingId ?? undefined });
    if (res.ok) {
      setOpen(false);
      setEditingId(null);
      reset();
      router.refresh();
    } else {
      setError(res.error ?? "Plan could not be saved. Please try again");
    }
  };

  const startEdit = (plan: PlanRow) => {
    setEditingId(plan.id);
    reset({
      id: plan.id,
      name: plan.name,
      type: plan.type as PlanValues["type"],
      durationDays: plan.durationDays,
      price: Number(plan.price),
      joiningFee: Number(plan.joiningFee),
      gstPercent: Number(plan.gstPercent),
      freezeDaysAllowed: plan.freezeDaysAllowed,
      bonusDays: plan.bonusDays,
    });
    setOpen(true);
  };

  const toggle = (plan: PlanRow) => {
    setError(null);
    setBusyId(plan.id);
    startTransition(async () => {
      const res = await togglePlanAction(plan.id, !plan.active);
      setBusyId(null);
      if (res.ok) router.refresh();
      else setError(res.error ?? "Plan could not be updated. Please try again");
    });
  };

  return (
    <>
      <PageHeader
        eyebrow="Catalogue"
        title={
          <>
            Plans{" "}
            <span className="rounded-full bg-os-raised px-2.5 py-1 align-middle text-[11px] font-medium text-os-muted tabular-nums normal-case">
              {plans.length}
            </span>
          </>
        }
        subtitle="Monthly to yearly — with joining fee, GST and freeze days."
        actions={
          <Button
            onClick={() => {
              setEditingId(null);
              reset();
              setOpen(true);
            }}
          >
            <Plus className="h-4 w-4" /> Add plan
          </Button>
        }
      />

      {error && (
        <p className="mt-4 rounded-lg border border-[#ff4d4d]/30 bg-[#ff4d4d]/10 px-3.5 py-2.5 text-xs text-[#ff8a8a]">
          {error}
        </p>
      )}

      {plans.length === 0 ? (
        <div className="mt-5 flex flex-col items-center justify-center rounded-xl border border-dashed border-white/[0.12] bg-white/[0.015] px-6 py-16 text-center">
          <Tags className="h-6 w-6 text-white/20" />
          <p className="mt-3 text-sm font-semibold text-white/55">No plans yet</p>
          <p className="mt-1 text-[11px] text-white/30">
            Use Add plan to create monthly / quarterly / yearly plans.
          </p>
        </div>
      ) : (
        <div className="mt-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {plans.map((plan) => (
            <div
              key={plan.id}
              className={`group relative overflow-hidden rounded-2xl border bg-os-surface p-5 transition-all duration-200 hover:-translate-y-0.5 hover:border-os-line-strong hover:shadow-lg ${
                plan.active ? "border-os-line" : "border-os-line opacity-60"
              }`}
            >
              <span className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-os-accent/50 to-transparent opacity-0 transition-opacity group-hover:opacity-100" />
              <div className="flex items-start justify-between gap-2">
                <div>
                  <span className="rounded-md border border-os-accent/25 bg-os-accent-soft px-2 py-0.5 text-[10px] font-semibold text-os-accent uppercase">
                    {PLAN_TYPE_LABEL[plan.type as keyof typeof PLAN_TYPE_LABEL] ?? plan.type}
                  </span>
                  <h2 className="mt-2 text-[19px] font-semibold tracking-[-0.02em] text-os-text">{plan.name}</h2>
                </div>
                <span
                  className={`os-badge ${plan.active ? "os-badge-success" : "os-badge-muted"}`}
                >
                  {plan.active ? "Active" : "Off"}
                </span>
              </div>

              <p className="mt-3 text-3xl font-semibold tracking-[-0.02em] text-os-text tabular-nums">
                {formatINR(Number(plan.price))}
              </p>
              <p className="mt-1 text-[11px] text-os-muted">
                {plan.durationDays}
                {plan.bonusDays > 0 ? ` + ${plan.bonusDays} bonus` : ""} days · GST{" "}
                {Number(plan.gstPercent)}%
              </p>

              <div className="mt-4 flex flex-wrap gap-1.5 text-[10px] text-os-secondary">
                <span className="rounded-md border border-os-line bg-os-inset/50 px-1.5 py-0.5">
                  Freeze {plan.freezeDaysAllowed}d
                </span>
                <span className="rounded-md border border-os-line bg-os-inset/50 px-1.5 py-0.5">
                  Joining {formatINR(Number(plan.joiningFee))}
                </span>
              </div>

              <div className="mt-4 flex gap-2">
                <Button
                  variant="secondary"
                  size="sm"
                  className="flex-1"
                  disabled={pending && busyId === plan.id}
                  onClick={() => toggle(plan)}
                >
                  <Power className="h-3.5 w-3.5" />
                  {plan.active ? "Deactivate" : "Activate"}
                </Button>
                <Button variant="outline" size="sm" className="flex-1" onClick={() => startEdit(plan)}>
                  Edit
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}

      {demo && (
        <p className="mt-3 text-[10px] text-white/30">
          Demo plans · the real catalogue will appear once DATABASE_URL is connected.
        </p>
      )}

      <Dialog
        open={open}
        onOpenChange={(o) => {
          setOpen(o);
          if (!o) setEditingId(null);
        }}
      >
        <DialogModalContent>
          <DialogTitle className="text-[19px] font-semibold tracking-[-0.02em]">
            {editingId ? "Edit Plan" : "New Plan"}
          </DialogTitle>

          <form onSubmit={handleSubmit(submit)} className="mt-5 space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <Label htmlFor="plan-name">Plan name</Label>
                <Input id="plan-name" placeholder="Monthly Gym" {...register("name")} />
                {errors.name && (
                  <p className="mt-1 text-[11px] text-[#ff8a8a]">{errors.name.message}</p>
                )}
              </div>

              <div>
                <Label htmlFor="plan-type">Type</Label>
                <select id="plan-type" className={SELECT_CLASS} {...register("type")}>
                  {PLAN_TYPES.map((t) => (
                    <option key={t} value={t}>
                      {PLAN_TYPE_LABEL[t]}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <Label htmlFor="plan-duration">Duration (days)</Label>
                <Input
                  id="plan-duration"
                  type="number"
                  min={1}
                  {...register("durationDays", { valueAsNumber: true })}
                />
              </div>

              <div>
                <Label htmlFor="plan-price">Price (₹)</Label>
                <Input
                  id="plan-price"
                  type="number"
                  min={0}
                  {...register("price", { valueAsNumber: true })}
                />
              </div>

              <div>
                <Label htmlFor="plan-joining">Joining fee (₹)</Label>
                <Input
                  id="plan-joining"
                  type="number"
                  min={0}
                  {...register("joiningFee", { valueAsNumber: true })}
                />
              </div>

              <div>
                <Label htmlFor="plan-gst">GST %</Label>
                <Input
                  id="plan-gst"
                  type="number"
                  min={0}
                  max={28}
                  {...register("gstPercent", { valueAsNumber: true })}
                />
              </div>

              <div>
                <Label htmlFor="plan-freeze">Freeze days allowed</Label>
                <Input
                  id="plan-freeze"
                  type="number"
                  min={0}
                  {...register("freezeDaysAllowed", { valueAsNumber: true })}
                />
              </div>

              <div>
                <Label htmlFor="plan-bonus">Bonus days</Label>
                <Input
                  id="plan-bonus"
                  type="number"
                  min={0}
                  {...register("bonusDays", { valueAsNumber: true })}
                />
              </div>
            </div>

            {error && (
              <p className="rounded-lg border border-[#ff4d4d]/30 bg-[#ff4d4d]/10 px-3 py-2 text-xs text-[#ff8a8a]">
                {error}
              </p>
            )}

            <Button type="submit" disabled={isSubmitting} className="w-full" size="lg">
              {isSubmitting ? "Saving…" : "Save plan"}
            </Button>
          </form>
        </DialogModalContent>
      </Dialog>
    </>
  );
}
