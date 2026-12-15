/** Pure message types/constants — safe to import from client components. */

export type TemplateRow = {
  id: string;
  channel: string;
  name: string;
  body: string;
  approvalStatus: string;
};

export type LogRow = {
  id: string;
  memberName: string | null;
  leadName: string | null;
  channel: string;
  status: string;
  sentAt: string | null;
  createdAt: string;
};

export type WalletRow = { channel: string; balance: number };

export type Segment = "all_active" | "expiring" | "expired" | "due";

export const TRIGGERS = [
  { trigger: "New admission", message: "Welcome + app link + invoice", channel: "WhatsApp" },
  { trigger: "Expiry −7 / −3 / 0 / +3 / +7 days", message: "Renewal reminder (offer on day −3)", channel: "SMS/WA/Push" },
  { trigger: "Payment due", message: "Due reminder with pay link", channel: "WhatsApp/SMS" },
  { trigger: "Payment received", message: "Receipt", channel: "WhatsApp" },
  { trigger: "Birthday / anniversary", message: "Wish + small offer", channel: "WhatsApp" },
  { trigger: "Absent 5/10 days", message: "\"How are you?\" + free PT offer", channel: "WA/Push" },
  { trigger: "Trial day 1 / end", message: "Follow-up", channel: "WhatsApp" },
  { trigger: "Class booked / reminder", message: "Info + waitlist promote", channel: "Push" },
  { trigger: "Plan freeze/unfreeze", message: "Confirmation", channel: "WhatsApp" },
] as const;

export function renderTemplate(
  body: string,
  vars: Record<string, string | number | null | undefined>
): string {
  return body.replace(/\{(\w+)\}/g, (_m: string, key: string) =>
    vars[key] != null && vars[key] !== "" ? String(vars[key]) : `{${key}}`
  );
}
