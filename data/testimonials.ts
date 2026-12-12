export type Testimonial = {
  id: string;
  name: string;
  tag: string;
  quote: string;
  rating: number;
};

/**
 * Real Google reviews for THE FREAK GYM, Sadar, Jabalpur.
 * Source: the gym's Google Business profile (4.8★ / 64 reviews).
 * Do not invent new reviews; add only verified owner-provided testimonials.
 */
export const testimonials: Testimonial[] = [
  {
    id: "r1",
    name: "Vinay Ghosi",
    tag: "Google Review · 4 months ago",
    quote:
      "I had a really good experience at the freak Gym. The environment is motivating, the equipment is well-maintained, and there's a great variety for both strength training and cardio. The gym stays clean, and the atmosphere is positive without feeling crowded.",
    rating: 5,
  },
  {
    id: "r2",
    name: "Techgirl_ Khushi",
    tag: "Google Review · 7 months ago",
    quote:
      "Thankyou The Freak Gym for my first ever gym experience. It started with 'mujse na ho payega' to doing deadlift of 25 Kg.",
    rating: 5,
  },
  {
    id: "r3",
    name: "Deepak Thakur",
    tag: "Google Review · 6 months ago",
    quote:
      "As a personal trainer, Anshul Prajapati ji is extremely disciplined and experienced. The environment of his gym is full of discipline. After joining the gym, I feel like I have come to exactly the right place.",
    rating: 5,
  },
  {
    id: "r4",
    name: "Google Review",
    tag: "Google Business profile",
    quote:
      "Very good gym, very cooperative staff, well air conditioned, perfect for beginners.",
    rating: 5,
  },
];
