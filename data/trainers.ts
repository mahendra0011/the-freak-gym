import { media } from "@/data/media";

export type Achievement = {
  title: string;
  detail: string;
};

export type Founder = {
  name: string;
  displayName: string;
  role: string;
  credentials: string;
  bio: string;
  instagram: string;
  instagramHandle: string;
  achievements: Achievement[];
  photos: {
    portrait: string;
    stage: string;
    suit: string;
    blazer: string;
    havan: string;
    floor: string;
  };
};

/**
 * Verified owner/head coach profile.
 * Source: @adv_anshul_prajapati Instagram bio + public posts/reels
 * (bio: "BALLB, LLM · Criminal lawyer · Founder of @the_freak_gym
 * @shivom_ventures_co · 🏅 MR.INDIA 2026 · IBBF Mr. MP Men's Physique23").
 * Stage photo: Elite Classic presents MR-INDIA 2026, 7 Feb 2026,
 * Ana Fonte Garden, Margao, Goa.
 */
export const founder: Founder = {
  name: "Anshul Prajapati",
  displayName: "ADV. ANSHUL PRAJAPATI",
  role: "Founder & Head Coach",
  credentials: "BALLB, LLM · Advocate",
  bio: "Criminal lawyer, entrepreneur and competitive physique athlete. Anshul founded The Freak Gym in Sadar, Jabalpur, and leads the floor with a simple ethos — discipline, safe lifting mechanics and long-term consistency. He is also the founder of Shivom Ventures Co.",
  instagram: "https://www.instagram.com/adv_anshul_prajapati/",
  instagramHandle: "@adv_anshul_prajapati",
  achievements: [
    { title: "MR. INDIA 2026", detail: "Men's Physique" },
    { title: "IBBF MR. MP 2023", detail: "Men's Physique" },
    { title: "BALLB · LLM", detail: "Advocate" },
    { title: "FOUNDER", detail: "The Freak Gym · Shivom Ventures" },
  ],
  photos: {
    portrait: media.founder.portrait,
    stage: media.founder.stage,
    suit: media.founder.suit,
    blazer: media.founder.blazer,
    havan: media.founder.havan,
    floor: media.founder.floor,
  },
};
