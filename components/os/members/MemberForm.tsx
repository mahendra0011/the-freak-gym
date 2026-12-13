"use client";

import { useState } from "react";
import Link from "next/link";
import { useForm, type Resolver } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { ArrowLeft, UserPlus } from "lucide-react";
import { newMemberSchema, type NewMemberValues } from "@/lib/os/member-schema";
import { createMemberAction } from "@/app/actions/members";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

type PlanOption = {
  id: string;
  name: string;
  price: string;
  durationDays: number;
  bonusDays: number;
};

type BatchOption = { id: string; name: string; timing: string | null };

function Section({
  title,
  hint,
  children,
}: {
  title: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <section className="rounded-xl border border-white/[0.07] bg-[#0a0e13] p-5">
      <h2 className="font-accent text-[11px] font-bold tracking-[0.18em] text-[#0a8cff] uppercase">
        {title}
      </h2>
      {hint && <p className="mt-1 text-[11px] text-white/35">{hint}</p>}
      <div className="mt-4">{children}</div>
    </section>
  );
}

function FormRow({
  label,
  htmlFor,
  error,
  children,
  className = "",
}: {
  label: string;
  htmlFor: string;
  error?: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={className}>
      <Label htmlFor={htmlFor}>{label}</Label>
      {children}
      {error && <p className="mt-1 text-[11px] text-[#ff8a8a]">{error}</p>}
    </div>
  );
}

const SELECT_CLASS =
  "flex h-10 w-full rounded-lg border border-input bg-secondary/60 px-3.5 py-2 text-sm text-foreground transition-colors focus:border-primary focus:bg-secondary focus-visible:outline-none";

const PARQ = [
  { key: "heart", label: "Heart condition / chest pain?" },
  { key: "bp", label: "BP / dizziness issue?" },
  { key: "joint", label: "Joint / bone problem?" },
  { key: "breath", label: "Breathing / asthma issue?" },
  { key: "meds", label: "Regular medicines lete ho?" },
  { key: "doctor", label: "Doctor ne exercise mana kiya?" },
  { key: "pregnant", label: "Pregnant / breastfeeding?" },
] as const;

export default function MemberForm({
  plans,
  batches = [],
  customDefs = [],
}: {
  plans: PlanOption[];
  batches?: BatchOption[];
  customDefs?: string[];
}) {
  const [serverError, setServerError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<NewMemberValues>({
    resolver: zodResolver(newMemberSchema) as unknown as Resolver<NewMemberValues>,
    mode: "onBlur",
    defaultValues: { gender: "", planId: "", consent: false },
  });

  const submit = async (data: NewMemberValues) => {
    setServerError(null);
    const res = await createMemberAction(data);
    if (!res.ok) setServerError(res.error ?? "Something went wrong. Please try again");
  };

  return (
    <form onSubmit={handleSubmit(submit)} className="space-y-4" noValidate>
      <Section title="Basic details" hint="Reception se member add kar rahe ho — app account optional hai.">
        <div className="grid gap-4 sm:grid-cols-2">
          <FormRow label="Full name *" htmlFor="name" error={errors.name?.message}>
            <Input id="name" placeholder="Member ka naam" autoComplete="name" {...register("name")} />
          </FormRow>

          <FormRow label="Phone *" htmlFor="phone" error={errors.phone?.message}>
            <Input
              id="phone"
              inputMode="numeric"
              maxLength={10}
              placeholder="98765 43210"
              autoComplete="tel-national"
              {...register("phone")}
            />
          </FormRow>

          <FormRow label="Email" htmlFor="email" error={errors.email?.message}>
            <Input id="email" type="email" placeholder="optional" autoComplete="email" {...register("email")} />
          </FormRow>

          <FormRow label="Gender" htmlFor="gender" error={errors.gender?.message}>
            <select id="gender" className={SELECT_CLASS} {...register("gender")}>
              <option value="">Select</option>
              <option value="male">Male</option>
              <option value="female">Female</option>
              <option value="other">Other</option>
            </select>
          </FormRow>

          <FormRow label="Date of birth" htmlFor="dob" error={errors.dob?.message}>
            <Input id="dob" type="date" {...register("dob")} />
          </FormRow>

          <FormRow label="Photo URL (optional)" htmlFor="photoUrl" error={errors.photoUrl?.message}>
            <Input id="photoUrl" placeholder="https://… (Drive/photo link)" {...register("photoUrl")} />
          </FormRow>
        </div>
      </Section>

      <Section title="Plan & payment" hint="Plan select karne par invoice banega. UPI/cash abhi bharo, baaki dues me jayega. Start date past me daal sakte ho (backdated entry).">
        <div className="grid gap-4 sm:grid-cols-2">
          <FormRow label="Membership plan" htmlFor="planId" error={errors.planId?.message}>
            <select id="planId" className={SELECT_CLASS} {...register("planId")}>
              <option value="">No plan now</option>
              {plans.map((plan) => (
                <option key={plan.id} value={plan.id}>
                  {plan.name} · ₹{Number(plan.price).toLocaleString("en-IN")} ·{" "}
                  {plan.durationDays + plan.bonusDays} days
                </option>
              ))}
            </select>
          </FormRow>

          <FormRow label="Batch" htmlFor="batchId" error={errors.batchId?.message}>
            <select id="batchId" className={SELECT_CLASS} {...register("batchId")}>
              <option value="">No batch</option>
              {batches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                  {b.timing ? ` · ${b.timing}` : ""}
                </option>
              ))}
            </select>
          </FormRow>

          <FormRow label="Start date" htmlFor="startDate" error={errors.startDate?.message}>
            <Input id="startDate" type="date" {...register("startDate")} />
          </FormRow>

          <FormRow label="Source" htmlFor="source" error={errors.source?.message}>
            <select id="source" className={SELECT_CLASS} {...register("source")}>
              <option value="">Walk-in</option>
              <option value="instagram">Instagram</option>
              <option value="referral">Referral</option>
              <option value="google">Google</option>
              <option value="website">Website</option>
            </select>
          </FormRow>

          <FormRow label="Pay now (₹)" htmlFor="payNow" error={errors.payNow?.message}>
            <Input id="payNow" type="number" min={0} placeholder="Full ya part payment" {...register("payNow", { valueAsNumber: true })} />
          </FormRow>

          <FormRow label="Payment mode" htmlFor="payMode" error={errors.payMode?.message}>
            <select id="payMode" className={SELECT_CLASS} {...register("payMode")}>
              <option value="">Cash</option>
              <option value="upi">UPI</option>
              <option value="card">Card</option>
              <option value="netbanking">Net banking</option>
              <option value="cheque">Cheque</option>
              <option value="online">Online</option>
            </select>
          </FormRow>

          <FormRow label="Coupon code" htmlFor="couponCode" error={errors.couponCode?.message}>
            <Input id="couponCode" placeholder="DIWALI20 (optional)" {...register("couponCode")} />
          </FormRow>

          <FormRow label="Installments (baaki amount)" htmlFor="installments" error={errors.installments?.message}>
            <select id="installments" className={SELECT_CLASS} {...register("installments", { valueAsNumber: true })}>
              <option value={1}>1 — ek saath</option>
              <option value={2}>2 installments</option>
              <option value={3}>3 installments</option>
              <option value={6}>6 installments</option>
            </select>
          </FormRow>

          {plans.length === 0 && (
            <p className="self-end text-[11px] text-white/30 sm:col-span-2">
              Koi plan configured nahi hai. Settings → Plans se plan banao.
            </p>
          )}
        </div>
      </Section>

      <Section title="Emergency contact">
        <div className="grid gap-4 sm:grid-cols-3">
          <FormRow label="Name" htmlFor="emergencyName">
            <Input id="emergencyName" placeholder="Contact name" {...register("emergencyName")} />
          </FormRow>
          <FormRow label="Phone" htmlFor="emergencyPhone">
            <Input id="emergencyPhone" inputMode="numeric" maxLength={10} placeholder="10 digit" {...register("emergencyPhone")} />
          </FormRow>
          <FormRow label="Relation" htmlFor="emergencyRelation">
            <Input id="emergencyRelation" placeholder="Father / spouse…" {...register("emergencyRelation")} />
          </FormRow>
        </div>
      </Section>

      <Section title="Health (PAR-Q)" hint="Serious condition ho to trainer ko flag karo.">
        <div className="grid gap-4 sm:grid-cols-2">
          {PARQ.map((q) => (
            <FormRow key={q.key} label={q.label} htmlFor={`parq-${q.key}`}>
              <select id={`parq-${q.key}`} className={SELECT_CLASS} {...register(`customFields.parq_${q.key}`)}>
                <option value="">Select</option>
                <option value="no">No</option>
                <option value="yes">Yes</option>
              </select>
            </FormRow>
          ))}
          <FormRow label="Medical conditions" htmlFor="conditions">
            <Textarea
              id="conditions"
              rows={2}
              placeholder="Diabetes, BP, thyroid, heart…"
              {...register("conditions")}
            />
          </FormRow>
          <FormRow label="Injuries" htmlFor="injuries">
            <Textarea
              id="injuries"
              rows={2}
              placeholder="Knee pain, shoulder injury…"
              {...register("injuries")}
            />
          </FormRow>
          <FormRow label="Notes" htmlFor="notes" className="sm:col-span-2">
            <Textarea id="notes" rows={2} placeholder="Private owner notes…" {...register("notes")} />
          </FormRow>
        </div>
      </Section>

      {customDefs.length > 0 && (
        <Section title="Custom fields" hint="Settings me define kiye gaye owner fields.">
          <div className="grid gap-4 sm:grid-cols-2">
            {customDefs.map((label) => (
              <FormRow key={label} label={label} htmlFor={`cf-${label}`}>
                <Input id={`cf-${label}`} placeholder={label} {...register(`customFields.${label}`)} />
              </FormRow>
            ))}
          </div>
        </Section>
      )}

      <label className="flex items-start gap-3 rounded-xl border border-white/[0.07] bg-[#0a0e13] p-4 text-[12px] leading-relaxed text-white/50">
        <input
          type="checkbox"
          className="mt-0.5 h-4 w-4 shrink-0 accent-[#0a8cff]"
          {...register("consent")}
        />
        <span>
          Member ne terms &amp; health disclaimer padh ke consent diya hai. Data DPDP
          policy ke hisaab se store hoga.
          {errors.consent && (
            <span className="mt-1 block text-[11px] text-[#ff8a8a]">
              {errors.consent.message}
            </span>
          )}
        </span>
      </label>

      {serverError && (
        <p
          role="alert"
          className="rounded-lg border border-[#ff4d4d]/30 bg-[#ff4d4d]/10 px-3.5 py-2.5 text-xs leading-relaxed text-[#ff8a8a]"
        >
          {serverError}
        </p>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3 pb-2">
        <Link
          href="/owner/members"
          className="inline-flex items-center gap-1.5 text-[12px] text-white/45 transition hover:text-white"
        >
          <ArrowLeft className="h-3.5 w-3.5" /> Cancel
        </Link>

        <Button type="submit" disabled={isSubmitting} size="lg">
          {isSubmitting ? (
            <span className="flex items-center gap-2">
              <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-[#031018]/30 border-t-[#031018]" />
              Saving…
            </span>
          ) : (
            <>
              <UserPlus className="h-4 w-4" /> Add member
            </>
          )}
        </Button>
      </div>
    </form>
  );
}
