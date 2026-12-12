import { z } from "zod";

const phoneField = z
  .string()
  .regex(/^[6-9]\d{9}$/, "Sahi 10 digit mobile number daalo");

const strongPassword = z
  .string()
  .min(8, "Kam se kam 8 characters")
  .regex(/[A-Z]/, "Ek capital letter chahiye")
  .regex(/\d/, "Ek number chahiye");

export const loginEmailSchema = z.object({
  email: z.string().email("Sahi email daalo"),
  password: z.string().min(1, "Password daalo"),
});

export const signupEmailSchema = z.object({
  name: z.string().min(2, "Naam likho"),
  email: z.string().email("Sahi email daalo"),
  password: strongPassword,
});

export const loginPhoneSchema = z.object({ phone: phoneField });

export const signupPhoneSchema = z.object({
  name: z.string().min(2, "Naam likho"),
  phone: phoneField,
});

export const otpSchema = z.object({
  otp: z.string().length(6, "6 digit OTP daalo"),
});

export type LoginEmail = z.infer<typeof loginEmailSchema>;
export type SignupEmail = z.infer<typeof signupEmailSchema>;
export type PhoneValues = z.infer<typeof signupPhoneSchema>;

/** 0 = empty, 1 = weak … 4 = strong */
export function passwordScore(password: string) {
  return [
    password.length >= 8,
    /[A-Z]/.test(password),
    /\d/.test(password),
    /[^A-Za-z0-9]/.test(password),
  ].filter(Boolean).length;
}

/** Demo OTP — backend lagne se pehle sirf UI test ke liye. */
export const DEMO_OTP = "123456";
