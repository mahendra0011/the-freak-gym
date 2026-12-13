import { z } from "zod";

export const PLAN_TYPES = [
  "monthly",
  "quarterly",
  "half_yearly",
  "yearly",
  "day_pass",
  "student",
  "couple",
  "corporate",
] as const;

export const planSchema = z.object({
  id: z.string().optional(),
  name: z.string().min(2, "Enter the plan name"),
  type: z.enum(PLAN_TYPES),
  durationDays: z.number().int().min(1, "Duration must be at least 1 day").max(1000),
  price: z.number().min(0, "Price 0+"),
  joiningFee: z.number().min(0).default(0),
  gstPercent: z.number().min(0).max(28).default(18),
  freezeDaysAllowed: z.number().int().min(0).max(180).default(0),
  bonusDays: z.number().int().min(0).max(180).default(0),
});

export type PlanValues = z.infer<typeof planSchema>;

export const PLAN_TYPE_LABEL: Record<(typeof PLAN_TYPES)[number], string> = {
  monthly: "Monthly",
  quarterly: "Quarterly",
  half_yearly: "Half-yearly",
  yearly: "Yearly",
  day_pass: "Day pass",
  student: "Student",
  couple: "Couple",
  corporate: "Corporate",
};
