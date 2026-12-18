/** Tiny date helpers shared by wellness modules (pure). */

export function addDaysISO(iso: string, delta: number): string {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + delta);
  return d.toISOString().slice(0, 10);
}

export function addWeeks(iso: string, weeks: number): string {
  return addDaysISO(iso, weeks * 7);
}
