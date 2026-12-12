import { media } from "@/data/media";

export type Program = {
  id: string;
  number: string;
  title: string;
  subtitle: string;
  description: string;
  highlights: string[];
  image: string;
  accent: string;
};

export const programs: Program[] = [
  {
    id: "strength",
    number: "01",
    title: "STRENGTH & POWER",
    subtitle: "Heavy Compound Lifting",
    description:
      "Build raw foundational strength with competition-grade squat racks, deadlift platforms, calibrated plates, and progressive overload programming.",
    highlights: ["Squat & Deadlift Platforms", "Progressive Overload", "Form Coaching"],
    image: media.programs.strength,
    accent: "#0a8cff",
  },
  {
    id: "bodybuilding",
    number: "02",
    title: "BODYBUILDING",
    subtitle: "Hypertrophy & Aesthetics",
    description:
      "Sculpt symmetry and lean muscle mass using biomechanically tuned machines, free weights, and structured split routines.",
    highlights: ["Isolation & Cable Machines", "Hypertrophy Splits", "Posing & Conditioning"],
    image: media.programs.bodybuilding,
    accent: "#0a8cff",
  },
  {
    id: "weight-loss",
    number: "03",
    title: "FAT LOSS & SHRED",
    subtitle: "Metabolic Conditioning",
    description:
      "Sustainable fat loss combining high-output resistance circuits, heart-rate conditioning, and practical Indian nutrition counseling.",
    highlights: ["Metabolic Circuits", "Indian Diet Guidance", "Weekly Check-ins"],
    image: media.programs.weightLoss,
    accent: "#00e676",
  },
  {
    id: "functional",
    number: "04",
    title: "FUNCTIONAL & HIIT",
    subtitle: "Athletic Conditioning",
    description:
      "Explosive kettlebell flows, battle ropes, sled pushes, and high-intensity intervals engineered for stamina, speed, and agility.",
    highlights: ["Battle Ropes & Kettlebells", "HIIT Intervals", "Core & Mobility"],
    image: media.programs.functional,
    accent: "#0a8cff",
  },
  {
    id: "cardio",
    number: "05",
    title: "CARDIO ZONE",
    subtitle: "Endurance & Heart Health",
    description:
      "Commercial treadmills, ellipticals, spin bikes, and air bikes in an air-conditioned floor to keep your engine running at peak capacity.",
    highlights: ["Commercial Treadmills", "Air Bikes & Spin", "AC Climate Control"],
    image: media.programs.cardio,
    accent: "#00e676",
  },
  {
    id: "personal-training",
    number: "06",
    title: "PERSONAL TRAINING",
    subtitle: "1-on-1 Dedicated Coaching",
    description:
      "Custom workout periodization, live rep-by-rep spotting, injury-safe mechanics, and accountability from certified coaches.",
    highlights: ["1-on-1 Coaching", "Custom Diet Plan", "Guaranteed Accountability"],
    image: media.programs.personalTraining,
    accent: "#0a8cff",
  },
];
