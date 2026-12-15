"use client";

import { useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { ArrowLeft, ArrowUpRight, ShieldCheck } from "lucide-react";
import { sendEmailOtp, verifyEmailOtp } from "@/app/actions/auth";
import { Button } from "@/components/ui/button";
import Field from "./Field";
import OtpInput from "./OtpInput";
import type { Mode } from "./types";
import { EASE } from "./types";

export default function EmailOtpForm({
  mode,
  onSuccess,
}: {
  mode: Mode;
  onSuccess: (role?: string) => void;
}) {
  const [step, setStep] = useState<"email" | "otp">("email");
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [devCode, setDevCode] = useState<string | undefined>(undefined);
  const [serverError, setServerError] = useState<string | null>(null);
  const verifiedRoleRef = useRef<string | undefined>(undefined);

  const sendCode = async () => {
    setServerError(null);
    setBusy(true);
    const res = await sendEmailOtp({ email: email.trim().toLowerCase(), mode });
    setBusy(false);
    if (!res.ok) {
      setServerError(res.error ?? "Could not send the code. Please try again");
      return;
    }
    setDevCode(res.devCode);
    setStep("otp");
  };

  const resend = async () => {
    const res = await sendEmailOtp({ email: email.trim().toLowerCase(), mode });
    if (res.ok) setDevCode(res.devCode);
  };

  return (
    <AnimatePresence mode="wait">
      {step === "email" ? (
        <motion.form
          key="email"
          onSubmit={(e) => {
            e.preventDefault();
            void sendCode();
          }}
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
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          )}
          <Field
            label="Email address"
            type="email"
            placeholder="you@example.com"
            inputMode="email"
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            hint="We'll email you a 6-digit login code — no password needed."
          />

          <Button type="submit" size="lg" disabled={busy || !email.trim()} className="w-full">
            {busy ? (
              <span className="flex items-center gap-2">
                <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-[#031018]/30 border-t-[#031018]" />
                Sending code…
              </span>
            ) : (
              <>
                Send code to email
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
              Code sent to <b className="font-semibold text-white">{email}</b>
            </p>
          </div>

          <div className="mt-4 mb-4 flex items-center justify-between">
            <p className="text-sm font-semibold text-white">Enter the 6-digit code</p>
            <button
              type="button"
              onClick={() => setStep("email")}
              className="inline-flex items-center gap-1 text-[11px] text-white/45 transition hover:text-white"
            >
              <ArrowLeft className="h-3 w-3" /> Change
            </button>
          </div>

          <OtpInput
            onResend={resend}
            onVerify={async (code) => {
              setServerError(null);
              const res = await verifyEmailOtp({
                email: email.trim().toLowerCase(),
                code,
                mode,
                name: name || undefined,
              });
              if (!res.ok) setServerError(res.error ?? "Could not verify the code. Please try again");
              else verifiedRoleRef.current = res.role;
              return res.ok;
            }}
            onSuccess={() => onSuccess(verifiedRoleRef.current)}
          />

          {devCode && (
            <p className="mt-4 text-center text-[10px] leading-relaxed text-white/30">
              Dev mode · email provider pending, code:{" "}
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
