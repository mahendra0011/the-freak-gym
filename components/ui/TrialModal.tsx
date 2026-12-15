"use client";

import React, { useEffect, useRef, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { CheckCircle2, ArrowRight, MessageCircle } from "lucide-react";
import { leadSchema, type Lead } from "@/lib/schema";
import { getWhatsAppUrl } from "@/data/site";
import { useLang } from "@/lib/i18n";
import { track } from "@/lib/analytics";
import {
  Dialog,
  DialogModalContent,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

export default function TrialModal({
  open,
  onClose,
  defaultGoal = "Strength",
  planLabel,
}: {
  open: boolean;
  onClose: () => void;
  defaultGoal?: Lead["goal"];
  planLabel?: string;
}) {
  const [submitted, setSubmitted] = useState(false);
  const [serverError, setServerError] = useState("");
  const { t } = useLang();

  const {
    register,
    handleSubmit,
    reset,
    watch,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<Lead>({
    resolver: zodResolver(leadSchema),
    defaultValues: {
      goal: defaultGoal,
      message: planLabel ? `Interested in: ${planLabel}` : "",
    },
  });

  // Fresh context on every open: clear the success screen and re-apply the
  // current plan/program label (name/phone typed earlier are kept).
  const wasOpen = useRef(false);
  useEffect(() => {
    if (open && !wasOpen.current) {
      setSubmitted(false);
      setServerError("");
      setValue("goal", defaultGoal);
      setValue("message", planLabel ? `Interested in: ${planLabel}` : "");
    }
    wasOpen.current = open;
  }, [open, defaultGoal, planLabel, setValue]);

  const onSubmit = async (data: Lead) => {
    setServerError("");
    try {
      const res = await fetch("/api/lead", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });
      if (!res.ok) throw new Error("Failed to submit");
      setSubmitted(true);
      track("submit_lead", { source: "trial_modal", goal: data.goal });
    } catch {
      setServerError(t.trial.error);
    }
  };

  const nameVal = watch("name");
  const goalVal = watch("goal");

  return (
    <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
      <DialogModalContent>
        {submitted ? (
          <div className="py-4 text-center">
            <CheckCircle2 className="mx-auto mb-4 h-12 w-12 text-emerald-400" />
            <DialogTitle className="font-display text-3xl text-foreground uppercase">
              {t.trial.successTitle}
            </DialogTitle>
            <DialogDescription className="mt-2 text-sm text-muted-foreground">
              {t.trial.successDesc}
            </DialogDescription>
            <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:justify-center">
              <Button
                asChild
                className="bg-emerald-500 text-zinc-950 hover:bg-emerald-400"
              >
                <a
                  href={getWhatsAppUrl(
                    `Hi! I'm ${nameVal || "a new member"} and I just booked a Free Trial for ${goalVal}.`
                  )}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <MessageCircle className="h-4 w-4" />
                  {t.trial.whatsapp}
                </a>
              </Button>
              <Button
                variant="secondary"
                onClick={() => {
                  setSubmitted(false);
                  reset();
                  onClose();
                }}
              >
                {t.trial.done}
              </Button>
            </div>
          </div>
        ) : (
          <>
            <p className="text-xs font-semibold tracking-wider text-brand-soft uppercase">
              {t.trial.eyebrow}
            </p>
            <DialogTitle className="mt-1 font-display text-3xl text-foreground uppercase">
              {t.trial.title}
            </DialogTitle>
            <DialogDescription className="mt-1 text-sm text-muted-foreground">
              {t.trial.desc}
            </DialogDescription>

            <form onSubmit={handleSubmit(onSubmit)} className="mt-6 space-y-4">
              <input
                type="text"
                {...register("website")}
                className="hidden"
                tabIndex={-1}
                autoComplete="off"
              />

              <div>
                <Label>{t.trial.name}</Label>
                <Input {...register("name")} placeholder={t.trial.namePh} />
                {errors.name && (
                  <p className="mt-1 text-xs text-destructive">
                    {errors.name.message}
                  </p>
                )}
              </div>

              <div>
                <Label>{t.trial.phone}</Label>
                <Input
                  {...register("phone")}
                  type="tel"
                  placeholder={t.trial.phonePh}
                />
                {errors.phone && (
                  <p className="mt-1 text-xs text-destructive">
                    {errors.phone.message}
                  </p>
                )}
              </div>

              <div>
                <Label>{t.trial.goal}</Label>
                <select
                  {...register("goal")}
                  className="flex h-10 w-full rounded-lg border border-input bg-secondary/60 px-3.5 py-2 text-sm text-foreground transition-colors focus:border-primary focus:bg-secondary focus-visible:outline-none"
                >
                  <option value="Strength">Strength &amp; Power</option>
                  <option value="Muscle Gain">Muscle Gain / Bodybuilding</option>
                  <option value="Weight Loss">Fat Loss &amp; Shred</option>
                  <option value="Fitness">General Fitness &amp; HIIT</option>
                  <option value="Personal Training">Personal Training</option>
                  <option value="Other">Other</option>
                </select>
              </div>

              <div>
                <Label>{t.trial.notes}</Label>
                <Textarea
                  {...register("message")}
                  rows={2}
                  placeholder={t.trial.notesPh}
                />
              </div>

              {serverError && (
                <p className="text-xs text-destructive">{serverError}</p>
              )}

              <Button
                type="submit"
                disabled={isSubmitting}
                size="lg"
                className="w-full"
              >
                {isSubmitting ? t.trial.booking : t.trial.book}
                <ArrowRight className="h-4 w-4" />
              </Button>
            </form>
          </>
        )}
      </DialogModalContent>
    </Dialog>
  );
}
