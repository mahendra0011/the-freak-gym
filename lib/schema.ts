import { z } from "zod";

export const leadSchema = z.object({
  name: z.string().min(2, "Please enter your name (at least 2 characters)"),
  phone: z
    .string()
    .regex(/^[6-9]\d{9}$/, "Enter a valid 10-digit Indian mobile number"),
  email: z.union([z.string().email("Enter a valid email"), z.literal("")]).optional(),
  goal: z.string().min(2, "Select what you are interested in").max(80),
  timing: z.string().max(40).optional(),
  heardFrom: z.string().max(60).optional(),
  qrSource: z.string().max(60).optional(),
  message: z.string().max(500, "Message must be under 500 characters").optional(),
  website: z.string().optional(), // honeypot (route checks non-empty -> silent ok)
});

export type Lead = z.infer<typeof leadSchema>;
