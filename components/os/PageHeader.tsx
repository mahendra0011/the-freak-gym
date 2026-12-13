import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

/** Shared page header for owner/member pages (see UI-PLAN.md §2). */
export default function PageHeader({
  eyebrow,
  title,
  subtitle,
  badge,
  actions,
}: {
  eyebrow?: string;
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  badge?: React.ReactNode;
  actions?: React.ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0">
        {eyebrow && (
          <p className="flex items-center gap-1.5 text-[10px] font-semibold tracking-[0.18em] text-os-muted uppercase">
            <span className="h-1 w-1 rounded-full bg-os-accent" />
            {eyebrow}
          </p>
        )}
        <h1 className="mt-2 text-[26px] leading-[1.1] font-semibold tracking-[-0.025em] text-os-text sm:text-[32px]">
          {title}
        </h1>
        {subtitle && (
          <p className="mt-1.5 text-[12.5px] leading-relaxed text-os-muted">
            {subtitle}
          </p>
        )}
      </div>

      <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto sm:justify-end">
        {badge}
        {actions}
      </div>
    </div>
  );
}

export function LiveBadge({ live }: { live: boolean }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[10px] font-semibold tracking-wide uppercase",
        live
          ? "border-os-success/25 bg-os-success/10 text-os-success"
          : "border-os-line bg-os-raised text-os-muted"
      )}
    >
      <span
        className={cn(
          "h-1.5 w-1.5 rounded-full",
          live ? "animate-pulse bg-os-success" : "bg-os-muted"
        )}
      />
      {live ? "Live data" : "Demo data"}
    </span>
  );
}

export { type LucideIcon };
