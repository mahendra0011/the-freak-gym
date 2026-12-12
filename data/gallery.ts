import { media } from "@/data/media";

export type GalleryItem = {
  id: string;
  title: string;
  zone: string;
  image: string;
  span: string;
};

export const galleryItems: GalleryItem[] = [
  {
    id: "g1",
    title: "STRENGTH FLOOR",
    zone: "Blue-Lit Training Bay",
    image: media.gallery.g1,
    span: "md:col-span-2 md:row-span-2",
  },
  {
    id: "g2",
    title: "DUMBBELL BAY",
    zone: "Free Weights",
    image: media.gallery.g2,
    span: "md:col-span-1 md:row-span-1",
  },
  {
    id: "g3",
    title: "STAIR CLIMBER",
    zone: "Cardio Deck",
    image: media.gallery.g3,
    span: "md:col-span-1 md:row-span-1",
  },
  {
    id: "g4",
    title: "THE FLOOR",
    zone: "Air-Conditioned Training Space",
    image: media.gallery.g4,
    span: "md:col-span-2 md:row-span-1",
  },
  {
    id: "g5",
    title: "BIGGER · BETTER · STRONGER",
    zone: "Main Wall",
    image: media.gallery.g5,
    span: "md:col-span-1 md:row-span-1",
  },
  {
    id: "g6",
    title: "PERSONAL COACHING",
    zone: "1-on-1 Floor",
    image: media.gallery.g6,
    span: "md:col-span-1 md:row-span-1",
  },
];
