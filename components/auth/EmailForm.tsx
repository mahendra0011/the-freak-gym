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
import { emailLogin, emailSignup } from "@/app/actions/auth";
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
  const [resetSent, setResetSent] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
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

      {mode === "login" && (
        <div className="flex justify-end">
          <button
            type="button"
            onClick={() => setResetSent(true)}
            className="text-xs text-white/45 transition hover:text-white"
          >
            {resetSent ? "Reset link sent ✓" : "Forgot password?"}
          </button>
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
