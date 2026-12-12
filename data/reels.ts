import { site } from "@/data/site";
import { media } from "@/data/media";

export type Reel = {
  id: string;
  title: string;
  image: string;
  href: string;
};

/**
 * Real photos from THE FREAK GYM's Google Business listing.
 * Links open the gym's Instagram reels. Replace `image` with a real reel
 * thumbnail once the owner supplies vertical video frames.
 */
export const reels: Reel[] = [
  {
    id: "r1",
    title: "Stair Climber Finisher",
    image: media.reels.r1,
    href: site.instagram,
  },
  {
    id: "r2",
    title: "Dumbbell Loading",
    image: media.reels.r2,
    href: site.instagram,
  },
  {
    id: "r3",
    title: "Bigger · Better · Stronger",
    image: media.reels.r3,
    href: site.instagram,
  },
  {
    id: "r4",
    title: "Blue-Lit Strength Floor",
    image: media.reels.r4,
    href: site.instagram,
  },
];
