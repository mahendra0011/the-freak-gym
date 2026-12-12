import { z } from "zod";

export const leadSchema = z.object({
  name: z.string().min(2, "Please enter your name (at least 2 characters)"),
  phone: z
    .string()
    .regex(/^[6-9]\d{9}$/, "Enter a valid 10-digit Indian mobile number"),
  goal: z.enum([
    "Weight Loss",
    "Muscle Gain",
    "Strength",
    "Fitness",
    "Personal Training",
    "Other",
  ]),
  message: z.string().max(300, "Message must be under 300 characters").optional(),
  website: z.string().max(0).optional(), // honeypot
});

export type Lead = z.infer<typeof leadSchema>;
