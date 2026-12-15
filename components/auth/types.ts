export type Mode = "login" | "signup";
export type Method = "email" | "phone" | "email-otp";

export const EASE = [0.76, 0, 0.24, 1] as const;

export type FormValues = {
  name?: string;
  email?: string;
  phone?: string;
  password?: string;
};
