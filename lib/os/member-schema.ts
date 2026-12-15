import { z } from "zod";

/** Shared client/server validation for the admission form (M1/M2). */
export const newMemberSchema = z.object({
  name: z.string().min(2, "Enter the member's name"),
  phone: z.string().regex(/^[6-9]\d{9}$/, "Enter a valid 10-digit mobile number"),
  email: z
    .union([z.string().email("Enter a valid email"), z.literal("")])
    .optional(),
  gender: z.enum(["male", "female", "other", ""]).optional(),
  dob: z.string().optional(),
  planId: z.string().optional(),
  batchId: z.string().optional(),
  startDate: z.string().optional(),
  // Empty numeric inputs arrive as NaN from valueAsNumber — treat as unset.
  payNow: z.preprocess(
    (v) => (v === "" || v == null || (typeof v === "number" && Number.isNaN(v)) ? undefined : v),
    z.coerce.number().min(0).optional()
  ),
  payMode: z.enum(["", "cash", "upi", "card", "netbanking", "cheque", "online"]).optional(),
  installments: z.preprocess(
    (v) => (v === "" || v == null || (typeof v === "number" && Number.isNaN(v)) ? undefined : v),
    z.coerce.number().int().min(1).max(12).optional()
  ),
  couponCode: z.string().optional(),
  source: z.string().optional(),
  photoUrl: z.string().optional(),
  customFields: z.record(z.string(), z.string()).optional(),
  emergencyName: z.string().optional(),
  emergencyPhone: z.string().optional(),
  emergencyRelation: z.string().optional(),
  conditions: z.string().optional(),
  injuries: z.string().optional(),
  notes: z.string().optional(),
  consent: z.boolean().refine((v) => v, "Consent is required"),
});

export type NewMemberValues = z.infer<typeof newMemberSchema>;

export function financialYearLabel(iso: string): string {
  const [yStr, mStr] = iso.split("-");
  const y = Number(yStr);
  const m = Number(mStr);
  // Indian FY: April to March
  return m >= 4 ? `${String(y).slice(2)}-${String(y + 1).slice(2)}` : `${String(y - 1).slice(2)}-${String(y).slice(2)}`;
}
