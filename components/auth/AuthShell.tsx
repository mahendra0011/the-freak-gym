"use client";

import { useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { ArrowLeft, PlayCircle, Star } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import MethodTabs from "./MethodTabs";
import EmailForm from "./EmailForm";
import PhoneForm from "./PhoneForm";
import EmailOtpForm from "./EmailOtpForm";
import SuccessScreen from "./SuccessScreen";
import { demoLogin } from "@/app/actions/auth";
import type { Method, Mode } from "./types";
import { EASE } from "./types";

export default function AuthShell({
  demoEnabled = false,
}: {
  demoEnabled?: boolean;
}) {
  const [mode, setMode] = useState<Mode>("login");
  const [method, setMethod] = useState<Method>("email");
  const [done, setDone] = useState(false);
  const [demoBusy, setDemoBusy] = useState(false);
  const [demoError, setDemoError] = useState<string | null>(null);
  const [successTarget, setSuccessTarget] = useState("/dashboard");
  const reduce = useReducedMotion();

  const tryDemo = async (role: "member" | "owner") => {
    setDemoError(null);
    setDemoBusy(true);
    const res = await demoLogin(role);
    setDemoBusy(false);
    if (res.ok) {
      setSuccessTarget(role === "owner" ? "/owner" : "/dashboard");
      setDone(true);
    } else setDemoError(res.error ?? "Demo login failed. Please try again");
  };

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
                <p className="font-accent text-[10px] font-medium tracking-[0.18em] text-[#7cc4ff] uppercase">
                  Member access
                </p>

                <AnimatePresence mode="wait">
                  <motion.h1
                    key={mode}
                    {...swap}
                    className="mt-2 font-display text-[2rem] leading-tight text-white"
                  >
                    {mode === "login" ? "Welcome back" : "Create your account"}
                  </motion.h1>
                </AnimatePresence>

                <p className="mt-1.5 text-[13px] text-white/45">
                  {mode === "login"
                    ? "Sign in to view your plan and progress."
                    : "Join The Freak Gym community in Jabalpur."}
                </p>

                <MethodTabs method={method} onChange={setMethod} />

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
                    ) : method === "phone" ? (
                      <PhoneForm
                        mode={mode}
                        onSuccess={(role) => {
                          setSuccessTarget(role && role !== "member" ? "/owner" : "/dashboard");
                          setDone(true);
                        }}
                      />
                    ) : (
                      <EmailOtpForm
                        mode={mode}
                        onSuccess={(role) => {
                          setSuccessTarget(role && role !== "member" ? "/owner" : "/dashboard");
                          setDone(true);
                        }}
                      />
                    )}
                  </motion.div>
                </AnimatePresence>

                <div className="my-6 flex items-center gap-3">
                  <span className="h-px flex-1 bg-white/8" />
                  <span className="font-accent text-[9px] tracking-[0.16em] text-white/25 uppercase">
                    or
                  </span>
                  <span className="h-px flex-1 bg-white/8" />
                </div>

                <button
                  type="button"
                  className="flex h-11 w-full items-center justify-center gap-2.5 rounded-lg border border-white/10 bg-white/[0.03] text-[13px] font-semibold text-white/85 transition hover:border-white/20 hover:bg-white/[0.06]"
                >
                  <svg viewBox="0 0 24 24" className="h-4 w-4" aria-hidden="true">
                    <path
                      fill="#4285F4"
                      d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.76h3.57c2.08-1.92 3.27-4.74 3.27-8.09Z"
                    />
                    <path
                      fill="#34A853"
                      d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.76c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84A11 11 0 0 0 12 23Z"
                    />
                    <path
                      fill="#FBBC05"
                      d="M5.84 14.11a6.6 6.6 0 0 1 0-4.22V7.05H2.18a11 11 0 0 0 0 9.9l3.66-2.84Z"
                    />
                    <path
                      fill="#EA4335"
                      d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1A11 11 0 0 0 2.18 7.05l3.66 2.84C6.71 7.31 9.14 5.38 12 5.38Z"
                    />
                  </svg>
                  Continue with Google
                </button>

                {demoEnabled && (
                  <>
                    <div className="mt-3 grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => tryDemo("member")}
                        disabled={demoBusy}
                        className="flex h-11 items-center justify-center gap-2 rounded-lg border border-dashed border-[#00e676]/35 bg-[#00e676]/[0.06] text-[12px] font-semibold text-[#7dffb8] transition hover:bg-[#00e676]/[0.12] disabled:opacity-50"
                      >
                        <PlayCircle className="h-4 w-4 shrink-0" />
                        Demo member
                      </button>
                      <button
                        type="button"
                        onClick={() => tryDemo("owner")}
                        disabled={demoBusy}
                        className="flex h-11 items-center justify-center gap-2 rounded-lg border border-dashed border-[#0a8cff]/40 bg-[#0a8cff]/[0.08] text-[12px] font-semibold text-[#7cc4ff] transition hover:bg-[#0a8cff]/[0.16] disabled:opacity-50"
                      >
                        <PlayCircle className="h-4 w-4 shrink-0" />
                        Demo owner
                      </button>
                    </div>
                    <p className="mt-2 text-center text-[10px] text-white/30">
                      demo@thefreakgym.in (member) · demo-owner@thefreakgym.in (owner) · dev only
                    </p>
                    {demoError && (
                      <p
                        role="alert"
                        className="mt-2 rounded-lg border border-[#ff4d4d]/30 bg-[#ff4d4d]/10 px-3 py-2 text-center text-[11px] text-[#ff8a8a]"
                      >
                        {demoError}
                      </p>
                    )}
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
