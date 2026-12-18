"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { useForm, type Resolver } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { ArrowLeft, Loader2, Upload, UserPlus } from "lucide-react";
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
  { key: "meds", label: "Taking regular medicines?" },
  { key: "doctor", label: "Has a doctor advised against exercise?" },
  { key: "pregnant", label: "Pregnant / breastfeeding?" },
] as const;

export default function MemberForm({
  plans,
  batches = [],
  customDefs = [],
  initialValues,
}: {
  plans: PlanOption[];
  batches?: BatchOption[];
  customDefs?: string[];
  initialValues?: { name?: string; phone?: string; source?: string };
}) {
  const [serverError, setServerError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const {
    register,
    handleSubmit,
    setValue,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<NewMemberValues>({
    resolver: zodResolver(newMemberSchema) as unknown as Resolver<NewMemberValues>,
    mode: "onBlur",
    defaultValues: {
      name: initialValues?.name ?? "",
      phone: initialValues?.phone ?? "",
      source: initialValues?.source ?? "",
      gender: "",
      planId: "",
      consent: false,
    },
  });
  const [discount, setDiscount] = useState("");
  const photoUrl = watch("photoUrl");
  const selectedPlanId = watch("planId");

  const uploadPhoto = async (file: File) => {
    setPhotoError(null);
    if (!/^image\/(png|jpeg|webp|avif)$/i.test(file.type)) {
      setPhotoError("Use a PNG, JPG, WEBP or AVIF image");
      return;
    }
    if (file.size > 4 * 1024 * 1024) {
      setPhotoError("Image must be under 4 MB");
      return;
    }
    setUploading(true);
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = () => reject(new Error("read failed"));
        reader.readAsDataURL(file);
      });
      const res = await fetch("/api/v1/media/upload", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ dataUrl, kind: "member-photo", folder: "freak-gym/members" }),
      });
      const json = (await res.json().catch(() => ({}))) as { url?: string; message?: string };
      if (!res.ok || !json.url) {
        setPhotoError(json.message ?? "Upload failed. Try pasting a link instead.");
        return;
      }
      setValue("photoUrl", json.url, { shouldValidate: true, shouldDirty: true });
    } catch {
      setPhotoError("Upload failed. Try pasting a link instead.");
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  const submit = async (data: NewMemberValues) => {
    setServerError(null);
    const res = await createMemberAction(data);
    if (!res.ok) setServerError(res.error ?? "Something went wrong. Please try again");
  };

  return (
    <form onSubmit={handleSubmit(submit)} className="space-y-4" noValidate>
      <Section title="Basic details" hint="Adding a member from reception — the app account is optional.">
        <div className="grid gap-4 sm:grid-cols-2">
          <FormRow label="Full name *" htmlFor="name" error={errors.name?.message}>
            <Input id="name" placeholder="Member's name" autoComplete="name" {...register("name")} />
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

          <FormRow label="Training type" htmlFor="trainingType">
            <select id="trainingType" className={SELECT_CLASS} {...register("customFields.trainingType")}>
              <option value="General training">General training</option>
              <option value="Personal training">Personal training</option>
              <option value="Strength & Conditioning">Strength &amp; Conditioning</option>
              <option value="Weight loss">Weight loss</option>
              <option value="Cardio & Fitness">Cardio &amp; Fitness</option>
            </select>
          </FormRow>

          <FormRow label="Occupation" htmlFor="occupation">
            <Input id="occupation" placeholder="Student, Business, Job…" {...register("customFields.occupation")} />
          </FormRow>

          <FormRow label="Address" htmlFor="address">
            <Input id="address" placeholder="Area / City" {...register("customFields.address")} />
          </FormRow>

          <FormRow
            label="Photo (optional)"
            htmlFor="photoUrl"
            error={photoError ?? errors.photoUrl?.message}
          >
            <div className="flex items-center gap-2">
              {photoUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={photoUrl}
                  alt="Member photo preview"
                  className="h-10 w-10 shrink-0 rounded-lg border border-white/10 object-cover"
                />
              ) : null}
              <Input id="photoUrl" placeholder="Upload or paste a link" {...register("photoUrl")} />
              <input
                ref={fileRef}
                type="file"
                accept="image/png,image/jpeg,image/webp,image/avif"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) void uploadPhoto(file);
                }}
              />
              <input
                type="file"
                accept="image/*"
                capture="user"
                id="member-camera-input"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) void uploadPhoto(file);
                }}
              />
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={uploading}
                onClick={() => document.getElementById("member-camera-input")?.click()}
              >
                Camera
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={uploading}
                onClick={() => fileRef.current?.click()}
                className="shrink-0"
              >
                {uploading ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Upload className="h-4 w-4" />
                )}
                <span>{uploading ? "Uploading…" : "Upload"}</span>
              </Button>
            </div>
          </FormRow>
        </div>
      </Section>

      <Section title="Plan & payment" hint="Selecting a plan creates an invoice. Pay UPI/cash now; the rest goes to dues. Start date can be in the past (backdated entry).">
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

          {selectedPlanId && (
            <FormRow label="Discount (₹)" htmlFor="admission-discount">
              <div className="space-y-1">
                <Input
                  id="admission-discount"
                  type="number"
                  min={0}
                  placeholder="0 (e.g. 200)"
                  value={discount}
                  onChange={(e) => setDiscount(e.target.value)}
                />
                {(() => {
                  const p = plans.find((x) => x.id === selectedPlanId);
                  if (!p) return null;
                  const finalAmt = Math.max(0, Number(p.price) - (Number(discount) || 0));
                  return (
                    <p className="text-[11px] font-semibold text-emerald-500">
                      Final Payable: ₹{finalAmt.toLocaleString("en-IN")}
                    </p>
                  );
                })()}
              </div>
            </FormRow>
          )}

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

          <FormRow label="Installments (remaining balance)" htmlFor="installments" error={errors.installments?.message}>
            <select id="installments" className={SELECT_CLASS} {...register("installments", { valueAsNumber: true })}>
              <option value={1}>1 — full payment</option>
              <option value={2}>2 installments</option>
              <option value={3}>3 installments</option>
              <option value={6}>6 installments</option>
            </select>
          </FormRow>

          {plans.length === 0 && (
            <p className="self-end text-[11px] text-white/30 sm:col-span-2">
              No plans configured. Create plans in Settings → Plans.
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

      <Section title="Health (PAR-Q)" hint="Flag serious conditions to the trainer.">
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
        <Section title="Custom fields" hint="Owner-defined fields configured in Settings.">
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
          The member has read the terms &amp; health disclaimer and given consent. Data DPDP
          policy.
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
