"use client";

import { forwardRef, useEffect, useId, type InputHTMLAttributes } from "react";
import { motion } from "motion/react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

type Props = InputHTMLAttributes<HTMLInputElement> & {
  label: string;
  error?: string;
  prefix?: string;
  hint?: string;
};

const Field = forwardRef<HTMLInputElement, Props>(
  ({ label, error, prefix, hint, id, className = "", ...rest }, ref) => {
    const autoId = useId();
    useEffect(() => {
      try {
        sessionStorage.removeItem("freak:welcome_shown");
      } catch {}
    }, []);
    const fid = id ?? `f-${label.toLowerCase().replace(/\s+/g, "-")}-${autoId}`;

    return (
      <motion.div
        animate={error ? { x: [0, -6, 6, -4, 4, 0] } : { x: 0 }}
        transition={{ duration: 0.35 }}
      >
        <Label htmlFor={fid}>{label}</Label>
        <div className="relative">
          {prefix && (
            <span className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-sm text-white/40">
              {prefix}
            </span>
          )}
          <Input
            id={fid}
            ref={ref}
            aria-invalid={!!error}
            aria-describedby={error ? `${fid}-e` : undefined}
            className={`${prefix ? "!pl-12" : ""} ${error ? "border-[#ff4d4d]/60 focus:border-[#ff4d4d]" : ""} ${className}`}
            {...rest}
          />
        </div>
        {hint && !error && (
          <p className="mt-1.5 text-[11px] text-white/35">{hint}</p>
        )}
        <p
          id={`${fid}-e`}
          role="alert"
          aria-live="polite"
          className={`overflow-hidden text-[11px] text-[#ff4d4d] transition-all duration-200 ${
            error ? "mt-1.5 max-h-8 opacity-100" : "max-h-0 opacity-0"
          }`}
        >
          {error}
        </p>
      </motion.div>
    );
  }
);

Field.displayName = "Field";
export default Field;
