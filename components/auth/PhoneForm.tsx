"use client";

import { useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { useForm, type Resolver } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { ArrowLeft, ArrowUpRight, ShieldCheck } from "lucide-react";
import {
  loginPhoneSchema,
  signupPhoneSchema,
} from "@/lib/auth-schema";
import { sendPhoneOtp, verifyPhoneOtp } from "@/app/actions/auth";
import { Button } from "@/components/ui/button";
import Field from "./Field";
import OtpInput from "./OtpInput";
import type { FormValues, Mode } from "./types";
import { EASE } from "./types";

export default function PhoneForm({
  mode,
  onSuccess,
}: {
  mode: Mode;
  onSuccess: (role?: string) => void;
}) {
  const [step, setStep] = useState<"number" | "otp">("number");
  const [channel, setChannel] = useState<"sms" | "whatsapp">("sms");
  const [phone, setPhone] = useState("");
  const [name, setName] = useState("");
  const [devCode, setDevCode] = useState<string | undefined>(undefined);
  const [serverError, setServerError] = useState<string | null>(null);
  const verifiedRoleRef = useRef<string | undefined>(undefined);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({
    resolver: zodResolver(
      mode === "login" ? loginPhoneSchema : signupPhoneSchema
    ) as unknown as Resolver<FormValues>,
    mode: "onBlur",
  });

  const sendOtp = async (data: FormValues) => {
    setServerError(null);
    const res = await sendPhoneOtp({
      phone: data.phone ?? "",
      mode,
      name: data.name,
      channel,
    });
    if (!res.ok) {
      setServerError(res.error ?? "Could not send the OTP. Please try again");
      return;
    }
    setPhone(data.phone ?? "");
    setName(data.name ?? "");
    setDevCode(res.devCode);
    setStep("otp");
  };

  const resendOtp = async () => {
    const res = await sendPhoneOtp({ phone, mode, name, channel });
    if (res.ok) {
      setDevCode(res.devCode);
      return true;
    }
    setServerError(res.error ?? "Could not resend the OTP. Please try again");
    return false;
  };

  return (
    <AnimatePresence mode="wait">
      {step === "number" ? (
        <motion.form
          key="number"
          onSubmit={handleSubmit(sendOtp)}
          className="space-y-4"
          noValidate
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -8 }}
          transition={{ duration: 0.25, ease: EASE }}
        >
          {mode === "signup" && (
            <Field
              label="Full name"
              placeholder="Your name"
              autoComplete="name"
              error={errors.name?.message}
              {...register("name")}
            />
          )}

          <Field
            label="Mobile number"
            prefix="+91"
            placeholder="98765 43210"
            inputMode="numeric"
            maxLength={10}
            autoComplete="tel-national"
            error={errors.phone?.message}
            hint={`We'll send a 6-digit code via ${channel === "whatsapp" ? "WhatsApp" : "SMS"} to this number.`}
            {...register("phone")}
          />

          <div className="space-y-1.5">
            <p className="text-[11px] font-medium text-white/55">Receive OTP via</p>
            <div className="grid grid-cols-2 gap-2">
              {(["sms", "whatsapp"] as const).map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setChannel(c)}
                  aria-pressed={channel === c}
                  className={`h-9 rounded-lg border text-xs font-semibold transition ${
                    channel === c
                      ? "border-[#0a8cff]/60 bg-[#0a8cff]/15 text-[#7cc4ff]"
                      : "border-white/10 bg-white/[0.03] text-white/55 hover:border-white/20 hover:text-white"
                  }`}
                >
                  {c === "sms" ? "Receive via SMS" : "Receive via WhatsApp"}
                </button>
              ))}
            </div>
          </div>

          <Button type="submit" size="lg" disabled={isSubmitting} className="w-full">
            {isSubmitting ? (
              <span className="flex items-center gap-2">
                <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-[#031018]/30 border-t-[#031018]" />
                Sending…
              </span>
            ) : (
              <>
                {channel === "whatsapp" ? "Send WhatsApp code" : "Send SMS code"}
                <ArrowUpRight className="h-4 w-4" />
              </>
            )}
          </Button>

          {serverError && (
            <p
              role="alert"
              className="rounded-lg border border-[#ff4d4d]/30 bg-[#ff4d4d]/10 px-3 py-2 text-xs leading-relaxed text-[#ff8a8a]"
            >
              {serverError}
            </p>
          )}
        </motion.form>
      ) : (
        <motion.div
          key="otp"
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.25, ease: EASE }}
        >
          <div className="flex items-center gap-2.5 rounded-lg border border-[#00e676]/20 bg-[#00e676]/[0.06] px-3.5 py-3">
            <ShieldCheck className="h-4 w-4 shrink-0 text-[#00e676]" />
            <p className="text-xs text-white/70">
              {channel === "whatsapp" ? "WhatsApp" : "SMS"} code sent to{" "}
              <b className="font-semibold text-white">+91 {phone}</b>
            </p>
          </div>

          <div className="mt-4 mb-4 flex items-center justify-between">
            <p className="text-sm font-semibold text-white">Enter the 6-digit code</p>
            <button
              type="button"
              onClick={() => setStep("number")}
              className="inline-flex items-center gap-1 text-[11px] text-white/45 transition hover:text-white"
            >
              <ArrowLeft className="h-3 w-3" /> Change
            </button>
          </div>

          <OtpInput
            onResend={resendOtp}
            onVerify={async (code) => {
              setServerError(null);
              const res = await verifyPhoneOtp({ phone, code, mode, name });
              if (!res.ok) setServerError(res.error ?? "Could not verify the OTP. Please try again");
              else verifiedRoleRef.current = res.role;
              return res.ok;
            }}
            onSuccess={() => onSuccess(verifiedRoleRef.current)}
          />

          {devCode && (
            <p className="mt-4 text-center text-[10px] leading-relaxed text-white/30">
              Dev mode · {channel === "whatsapp" ? "WhatsApp" : "SMS"} provider pending, code:{" "}
              <span className="font-semibold text-[#00e676]">{devCode}</span>
            </p>
          )}

          {serverError && (
            <p
              role="alert"
              className="mt-4 rounded-lg border border-[#ff4d4d]/30 bg-[#ff4d4d]/10 px-3 py-2 text-xs leading-relaxed text-[#ff8a8a]"
            >
              {serverError}
            </p>
          )}
        </motion.div>
      )}
    </AnimatePresence>
  );
}
