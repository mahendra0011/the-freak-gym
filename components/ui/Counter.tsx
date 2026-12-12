"use client";

import CountUp from "@/components/reactbits/CountUp";

export default function Counter({
  to,
  suffix = "",
  label,
  decimals = 0,
}: {
  to: number;
  suffix?: string;
  label: string;
  decimals?: number;
}) {
  return (
    <div className="border-t border-border pt-3">
      <CountUp
        to={to}
        decimals={decimals}
        suffix={suffix}
        className="block font-display text-3xl text-foreground tabular-nums md:text-4xl"
      />
      <span className="mt-1 block text-xs font-medium text-muted-foreground">
        {label}
      </span>
    </div>
  );
}
