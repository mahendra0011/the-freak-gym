"use client";

import { useState } from "react";
import { useForm, useWatch, type Resolver } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { ArrowUpRight } from "lucide-react";
import {
  loginEmailSchema,
  signupEmailSchema,
  type LoginEmail,
} from "@/lib/auth-schema";
import {
  emailLogin,
  emailSignup,
  requestPasswordReset,
  resetPasswordWithOtp,
} from "@/app/actions/auth";
import { Button } from "@/components/ui/button";
import Field from "./Field";
import PasswordField from "./PasswordField";
import type { FormValues, Mode } from "./types";

export default function EmailForm({
  mode,
  onSuccess,
}: {
  mode: Mode;
  onSuccess: (role?: string) => void;
}) {
  const [serverError, setServerError] = useState<string | null>(null);
  // Password-reset (email OTP) flow state.
  const [resetMode, setResetMode] = useState(false);
  const [resetStep, setResetStep] = useState<"email" | "code">("email");
  const [resetEmail, setResetEmail] = useState("");
  const [resetCode, setResetCode] = useState("");
  const [resetPw, setResetPw] = useState("");
  const [resetDevCode, setResetDevCode] = useState<string | null>(null);
  const [resetBusy, setResetBusy] = useState(false);
  const [resetError, setResetError] = useState<string | null>(null);
  const [resetDone, setResetDone] = useState(false);

  const sendResetCode = async () => {
    setResetError(null);
    setResetBusy(true);
    const res = await requestPasswordReset({ email: resetEmail });
    setResetBusy(false);
    if (res.ok) {
      setResetStep("code");
      setResetDevCode(res.devCode ?? null);
    } else {
      setResetError(res.error ?? "Could not send the reset code");
    }
  };

  const submitReset = async () => {
    setResetError(null);
    setResetBusy(true);
    const res = await resetPasswordWithOtp({ email: resetEmail, code: resetCode, newPassword: resetPw });
    setResetBusy(false);
    if (res.ok) {
      setResetDone(true);
      setResetMode(false);
      setResetStep("email");
      setResetCode("");
      setResetPw("");
    } else {
      setResetError(res.error ?? "Could not reset your password");
    }
  };
  const schema = mode === "login" ? loginEmailSchema : signupEmailSchema;

  const {
    register,
    handleSubmit,
    control,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({
    resolver: zodResolver(schema) as unknown as Resolver<FormValues>,
    mode: "onBlur",
  });

  const passwordValue = useWatch({ control, name: "password" }) ?? "";

  const submit = async (data: FormValues) => {
    setServerError(null);
    const res =
      mode === "login"
        ? await emailLogin({
            email: data.email ?? "",
            password: data.password ?? "",
          })
        : await emailSignup({
            name: data.name ?? "",
            email: data.email ?? "",
            password: data.password ?? "",
          });

    if (res.ok) onSuccess(res.role);
    else setServerError(res.error ?? "Something went wrong. Please try again");
  };

  return (
    <form onSubmit={handleSubmit(submit)} className="space-y-4" noValidate>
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
        label="Email address"
        type="email"
        placeholder="you@example.com"
        autoComplete="email"
        error={errors.email?.message}
        {...register("email")}
      />

      <PasswordField
        showStrength={mode === "signup"}
        value={passwordValue}
        placeholder="••••••••"
        error={errors.password?.message}
        autoComplete={mode === "login" ? "current-password" : "new-password"}
        hint={mode === "signup" ? "8+ characters, one capital, one number." : undefined}
        {...register("password")}
      />

      {mode === "login" && !resetMode && (
        <div className="flex justify-end">
          <button
            type="button"
            onClick={() => {
              setResetMode(true);
              setResetStep("email");
              setResetError(null);
              setResetDone(false);
            }}
            className="text-xs text-white/45 transition hover:text-white"
          >
            Forgot password?
          </button>
        </div>
      )}

      {mode === "login" && resetDone && (
        <p className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs leading-relaxed text-emerald-300">
          Password updated ✓ Sign in with your new password.
        </p>
      )}

      {mode === "login" && resetMode && (
        <div className="space-y-3 rounded-xl border border-white/10 bg-white/[0.03] p-4">
          <p className="text-xs leading-relaxed text-white/60">
            We&apos;ll email a 6-digit reset code to your account email.
          </p>
          <Field
            label="Account email"
            type="email"
            placeholder="you@example.com"
            value={resetEmail}
            onChange={(e) => setResetEmail(e.target.value)}
          />
          {resetStep === "code" && (
            <>
              {resetDevCode && (
                <p className="text-[11px] text-white/45">Dev mode · reset code: {resetDevCode}</p>
              )}
              <Field
                label="Reset code"
                placeholder="6-digit code"
                inputMode="numeric"
                value={resetCode}
                onChange={(e) => setResetCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
              />
              <PasswordField
                label="New password"
                value={resetPw}
                onChange={(e) => setResetPw(e.target.value)}
                placeholder="••••••••"
                autoComplete="new-password"
                hint="8+ characters, one capital, one number."
              />
            </>
          )}
          {resetError && (
            <p role="alert" className="rounded-lg border border-[#ff4d4d]/30 bg-[#ff4d4d]/10 px-3 py-2 text-xs leading-relaxed text-[#ff8a8a]">
              {resetError}
            </p>
          )}
          <div className="flex gap-2">
            {resetStep === "email" ? (
              <Button type="button" size="sm" disabled={resetBusy || !resetEmail.trim()} onClick={sendResetCode}>
                {resetBusy ? "Sending…" : "Send reset code"}
              </Button>
            ) : (
              <Button
                type="button"
                size="sm"
                disabled={resetBusy || resetCode.length !== 6 || !resetPw}
                onClick={submitReset}
              >
                {resetBusy ? "Resetting…" : "Reset password"}
              </Button>
            )}
            <button
              type="button"
              onClick={() => {
                setResetMode(false);
                setResetError(null);
              }}
              className="text-xs text-white/45 transition hover:text-white"
            >
              Back to sign in
            </button>
          </div>
        </div>
      )}

      {serverError && (
        <p
          role="alert"
          className="rounded-lg border border-[#ff4d4d]/30 bg-[#ff4d4d]/10 px-3 py-2 text-xs leading-relaxed text-[#ff8a8a]"
        >
          {serverError}
        </p>
      )}

      <Button type="submit" size="lg" disabled={isSubmitting} className="w-full">
        {isSubmitting ? (
          <span className="flex items-center gap-2">
            <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-[#031018]/30 border-t-[#031018]" />
            Please wait…
          </span>
        ) : (
          <>
            {mode === "login" ? "Sign in" : "Create account"}
            <ArrowUpRight className="h-4 w-4" />
          </>
        )}
      </Button>
    </form>
  );
}

export type { LoginEmail };
