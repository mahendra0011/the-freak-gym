"use client";

import * as React from "react";
import Link from "next/link";
import { cn } from "@/lib/utils";

/* ------------------------------------------------------------------ button */

type Variant = "primary" | "secondary" | "ghost" | "danger" | "success";
type Size = "sm" | "md" | "lg" | "icon";

const VARIANTS: Record<Variant, string> = {
  primary: "os-btn-primary",
  secondary: "os-btn-secondary",
  ghost: "os-btn-ghost",
  danger: "os-btn-danger",
  success: "os-btn-success",
};
const SIZES: Record<Size, string> = {
  sm: "os-btn-sm",
  md: "",
  lg: "os-btn-lg",
  icon: "os-icon-btn",
};

export function buttonClass(
  variant: Variant = "primary",
  size: Size = "md",
  className?: string
) {
  return cn("os-btn", VARIANTS[variant], SIZES[size], className);
}

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  size?: Size;
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant = "primary", size = "md", type = "button", ...props }, ref) => (
    <button
      ref={ref}
      type={type}
      className={buttonClass(variant, size, className)}
      {...props}
    />
  )
);
Button.displayName = "Button";

export function ButtonLink({
  href,
  variant = "primary",
  size = "md",
  className,
  children,
  ...props
}: React.ComponentProps<typeof Link> & {
  variant?: Variant;
  size?: Size;
}) {
  return (
    <Link href={href} className={buttonClass(variant, size, className)} {...props}>
      {children}
    </Link>
  );
}

/* ------------------------------------------------------------------- badge */

export type BadgeTone =
  | "neutral"
  | "accent"
  | "success"
  | "warning"
  | "danger"
  | "muted";

const TONES: Record<BadgeTone, string> = {
  neutral: "",
  accent: "os-badge-accent",
  success: "os-badge-success",
  warning: "os-badge-warning",
  danger: "os-badge-danger",
  muted: "os-badge-muted",
};

export function Badge({
  tone = "neutral",
  dot = false,
  className,
  children,
}: {
  tone?: BadgeTone;
  dot?: boolean;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <span className={cn("os-badge", dot && "os-badge-dot", TONES[tone], className)}>
      {children}
    </span>
  );
}

/* -------------------------------------------------------------------- card */

export function Card({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("os-card", className)} {...props} />;
}

export function CardHeader({
  title,
  subtitle,
  action,
  className,
}: {
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  action?: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex items-center justify-between gap-3 border-b border-os-line px-5 py-4",
        className
      )}
    >
      <div className="min-w-0">
        <h2 className="os-section-title">{title}</h2>
        {subtitle && <p className="os-section-sub mt-0.5">{subtitle}</p>}
      </div>
      {action}
    </div>
  );
}

export function CardBody({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("p-5", className)} {...props} />;
}

/* ------------------------------------------------------------------ inputs */

export const Input = React.forwardRef<
  HTMLInputElement,
  React.InputHTMLAttributes<HTMLInputElement>
>(({ className, ...props }, ref) => (
  <input ref={ref} className={cn("os-input", className)} {...props} />
));
Input.displayName = "Input";

export const Textarea = React.forwardRef<
  HTMLTextAreaElement,
  React.TextareaHTMLAttributes<HTMLTextAreaElement>
>(({ className, ...props }, ref) => (
  <textarea ref={ref} className={cn("os-textarea", className)} {...props} />
));
Textarea.displayName = "Textarea";

export const Select = React.forwardRef<
  HTMLSelectElement,
  React.SelectHTMLAttributes<HTMLSelectElement>
>(({ className, ...props }, ref) => (
  <select ref={ref} className={cn("os-select", className)} {...props} />
));
Select.displayName = "Select";

export function Field({
  label,
  hint,
  children,
  className,
}: {
  label: string;
  hint?: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={className}>
      <label className="os-label">{label}</label>
      {children}
      {hint && <p className="os-help">{hint}</p>}
    </div>
  );
}

/* --------------------------------------------------------------- segmented */

export function Segmented<T extends string>({
  options,
  value,
  onChange,
  className,
}: {
  options: { value: T; label: React.ReactNode }[];
  value: T;
  onChange: (v: T) => void;
  className?: string;
}) {
  return (
    <div className={cn("os-segmented", className)} role="tablist">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="tab"
          aria-selected={value === o.value}
          data-active={value === o.value}
          onClick={() => onChange(o.value)}
          className="os-segmented-item"
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

/* -------------------------------------------------------------- empty/avatar */

export function EmptyState({
  icon: Icon,
  title,
  hint,
  action,
  className,
}: {
  icon: React.ComponentType<{ className?: string }>;
  title: string;
  hint?: string;
  action?: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("os-empty", className)}>
      <div className="relative flex h-20 w-20 items-center justify-center">
        <svg
          aria-hidden="true"
          viewBox="0 0 80 80"
          className="absolute inset-0 h-full w-full"
          fill="none"
        >
          <circle cx="40" cy="40" r="36" fill="#0a8cff" fillOpacity="0.08" />
          <circle
            cx="40"
            cy="40"
            r="27"
            stroke="#0a8cff"
            strokeOpacity="0.28"
            strokeWidth="1.5"
            strokeDasharray="4 4"
          />
          <circle cx="15" cy="18" r="3" fill="#7cc4ff" fillOpacity="0.45" />
          <circle cx="66" cy="58" r="2.5" fill="#0a8cff" fillOpacity="0.5" />
        </svg>
        <span className="relative flex h-11 w-11 items-center justify-center rounded-xl border border-[#0a8cff]/30 bg-[#0a8cff]/15 text-[#7cc4ff] shadow-sm">
          <Icon className="h-5 w-5" />
        </span>
      </div>
      <p className="mt-3.5 text-[13.5px] font-semibold text-os-text">{title}</p>
      {hint && <p className="mt-1 max-w-sm text-[11.5px] text-os-muted">{hint}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function Avatar({
  name,
  src,
  accent = false,
  className,
}: {
  name: string;
  src?: string | null;
  accent?: boolean;
  className?: string;
}) {
  const initials = name
    .split(" ")
    .map((p) => p[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();
  if (src) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={src}
        alt={name}
        className={cn("os-avatar object-cover", accent && "os-avatar-accent", className)}
      />
    );
  }
  return (
    <span className={cn("os-avatar", accent && "os-avatar-accent", className)}>
      {initials}
    </span>
  );
}
