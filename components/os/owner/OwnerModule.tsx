import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { cn } from "@/lib/utils";

export function ModuleHeader({
  title,
  desc,
  action,
}: {
  title: string;
  desc: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-3">
      <div>
        <Link
          href="/owner"
          className="inline-flex items-center gap-1.5 text-[11px] font-medium text-os-muted transition hover:text-os-text"
        >
          <ArrowLeft className="h-3 w-3" /> Dashboard
        </Link>
        <h1 className="mt-2 text-[26px] leading-[1.1] font-semibold tracking-[-0.025em] text-os-text sm:text-[32px]">
          {title}
        </h1>
        <p className="mt-1.5 max-w-2xl text-[12.5px] leading-relaxed text-os-muted">{desc}</p>
      </div>
      {action}
    </div>
  );
}

export function StatGrid({
  items,
}: {
  items: { label: string; value: string | number; hint?: string }[];
}) {
  return (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
      {items.map((item) => (
        <div key={item.label} className="rounded-2xl border border-os-line bg-os-surface p-4">
          <p className="text-[10px] font-semibold tracking-[0.16em] text-os-muted uppercase">
            {item.label}
          </p>
          <p className="mt-2 text-[22px] font-semibold tracking-[-0.02em] text-os-text tabular-nums">
            {item.value}
          </p>
          {item.hint && <p className="mt-1 text-[11px] text-os-muted">{item.hint}</p>}
        </div>
      ))}
    </div>
  );
}

export function Panel({
  title,
  action,
  children,
  className,
}: {
  title?: string;
  action?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section className={cn("overflow-hidden rounded-2xl border border-os-line bg-os-surface", className)}>
      {(title || action) && (
        <div className="flex items-center justify-between gap-3 border-b border-os-line px-4 py-3">
          <h2 className="text-[13px] font-semibold text-os-text">{title}</h2>
          {action}
        </div>
      )}
      {children}
    </section>
  );
}

export function Empty({ title, hint }: { title: string; hint?: string }) {
  return (
    <div className="px-5 py-10 text-center">
      <p className="text-[13px] font-semibold text-os-text">{title}</p>
      {hint && <p className="mx-auto mt-1 max-w-md text-[11.5px] leading-relaxed text-os-muted">{hint}</p>}
    </div>
  );
}

export function Table({
  head,
  children,
}: {
  head: string[];
  children: React.ReactNode;
}) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[640px] text-left text-[12px]">
        <thead>
          <tr className="border-b border-os-line text-[10px] tracking-[0.14em] text-os-muted uppercase">
            {head.map((h) => (
              <th key={h} className="px-4 py-2.5 font-semibold">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-os-line/70">{children}</tbody>
      </table>
    </div>
  );
}

export function Tag({ tone = "neutral", children }: { tone?: "ok" | "warn" | "bad" | "neutral"; children: React.ReactNode }) {
  const styles = {
    ok: "border-os-success/30 bg-os-success-soft text-os-success",
    warn: "border-os-warning/30 bg-os-warning-soft text-os-warning",
    bad: "border-os-danger/30 bg-os-danger-soft text-os-danger",
    neutral: "border-os-line bg-os-raised text-os-secondary",
  } as const;
  return (
    <span className={cn("inline-flex rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide", styles[tone])}>
      {children}
    </span>
  );
}
