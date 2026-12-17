import { z } from "zod";

export const LEAD_STAGES = [
  "new",
  "contacted",
  "trial_booked",
  "trial_done",
  "negotiation",
  "joined",
  "lost",
] as const;

export const LEAD_TEMPERATURES = ["hot", "warm", "cold"] as const;

export const LEAD_STAGE_LABEL: Record<(typeof LEAD_STAGES)[number], string> = {
  new: "New",
  contacted: "Contacted",
  trial_booked: "Trial booked",
  trial_done: "Trial done",
  negotiation: "Negotiation",
  joined: "Joined",
  lost: "Not joined",
};

export const leadSchema = z.object({
  name: z.string().min(2, "Enter your name"),
  phone: z.string().regex(/^[6-9]\d{9}$/, "Enter a valid 10-digit mobile number"),
  source: z.string().optional(),
  interest: z.string().optional(),
  temperature: z.enum(LEAD_TEMPERATURES).default("warm"),
  followUpDate: z.string().optional(),
  notes: z.string().optional(),
});

export type LeadValues = z.infer<typeof leadSchema>;
