"use client";

import { useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { ArrowLeft, Star } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import MethodTabs from "./MethodTabs";
import EmailForm from "./EmailForm";
import PhoneForm from "./PhoneForm";
import SuccessScreen from "./SuccessScreen";
import type { Method, Mode } from "./types";
import { EASE } from "./types";

const OAUTH_ERRORS: Record<string, string> = {
  google_not_configured: "Google sign-in is not configured yet.",
  google_cancelled: "Google sign-in was cancelled.",
  google_state_mismatch: "Security check failed. Please try Google sign-in again.",
  google_token_failed: "Could not verify Google login token. Please try again.",
  google_email_unverified: "Your Google email is not verified.",
  account_disabled: "This account is disabled. Contact the gym desk.",
  db_not_configured: "Database is not connected right now.",
  google_failed: "Google sign-in failed. Please try again.",
};

export default function AuthShell({
  googleEnabled = false,
  oauthError = null,
}: {
  googleEnabled?: boolean;
  oauthError?: string | null;
}) {
  const [mode, setMode] = useState<Mode>("login");
  const [method, setMethod] = useState<Method>("email");
  const [done, setDone] = useState(false);
  const [successTarget, setSuccessTarget] = useState("/dashboard");
  const reduce = useReducedMotion();

  const swap = {
    initial: { opacity: 0, y: reduce ? 0 : 8 },
    animate: { opacity: 1, y: 0, transition: { duration: 0.3, ease: EASE } },
    exit: { opacity: 0, y: reduce ? 0 : -8, transition: { duration: 0.18, ease: EASE } },
  };

  return (
    <main className="min-h-dvh bg-[#05070a] text-white lg:grid lg:grid-cols-[1.08fr_1fr]">
      {/* Visual side */}
      <aside className="relative hidden overflow-hidden border-r border-white/8 lg:block">
        <Image
          src="/images/gym-wide-floor.webp"
          alt="The Freak Gym training floor in Sadar, Jabalpur"
          fill
          priority
          sizes="55vw"
          className="object-cover"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-[#05070a]/45 via-[#05070a]/30 to-[#05070a]" />
        <div className="absolute inset-0 bg-gradient-to-t from-[#05070a] via-transparent to-[#05070a]/50" />

        <div className="relative flex h-full flex-col justify-between p-10 xl:p-14">
          <Link href="/" className="flex w-fit items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-md bg-primary font-display text-lg leading-none text-primary-foreground">
              F
            </span>
            <span className="leading-none">
              <span className="block font-display text-[15px] tracking-tight text-white">
                THE FREAK GYM
              </span>
              <span className="mt-1 block font-accent text-[9px] tracking-[0.16em] text-white/45 uppercase">
                Sadar · Jabalpur
              </span>
            </span>
          </Link>

          <div className="max-w-md">
            <div className="inline-flex items-center gap-2 rounded-full border border-white/12 bg-black/40 px-3 py-1.5 backdrop-blur">
              <Star className="h-3 w-3 fill-[#00e676] text-[#00e676]" />
              <span className="text-[11px] font-semibold text-white">
                4.8 on Google
              </span>
              <span className="text-[11px] text-white/40">· 64 reviews</span>
            </div>

            <h2 className="mt-5 font-display text-[2.6rem] leading-[1.05] text-white xl:text-[3.2rem]">
              Stronger starts with showing up.
            </h2>
            <p className="mt-4 max-w-sm text-sm leading-relaxed text-white/55">
              Track your plan, book sessions and stay accountable — all in one
              place.
            </p>
          </div>
        </div>
      </aside>

      {/* Form side */}
      <section className="relative flex min-h-dvh flex-col">
        <div className="flex items-center justify-between px-5 py-4 lg:hidden">
          <Link href="/" className="flex items-center gap-2">
            <span className="flex h-7 w-7 items-center justify-center rounded-md bg-primary font-display text-base leading-none text-primary-foreground">
              F
            </span>
            <span className="font-display text-[13px] text-white">
              THE FREAK GYM
            </span>
          </Link>
          <Link
            href="/"
            aria-label="Back to site"
            className="inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs text-white/50 transition hover:text-white"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Back
          </Link>
        </div>

        <div className="flex flex-1 items-center justify-center px-5 pb-12 sm:px-8 lg:py-12">
          <div className="w-full max-w-[380px]">
            {done ? (
              <SuccessScreen target={successTarget} />
            ) : (
              <motion.div
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.5, ease: EASE }}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="font-accent text-[10px] font-medium tracking-[0.18em] text-[#7cc4ff] uppercase">
                    Dashboard &amp; Onboarding
                  </p>
                  <div className="flex items-center gap-1.5">
                    <Link
                      href="/join?mode=enquiry"
                      className="rounded-md border border-white/15 bg-white/[0.04] px-2.5 py-1 text-[11px] font-medium text-white/80 transition hover:border-[#0a8cff]/50 hover:text-white"
                    >
                      Enquiry
                    </Link>
                    <Link
                      href="/join"
                      className="rounded-md border border-[#0a8cff]/35 bg-[#0a8cff]/15 px-2.5 py-1 text-[11px] font-semibold text-[#7cc4ff] transition hover:bg-[#0a8cff]/25"
                    >
                      Join Gym
                    </Link>
                  </div>
                </div>

                <AnimatePresence mode="wait">
                  <motion.h1
                    key={mode}
                    {...swap}
                    className="mt-2 font-display text-[2rem] leading-tight text-white"
                  >
                    {mode === "login" ? "Login in Dashboard" : "Create your account"}
                  </motion.h1>
                </AnimatePresence>

                <p className="mt-1.5 text-[13px] text-white/45">
                  {mode === "login"
                    ? "Sign in for Member App or Admin Dashboard, or send a quick enquiry."
                    : "Join The Freak Gym community in Jabalpur."}
                </p>

                <MethodTabs method={method} onChange={setMethod} />

                {oauthError && (
                  <p
                    role="alert"
                    className="mt-4 rounded-lg border border-[#ff4d4d]/30 bg-[#ff4d4d]/10 px-3 py-2 text-[12px] text-[#ff8a8a]"
                  >
                    {OAUTH_ERRORS[oauthError] ?? "Sign-in failed. Please try again."}
                  </p>
                )}

                <AnimatePresence mode="wait">
                  <motion.div key={`${mode}-${method}`} {...swap} className="mt-5">
                    {method === "email" ? (
                      <EmailForm
                        mode={mode}
                        onSuccess={(role) => {
                          setSuccessTarget(role && role !== "member" ? "/owner" : "/dashboard");
                          setDone(true);
                        }}
                      />
                    ) : (
                      <PhoneForm
                        mode={mode}
                        onSuccess={(role) => {
                          setSuccessTarget(role && role !== "member" ? "/owner" : "/dashboard");
                          setDone(true);
                        }}
                      />
                    )}
                  </motion.div>
                </AnimatePresence>

                {googleEnabled && (
                  <>
                    <div className="my-5 flex items-center gap-3">
                      <span className="h-px flex-1 bg-white/10" />
                      <span className="text-[11px] font-medium tracking-wider text-white/35 uppercase">
                        or
                      </span>
                      <span className="h-px flex-1 bg-white/10" />
                    </div>
                    <a
                      href="/api/auth/google"
                      className="flex h-11 w-full items-center justify-center gap-2.5 rounded-lg border border-white/14 bg-white/[0.04] text-[13px] font-semibold text-white transition hover:border-white/25 hover:bg-white/[0.09]"
                    >
                      <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                        <path
                          fill="#4285F4"
                          d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
                        />
                        <path
                          fill="#34A853"
                          d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
                        />
                        <path
                          fill="#FBBC05"
                          d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
                        />
                        <path
                          fill="#EA4335"
                          d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
                        />
                      </svg>
                      Continue with Google
                    </a>
                  </>
                )}

                <p className="mt-7 text-center text-[13px] text-white/45">
                  {mode === "login" ? "New here?" : "Already a member?"}{" "}
                  <button
                    type="button"
                    onClick={() => setMode(mode === "login" ? "signup" : "login")}
                    className="font-semibold text-white underline-offset-4 transition hover:underline"
                  >
                    {mode === "login" ? "Create an account" : "Sign in"}
                  </button>
                </p>

                <p className="mt-6 text-center text-[10px] leading-relaxed text-white/25">
                  By continuing you agree to our{" "}
                  <Link href="/privacy" className="text-white/45 underline underline-offset-2">
                    privacy policy
                  </Link>
                  .
                </p>
              </motion.div>
            )}
          </div>
        </div>
      </section>
    </main>
  );
}
