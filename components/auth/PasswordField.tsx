"use client";

import { forwardRef, useState, type InputHTMLAttributes } from "react";
import { motion } from "motion/react";
import { Eye, EyeOff } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useId } from "react";
import { passwordScore } from "@/lib/auth-schema";

type Props = InputHTMLAttributes<HTMLInputElement> & {
  label?: string;
  error?: string;
  showStrength?: boolean;
  value?: string;
  hint?: string;
};

const STRENGTH = ["#ff4d4d", "#ff8a00", "#ffd400", "#00e676"];

const PasswordField = forwardRef<HTMLInputElement, Props>(
  ({ error, showStrength, value = "", label = "Password", hint, ...rest }, ref) => {
    const [show, setShow] = useState(false);
    const id = useId();
    const score = passwordScore(value);

    return (
      <div>
        <Label htmlFor={id}>{label}</Label>
        <div className="relative">
          <Input
            id={id}
            ref={ref}
            type={show ? "text" : "password"}
            value={value}
            className={`pr-10 ${error ? "border-[#ff4d4d]/60" : ""}`}
            {...rest}
          />
          <button
            type="button"
            onClick={() => setShow((s) => !s)}
            aria-label={show ? "Hide password" : "Show password"}
            className="absolute top-1/2 right-3 -translate-y-1/2 text-white/35 transition hover:text-white"
          >
            {show ? <EyeOff size={16} /> : <Eye size={16} />}
          </button>
        </div>

        {showStrength && value.length > 0 && (
          <div className="mt-2 flex items-center gap-1.5" aria-hidden="true">
            {[1, 2, 3, 4].map((i) => (
              <motion.span
                key={i}
                className="h-1 flex-1 rounded-full"
                animate={{
                  backgroundColor: i <= score ? STRENGTH[score - 1] : "rgba(255,255,255,.09)",
                }}
                transition={{ duration: 0.25 }}
              />
            ))}
          </div>
        )}

        <p
          role="alert"
          aria-live="polite"
          className={`overflow-hidden text-[11px] text-[#ff4d4d] transition-all duration-200 ${
            error ? "mt-1.5 max-h-8 opacity-100" : "max-h-0 opacity-0"
          }`}
        >
          {error}
        </p>
        {hint && !error && (
          <p className="mt-1.5 text-[11px] text-white/35">{hint}</p>
        )}
      </div>
    );
  }
);

PasswordField.displayName = "PasswordField";
export default PasswordField;
