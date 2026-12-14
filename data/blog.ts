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
    title: "How to Lose Weight in Jabalpur: A Practical Roadmap",
    excerpt:
      "No crash diets — a simple, sustainable fat loss plan that fits everyday life in Jabalpur.",
    date: "2026-01-10",
    readMins: 6,
    body: [
      "The core rule of fat loss is simple: a calorie deficit. The trick is making it practical around a Jabalpur routine — office hours, home food and limited time.",
      "First, raise your daily step count. Target 8,000–10,000 steps a day. Train strength 3–4 days a week at the gym, plus 2 days of light cardio.",
      "Eat more protein: dal, paneer, egg, chicken, curd. Cut refined carbs and sugary drinks. Home food is perfectly fine — just control the portions.",
      "Measure your weight and waist on the same day each week. Losing 0.5–1 kg per week is a healthy range. Consistency beats intensity.",
      "At The Freak Gym, Sadar, we offer a free trial with a body assessment. Come in and get your roadmap built.",
    ],
  },
  {
    slug: "beginner-gym-workout-plan",
    title: "Beginner Gym Workout Plan (First 4 Weeks)",
    excerpt:
      "First time at the gym? This simple full-body split will help you start injury-free.",
    date: "2026-01-18",
    readMins: 5,
    body: [
      "Beginners don't need a different body part every day. A full-body routine, 3 days a week, is the best start.",
      "Every session: 5 minutes warm-up, 4 compound movements (squat, press, row, hinge), and 10 minutes cool-down/mobility.",
      "Keep weights light and focus on form. 2–3 sets of 8–12 reps is enough. Walk on rest days.",
      "Progressive overload: add a little weight or one extra rep each week. If something hurts, stop and ask your coach.",
      "Form coaching matters most for beginners. The Freak Gym's certified trainers are always available on the floor.",
    ],
  },
  {
    slug: "protein-sources-india",
    title: "Best Protein Sources in India (Veg + Non-Veg)",
    excerpt:
      "Get protein from real food before supplements — a list of affordable Indian options.",
    date: "2026-02-02",
    readMins: 4,
    body: [
      "Daily protein target: bodyweight (kg) x 1.6–2.0 grams, depending on your goal. For a 70 kg person that's roughly 110–140 g.",
      "Veg options: paneer, curd, dal, rajma, chana, soya chunks, peanuts, milk. Non-veg: egg, chicken, fish.",
      "Soya chunks are the cheapest high-protein option — about 25 g protein in one bowl. Paneer and curd are also great for digestion.",
      "Supplements are optional — whey is convenient, but real food comes first.",
      "Want a custom diet plan? Book a nutrition counselling session at The Freak Gym.",
    ],
  },
];

export function getPost(slug: string) {
  return posts.find((p) => p.slug === slug);
}
