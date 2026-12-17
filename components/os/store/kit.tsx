"use client";

import { useRouter } from "next/navigation";
import { useCallback, useState, type ReactNode } from "react";
import { X } from "lucide-react";
import type { StoreActionResult } from "@/app/actions/store";
import { cn } from "@/lib/utils";

/* ------------------------------- runner ------------------------------- */

export function useRunner() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);

  const run = useCallback(
    async <T,>(
      fn: () => Promise<StoreActionResult<T>>,
      opts?: { success?: string; onOk?: (data: T) => void; refresh?: boolean }
    ): Promise<T | null> => {
      setBusy(true);
      setError(null);
      setNote(null);
      try {
        const res = await fn();
        if (!res.ok) {
          setError(res.error);
          return null;
        }
        if (opts?.success) setNote(opts.success);
        opts?.onOk?.(res.data);
        if (opts?.refresh !== false) router.refresh();
        return res.data;
      } catch (e) {
        setError(e instanceof Error ? e.message : "something wrong is done. Try again.");
        return null;
      } finally {
        setBusy(false);
      }
    },
    [router]
  );

  return { run, busy, error, note, setError, setNote };
}

/* ------------------------------ primitives ------------------------------ */

export function Btn({
  children,
  variant = "primary",
  size = "sm",
  type = "button",
  onClick,
  disabled,
  className,
  title,
}: {
  children: ReactNode;
  variant?: "primary" | "secondary" | "ghost" | "danger" | "success";
  size?: "sm" | "md";
  type?: "button" | "submit";
  onClick?: () => void;
  disabled?: boolean;
  className?: string;
  title?: string;
}) {
  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled}
      title={title}
      className={cn(
        "os-btn",
        variant === "primary" && "os-btn-primary",
        variant === "secondary" && "os-btn-secondary",
        variant === "ghost" && "os-btn-ghost",
        variant === "danger" && "os-btn-danger",
        variant === "success" && "os-btn-success",
        size === "sm" && "os-btn-sm",
        className
      )}
    >
      {children}
    </button>
  );
}

export function Field({
  label,
  hint,
  children,
  className,
}: {
  label: string;
  hint?: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <label className={cn("block", className)}>
      <span className="mb-1 block text-[11px] font-semibold tracking-wide text-os-muted uppercase">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-[10.5px] text-os-muted">{hint}</span>}
    </label>
  );
}

export function Banner({ error, note }: { error?: string | null; note?: string | null }) {
  if (!error && !note) return null;
  return (
    <div
      className={cn(
        "rounded-xl border px-3 py-2 text-[12px] font-medium",
        error
          ? "border-os-danger/30 bg-os-danger-soft text-os-danger"
          : "border-os-success/30 bg-os-success-soft text-os-success"
      )}
    >
      {error ?? note}
    </div>
  );
}

export function Modal({
  open,
  title,
  onClose,
  children,
  wide,
  footer,
}: {
  open: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
  wide?: boolean;
  footer?: ReactNode;
}) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/60 p-3 sm:p-6" onMouseDown={onClose}>
      <div
        className={cn(
          "my-4 w-full rounded-2xl border border-os-line bg-os-surface shadow-2xl",
          wide ? "max-w-3xl" : "max-w-lg"
        )}
        onMouseDown={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-os-line px-4 py-3">
          <h3 className="text-[14px] font-semibold text-os-text">{title}</h3>
          <button type="button" onClick={onClose} className="rounded-lg p-1 text-os-muted hover:bg-os-raised hover:text-os-text">
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="max-h-[75vh] overflow-y-auto p-4">{children}</div>
        {footer && <div className="flex flex-wrap justify-end gap-2 border-t border-os-line px-4 py-3">{footer}</div>}
      </div>
    </div>
  );
}

export function SectionCard({
  title,
  desc,
  action,
  children,
  className,
}: {
  title?: string;
  desc?: string;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={cn("rounded-2xl border border-os-line bg-os-surface", className)}>
      {(title || action) && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-os-line px-4 py-3">
          <div>
            {title && <h2 className="text-[13px] font-semibold text-os-text">{title}</h2>}
            {desc && <p className="mt-0.5 text-[11px] text-os-muted">{desc}</p>}
          </div>
          {action}
        </div>
      )}
      {children}
    </section>
  );
}

export const inputCls = "os-input w-full";
export const selectCls = "os-select w-full";

export function StatusTag({ status }: { status: string }) {
  const s = status.toLowerCase();
  const tone =
    ["paid", "approved", "active", "completed", "received", "ok"].includes(s)
      ? "border-os-success/30 bg-os-success-soft text-os-success"
      : ["due", "pending", "partial", "review", "sent", "partially_received", "low", "counting"].includes(s)
        ? "border-os-warning/30 bg-os-warning-soft text-os-warning"
        : ["cancelled", "rejected", "inactive", "expired", "draft"].includes(s)
          ? "border-os-danger/30 bg-os-danger-soft text-os-danger"
          : "border-os-line bg-os-raised text-os-secondary";
  return (
    <span className={cn("inline-flex rounded-full border px-2 py-0.5 text-[10px] font-semibold tracking-wide uppercase", tone)}>
      {status.replace(/_/g, " ")}
    </span>
  );
}

export function num(v: string | number, fallback = 0): number {
  const n = typeof v === "number" ? v : Number(v);
  return Number.isFinite(n) ? n : fallback;
}

export function todayInput(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
}

export function money2(n: number): string {
  return `₹${(Math.round((n + Number.EPSILON) * 100) / 100).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}
