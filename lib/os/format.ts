/** FREAK OS · Formatting helpers (INR, IST dates). */

export function formatINR(amount: number, opts?: { decimals?: boolean }): string {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: opts?.decimals ? 2 : 0,
    maximumFractionDigits: opts?.decimals ? 2 : 0,
  }).format(amount);
}

/** Format in the gym's configured currency (settings.currency, default INR). */
export function formatMoney(amount: number, currency?: string | null, opts?: { decimals?: boolean }): string {
  const code = (currency?.trim().toUpperCase() || "INR").slice(0, 3);
  try {
    return new Intl.NumberFormat("en-IN", {
      style: "currency",
      currency: code,
      minimumFractionDigits: opts?.decimals ? 2 : 0,
      maximumFractionDigits: opts?.decimals ? 2 : 0,
    }).format(amount);
  } catch {
    return formatINR(amount, opts);
  }
}

/** "12 Jan 2027" */
export function formatDateIST(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  return new Intl.DateTimeFormat("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "Asia/Kolkata",
  }).format(new Date(Date.UTC(y, (m ?? 1) - 1, d ?? 1)));
}

/** "12 Jan 2027, 7:30 pm" */
export function formatDateTimeIST(iso: string): string {
  return new Intl.DateTimeFormat("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZone: "Asia/Kolkata",
  }).format(new Date(iso));
}

/** "7:30 pm" */
export function formatTimeIST(iso: string): string {
  return new Intl.DateTimeFormat("en-IN", {
    hour: "numeric",
    minute: "2-digit",
    timeZone: "Asia/Kolkata",
  }).format(new Date(iso));
}

/** IST calendar date (YYYY-MM-DD) for an ISO timestamp or Date. */
export function istDate(value: string | Date): string {
  const d = typeof value === "string" ? new Date(value) : value;
  if (Number.isNaN(d.getTime())) return typeof value === "string" ? value.slice(0, 10) : "";
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(d);
}
