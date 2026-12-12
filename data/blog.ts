export type BlogPost = {
  slug: string;
  title: string;
  excerpt: string;
  date: string;
  readMins: number;
  body: string[];
};

export const posts: BlogPost[] = [
  {
    slug: "weight-loss-jabalpur",
    title: "Jabalpur Me Weight Loss Kaise Kare: Practical Roadmap",
    excerpt:
      "Crash diets nahi — sustainable fat loss ka simple plan jo Jabalpur ki daily life ke saath chale.",
    date: "2026-01-10",
    readMins: 6,
    body: [
      "Fat loss ka core rule simple hai: calorie deficit. Par Jabalpur ki routine — office, ghar ka khana, aur limited time — me ise practical banana zaroori hai.",
      "Sabse pehle apna daily step count badhao. Din me 8,000–10,000 steps target karo. Gym me strength training 3–4 din, aur 2 din light cardio.",
      "Khaane me protein badhao: dal, paneer, egg, chicken, curd. Refined carbs aur sugary drinks kam karo. Ghar ka khana perfectly fine hai — bas portion control karo.",
      "Har hafte ek hi din weight aur waist measure karo. 0.5–1 kg per week fat loss healthy range hai. Consistency > intensity.",
      "The Freak Gym, Sadar me hum free trial ke saath body assessment dete hain. Aao, apna roadmap banwao.",
    ],
  },
  {
    slug: "beginner-gym-workout-plan",
    title: "Beginner Gym Workout Plan (Pehle 4 Hafte)",
    excerpt:
      "Pehli baar gym aa rahe ho? Ye simple full-body split injury-free start karne me madad karega.",
    date: "2026-01-18",
    readMins: 5,
    body: [
      "Beginner ko har din alag body part train karne ki zaroorat nahi. Full-body, hafte me 3 din, best start hai.",
      "Har session me 5 minute warm-up, 4 compound movements (squat, press, row, hinge), aur 10 minute cool-down/mobility.",
      "Weight halka rakho aur form par focus karo. 8–12 reps ke 2–3 sets enough hain. Aaram din me walking karo.",
      "Progressive overload: har hafte thoda weight ya ek rep badhao. Dard ho to ruk jao aur coach se poochho.",
      "Beginner ke liye form coaching sabse important hai. The Freak Gym ke certified trainers floor par hamesha available hote hain.",
    ],
  },
  {
    slug: "protein-sources-india",
    title: "Best Protein Sources in India (Veg + Non-Veg)",
    excerpt:
      "Supplement se pehle asli khaane se protein lo — affordable Indian options ki list.",
    date: "2026-02-02",
    readMins: 4,
    body: [
      "Daily protein target: bodyweight (kg) x 1.6–2.0 grams, depending on goal. 70 kg insaan ke liye ~110–140 g.",
      "Veg options: paneer, curd, dal, rajma, chana, soya chunks, peanuts, milk. Non-veg: egg, chicken, fish.",
      "Soya chunks sabse sasta high-protein option hai. Ek bowl me ~25 g protein. Paneer aur curd digestion ke liye bhi accha hai.",
      "Supplements optional hain — whey convenient hai par khaane se pehle nahi. Real food first.",
      "Custom diet plan chahiye? The Freak Gym ke nutrition counseling session book karo.",
    ],
  },
];

export function getPost(slug: string) {
  return posts.find((p) => p.slug === slug);
}
