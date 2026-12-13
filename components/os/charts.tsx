"use client";

import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

const AXIS = {
  stroke: "var(--os-text-muted)",
  fontSize: 10,
  tickLine: false,
  axisLine: false,
} as const;

const tooltipStyle = {
  background: "var(--os-surface-raised)",
  border: "1px solid var(--os-border)",
  borderRadius: 10,
  fontSize: 12,
  color: "var(--os-text)",
  boxShadow: "var(--os-shadow-md)",
} as const;

/** Compact sparkline for KPI cards. */
export function Sparkline({
  data,
  dataKey = "value",
  height = 36,
}: {
  data: Array<Record<string, number | string>>;
  dataKey?: string;
  height?: number;
}) {
  return (
    <div style={{ height }} className="w-full">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 2, right: 0, bottom: 0, left: 0 }}>
          <defs>
            <linearGradient id="sparkFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--os-accent)" stopOpacity={0.35} />
              <stop offset="100%" stopColor="var(--os-accent)" stopOpacity={0} />
            </linearGradient>
          </defs>
          <Area
            type="monotone"
            dataKey={dataKey}
            stroke="var(--os-accent)"
            strokeWidth={1.75}
            fill="url(#sparkFill)"
            isAnimationActive
            animationDuration={900}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

/** Full collection/trend area chart with axis + animated draw. */
export function TrendArea({
  data,
  dataKey = "amount",
  labelKey = "label",
  height = 220,
  format = "number",
}: {
  data: Array<Record<string, number | string>>;
  dataKey?: string;
  labelKey?: string;
  height?: number;
  /** Serializable format key — cannot pass a function from a server component. */
  format?: "number" | "inr";
}) {
  const fmt = (n: number) =>
    format === "inr"
      ? new Intl.NumberFormat("en-IN", {
          style: "currency",
          currency: "INR",
          maximumFractionDigits: 0,
        }).format(n)
      : new Intl.NumberFormat("en-IN").format(n);

  // Compact Indian axis labels: ₹1.8L, ₹1.2Cr — avoids clipped currency ticks.
  const fmtAxis = (n: number) => {
    if (format !== "inr") return new Intl.NumberFormat("en-IN").format(n);
    if (Math.abs(n) >= 1_00_00_000) return `₹${(n / 1_00_00_000).toFixed(1)}Cr`;
    if (Math.abs(n) >= 1_00_000) return `₹${(n / 1_00_000).toFixed(1)}L`;
    if (Math.abs(n) >= 1_000) return `₹${Math.round(n / 1_000)}k`;
    return `₹${n}`;
  };
  return (
    <div style={{ height }} className="w-full">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: -8 }}>
          <defs>
            <linearGradient id="trendFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--os-accent)" stopOpacity={0.4} />
              <stop offset="100%" stopColor="var(--os-accent)" stopOpacity={0.02} />
            </linearGradient>
          </defs>
          <XAxis
            dataKey={labelKey}
            {...AXIS}
            tickFormatter={(v: string) =>
              /^\d{4}-\d{2}$/.test(String(v))
                ? new Date(`${v}-01T00:00:00`).toLocaleDateString("en-IN", {
                    month: "short",
                  })
                : String(v)
            }
          />
          <YAxis
            {...AXIS}
            width={58}
            tickFormatter={(v: number) => fmtAxis(v)}
          />
          <Tooltip
            contentStyle={tooltipStyle}
            cursor={{ stroke: "var(--os-border-strong)" }}
            formatter={(v: unknown) => [fmt(Number(v)), "Amount"]}
          />
          <Area
            type="monotone"
            dataKey={dataKey}
            stroke="var(--os-accent)"
            strokeWidth={2.25}
            fill="url(#trendFill)"
            animationDuration={1100}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

/** Vertical bars for mode splits or small comparisons. */
export function TrendBars({
  data,
  dataKey = "amount",
  labelKey = "label",
  height = 180,
  color = "var(--os-accent)",
}: {
  data: Array<Record<string, number | string>>;
  dataKey?: string;
  labelKey?: string;
  height?: number;
  color?: string;
}) {
  return (
    <div style={{ height }} className="w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: -16 }}>
          <XAxis dataKey={labelKey} {...AXIS} />
          <YAxis {...AXIS} width={44} />
          <Tooltip contentStyle={tooltipStyle} cursor={{ fill: "var(--os-accent)", fillOpacity: 0.06 }} />
          <Bar dataKey={dataKey} radius={[6, 6, 0, 0]} fill={color} animationDuration={900} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

const RING_COLORS = [
  "var(--os-accent)",
  "var(--os-success)",
  "var(--os-warning)",
  "var(--os-danger)",
  "var(--os-info)",
  "var(--os-text-muted)",
];

/** Donut used for payment mode / attendance split. */
export function SplitRing({
  data,
  height = 200,
  innerRadius = 56,
  outerRadius = 80,
}: {
  data: Array<{ label: string; amount: number }>;
  height?: number;
  innerRadius?: number;
  outerRadius?: number;
}) {
  const total = data.reduce((s, d) => s + d.amount, 0) || 1;
  return (
    <div style={{ height }} className="w-full">
      <ResponsiveContainer width="100%" height="100%">
        <PieChart>
          <Tooltip contentStyle={tooltipStyle} />
          <Pie
            data={data}
            dataKey="amount"
            nameKey="label"
            innerRadius={innerRadius}
            outerRadius={outerRadius}
            paddingAngle={2}
            stroke="none"
            animationDuration={900}
          >
            {data.map((d, i) => (
              <Cell key={d.label} fill={RING_COLORS[i % RING_COLORS.length]} />
            ))}
          </Pie>
        </PieChart>
      </ResponsiveContainer>
      <p className="-mt-2 text-center text-[10px] text-os-muted">
        Total{" "}
        <span className="font-semibold text-os-text tabular-nums">
          {new Intl.NumberFormat("en-IN").format(total)}
        </span>
      </p>
    </div>
  );
}
