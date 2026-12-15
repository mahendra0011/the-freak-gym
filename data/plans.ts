export type Plan = {
  id: string;
  name: string;
  durationMonths: number;
  gymOnlyPrice: number; // ₹ — fallback only; live prices come from Plans & Pricing in the OS
  gymPtPrice: number; // ₹ — fallback PT price, used when no "+ PT" plan exists in the OS
  badge?: string;
  popular?: boolean;
  features: string[];
};

export const plans: Plan[] = [
  {
    id: "monthly",
    name: "MONTHLY",
    durationMonths: 1,
    gymOnlyPrice: 1500,
    gymPtPrice: 5500,
    features: [
      "Full access to strength & cardio floor",
      "Air-conditioned training environment",
      "General floor trainer guidance",
      "Locker & restroom access",
    ],
  },
  {
    id: "quarterly",
    name: "QUARTERLY",
    durationMonths: 3,
    gymOnlyPrice: 4000,
    gymPtPrice: 14999,
    badge: "MOST POPULAR",
    popular: true,
    features: [
      "Everything in Monthly plan",
      "Initial fitness & body assessment",
      "Personalized workout split",
      "Basic nutrition counseling",
      "Priority floor support",
    ],
  },
  {
    id: "yearly",
    name: "ANNUAL BEAST",
    durationMonths: 12,
    gymOnlyPrice: 14000,
    gymPtPrice: 48000,
    badge: "BEST VALUE",
    features: [
      "Everything in Quarterly plan",
      "12 months unlimited AC gym access",
      "Monthly progress & body composition check",
      "Custom Indian diet & supplement guide",
      "Guest pass (2 per month)",
    ],
  },
];

export const planOffers = [
  { label: "Admission Fee", value: "₹500 on Monthly & Quarterly · Zero on Annual" },
  { label: "Student Discount", value: "10% OFF with Valid ID" },
  { label: "Couple / Buddy Offer", value: "Special Dual-Member Rates" },
];
