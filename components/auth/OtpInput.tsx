"use client";

import { useRef, useState, useEffect } from "react";
import { motion } from "motion/react";

export default function OtpInput({
  length = 6,
  onVerify,
  onSuccess,
  onResend,
}: {
  length?: number;
  onVerify: (code: string) => Promise<boolean>;
  onSuccess: () => void;
  onResend?: () => boolean | void | Promise<boolean | void>;
}) {
  const [vals, setVals] = useState<string[]>(Array(length).fill(""));
  const [error, setError] = useState(false);
  const [left, setLeft] = useState(60);
  const [busy, setBusy] = useState(false);
  const refs = useRef<(HTMLInputElement | null)[]>([]);

  useEffect(() => {
    if (left <= 0) return;
    const timer = setTimeout(() => setLeft((l) => l - 1), 1000);
    return () => clearTimeout(timer);
  }, [left]);

  const finish = async (arr: string[]) => {
    if (!arr.every(Boolean) || busy) return;
    setBusy(true);
    try {
      const ok = await onVerify(arr.join(""));
      if (ok) {
        onSuccess();
      } else {
        setError(true);
        setVals(Array(length).fill(""));
        refs.current[0]?.focus();
        setTimeout(() => setError(false), 600);
      }
    } finally {
      // Network/server error also ho to inputs dead na hon.
      setBusy(false);
    }
  };

  const setDigit = (i: number, raw: string) => {
    const digit = raw.replace(/\D/g, "").slice(-1);
    const next = [...vals];
    next[i] = digit;
    setVals(next);
    if (digit && i < length - 1) refs.current[i + 1]?.focus();
    if (digit) finish(next);
  };

  const onPaste = (e: React.ClipboardEvent) => {
    const text = e.clipboardData.getData("text").replace(/\D/g, "").slice(0, length);
    if (!text) return;
    e.preventDefault();
    const next = Array.from({ length }, (_, i) => text[i] ?? "");
    setVals(next);
    refs.current[Math.min(text.length, length - 1)]?.focus();
    finish(next);
  };

  return (
    <div>
      <motion.div
        animate={error ? { x: [0, -8, 8, -6, 6, 0] } : { x: 0 }}
        transition={{ duration: 0.4 }}
        className="flex gap-2"
        onPaste={onPaste}
      >
        {vals.map((v, i) => (
          <input
            key={i}
            ref={(el) => {
              refs.current[i] = el;
            }}
            value={v}
            inputMode="numeric"
            autoComplete={i === 0 ? "one-time-code" : "off"}
            maxLength={1}
            aria-label={`OTP digit ${i + 1}`}
            onChange={(e) => setDigit(i, e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Backspace" && !vals[i] && i > 0) {
                refs.current[i - 1]?.focus();
              }
            }}
            className={`h-12 w-full min-w-0 rounded-lg border bg-white/[0.03] text-center font-display text-lg text-white transition-colors focus:border-primary focus:bg-white/[0.05] focus-visible:outline-none ${
              error
                ? "border-[#ff4d4d]/70"
                : v
                  ? "border-primary/60"
                  : "border-white/10"
            }`}
          />
        ))}
      </motion.div>

      <div className="mt-5 flex items-center justify-between text-xs text-white/45">
        <span>
          {left > 0 ? `Resend in ${left}s` : "Didn't get the code?"}
        </span>
        <button
          type="button"
          disabled={left > 0}
          onClick={async () => {
            try {
              // Server 60s cooldown enforce karta is - timer only success par restart.
              const ok = await onResend?.();
              if (ok !== false) setLeft(60);
            } catch {
              /* parent error dikha dega */
            }
          }}
          className="font-semibold text-[#7cc4ff] transition hover:text-white disabled:opacity-30"
        >
          Resend code
        </button>
      </div>
    </div>
  );
}
