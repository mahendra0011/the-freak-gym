import Link from "next/link";
import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import CountUp from "@/components/os/CountUp";

/** KPI card with animated number + optional mini spark bars (UI-PLAN §3). */
export default function StatCard({
  label,
  value,
  hint,
  icon: Icon,
  accent = "text-os-accent",
  href,
  spark,
  count,
  countFormat,
  countPrefix,
  countSuffix,
  live = false,
}: {
  label: string;
  value: string;
  hint?: string;
  icon: LucideIcon;
  accent?: string;
  href?: string;
  /** e.g. last 6 months collection — rendered as mini bars */
  spark?: number[];
  /** When set, animates from 0 → count (value is still used as fallback). */
  count?: number;
  countFormat?: "number" | "inr";
  countPrefix?: string;
  countSuffix?: string;
  /** Shows the small real-time pill. Use only for genuinely live counters. */
  live?: boolean;
}) {
  const gradId = `wave-${label.replace(/[^a-zA-Z0-9]/g, "")}`;
  const waveColor = accent.includes("success")
    ? "#10b981"
    : accent.includes("danger")
      ? "#ef4444"
      : accent.includes("warning")
        ? "#f59e0b"
        : "#2c64ef";

  const iconBg = accent.includes("success")
    ? "bg-emerald-500/12 text-emerald-600 dark:text-emerald-400 ring-1 ring-emerald-500/15"
    : accent.includes("danger")
      ? "bg-rose-500/12 text-rose-600 dark:text-rose-400 ring-1 ring-rose-500/15"
      : accent.includes("warning")
        ? "bg-amber-500/12 text-amber-600 dark:text-amber-400 ring-1 ring-amber-500/15"
        : "bg-blue-500/12 text-blue-600 dark:text-blue-400 ring-1 ring-blue-500/15";

  const hairline = accent.includes("success")
    ? "via-emerald-400/50"
    : accent.includes("danger")
      ? "via-rose-400/50"
      : accent.includes("warning")
        ? "via-amber-400/50"
        : "via-blue-400/50";

  const sparkPoints =
    spark && spark.length > 1
      ? (() => {
          const w = 120;
          const h = 34;
          const pad = 3;
          const lo = Math.min(...spark);
          const hi = Math.max(...spark);
          const span = hi - lo || 1;
          return spark
            .map((v, i) => {
              const x = (i / (spark.length - 1)) * w;
              const y = h - pad - ((v - lo) / span) * (h - pad * 2);
              return `${i === 0 ? "M" : "L"}${x.toFixed(1)} ${y.toFixed(1)}`;
            })
            .join(" ");
        })()
      : null;
  const linePath = sparkPoints ?? "M0 28 Q 22 14, 45 22 T 85 14 T 120 6";
  const areaPath = `${linePath} L 120 34 L 0 34 Z`;

  const inner = (
    <>
      <span
        aria-hidden
        className={cn(
          "pointer-events-none absolute inset-x-4 top-0 h-px bg-gradient-to-r from-transparent to-transparent opacity-0 transition-opacity group-hover:opacity-100",
          hairline
        )}
      />
      <div className="relative z-10 flex items-start justify-between gap-2">
        <div className="flex min-w-0 items-center gap-3">
          <div className={cn("grid size-10 shrink-0 place-items-center rounded-xl", iconBg)}>
            <Icon className="h-4.5 w-4.5" />
          </div>
          <div className="min-w-0">
            <div className="text-[21px] leading-none font-semibold tracking-[-0.02em] text-os-text tabular-nums">
              {typeof count === "number" ? (
                <CountUp
                  value={count}
                  format={countFormat}
                  prefix={countPrefix}
                  suffix={countSuffix}
                />
              ) : (
                value
              )}
            </div>
            <div className="mt-1.5 text-[11px] leading-snug font-medium text-os-muted">
              {label}
            </div>
            {hint && (
              <div className="mt-0.5 truncate text-[10px] text-os-muted/90">
                {hint}
              </div>
            )}
          </div>
        </div>
        {live && (
          <span className="hidden shrink-0 rounded-full bg-os-success-soft px-1.5 py-0.5 text-[9px] font-semibold tracking-wide text-os-success uppercase sm:inline-block">
            Live
          </span>
        )}
      </div>

      <svg
        viewBox="0 0 120 34"
        className="pointer-events-none absolute right-0 bottom-0 hidden h-8 w-28 opacity-75 sm:block"
        preserveAspectRatio="none"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={waveColor} stopOpacity="0.22" />
            <stop offset="100%" stopColor={waveColor} stopOpacity="0.02" />
          </linearGradient>
        </defs>
        <path d={areaPath} fill={`url(#${gradId})`} />
        <path
          d={linePath}
          fill="none"
          stroke={waveColor}
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </>
  );

  const cls =
    "group relative block overflow-hidden rounded-2xl border border-os-line bg-os-surface p-4 shadow-xs transition-all duration-200 hover:-translate-y-0.5 hover:border-os-line-strong hover:shadow-md";

  if (href) {
    return (
      <Link href={href} className={cls}>
        {inner}
      </Link>
    );
  }
  return <div className={cls}>{inner}</div>;
}
