"use client";

import { useState } from "react";
import { Check, Globe, Upload } from "lucide-react";
import PageHeader from "@/components/os/PageHeader";

type SectionKey = "Hero" | "About" | "Programs" | "Trainers" | "Gallery" | "Reels" | "Download App" | "Contact";

const INITIAL_SECTIONS: Record<SectionKey, { heading: string; subheading: string; cta: string; image: string }> = {
  Hero: {
    heading: "UNLEASH YOUR INNER FREAK",
    subheading: "Strength training, bodybuilding, fat loss & certified personal coaching in Sadar, Jabalpur.",
    cta: "Start Free Trial",
    image: "/images/gym-blue-led.webp",
  },
  About: {
    heading: "NOT JUST A GYM. A MOVEMENT.",
    subheading: "Built for serious lifters and beginners alike in the heart of Sadar.",
    cta: "Explore Programs",
    image: "/images/gym-wide-floor.webp",
  },
  Programs: {
    heading: "PROGRAMS BUILT FOR RESULTS",
    subheading: "Structured training splits tailored to your strength and physique goals.",
    cta: "Try This Program",
    image: "/images/gym-dumbbell-rack.webp",
  },
  Trainers: {
    heading: "MEET YOUR COACH",
    subheading: "Adv. Anshul Prajapati · Founder & Head Coach · Mr. India 2026",
    cta: "Book a Session",
    image: "/images/founder-portrait.webp",
  },
  Gallery: {
    heading: "INSIDE THE ARENA",
    subheading: "EVAST machines, free weights, stair climber, and AC training floor.",
    cta: "See Full Gallery",
    image: "/images/gym-leg-press.webp",
  },
  Reels: {
    heading: "STRAIGHT FROM THE FLOOR",
    subheading: "Daily training clips and transformations from Sadar, Jabalpur.",
    cta: "Follow @the_freak_gym",
    image: "/images/gym-stair-climber.webp",
  },
  "Download App": {
    heading: "TRAIN SMARTER WITH THE FREAK GYM MEMBER APP",
    subheading: "Indian diet plans, workout logging, QR gate check-in, and AI coach.",
    cta: "Download Android App",
    image: "/images/gym-stronger-wall.webp",
  },
  Contact: {
    heading: "BOOK YOUR VISIT",
    subheading: "3rd Floor, above Woodland Showroom, Sadar Main Road, Jabalpur.",
    cta: "Book Free Trial",
    image: "/images/gym-bigger-better-stronger.webp",
  },
};

export default function WebsiteCmsPage() {
  const [active, setActive] = useState<SectionKey>("Hero");
  const [sections, setSections] = useState(INITIAL_SECTIONS);
  const [saved, setSaved] = useState(false);

  const current = sections[active];

  const updateField = (field: "heading" | "subheading" | "cta" | "image", value: string) => {
    setSaved(false);
    setSections((prev) => ({
      ...prev,
      [active]: { ...prev[active], [field]: value },
    }));
  };

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const url = URL.createObjectURL(file);
    updateField("image", url);
  };

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <PageHeader
        eyebrow="THE FREAK GYM · CMS"
        title="Website Section Editor"
        subtitle="Edit landing page headings, copy, CTAs, and images section by section."
      />

      {/* Section Tabs */}
      <div className="flex flex-wrap gap-2">
        {(Object.keys(sections) as SectionKey[]).map((key) => (
          <button
            key={key}
            type="button"
            onClick={() => {
              setActive(key);
              setSaved(false);
            }}
            className={`rounded-xl border px-3.5 py-2 text-xs font-semibold transition ${
              active === key
                ? "border-os-accent bg-os-accent-soft text-os-accent"
                : "border-os-line bg-os-surface text-os-muted hover:text-os-text"
            }`}
          >
            {key}
          </button>
        ))}
      </div>

      {/* Editor Card */}
      <div className="grid grid-cols-1 gap-6 rounded-2xl border border-os-line bg-os-surface p-6 lg:grid-cols-12">
        <div className="space-y-4 lg:col-span-7">
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-os-secondary">
              Section Heading
            </label>
            <input
              value={current.heading}
              onChange={(e) => updateField("heading", e.target.value)}
              className="h-10 w-full rounded-xl border border-os-line bg-os-inset px-3 text-xs text-os-text outline-none"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-os-secondary">
              Subtitle / Description
            </label>
            <textarea
              rows={3}
              value={current.subheading}
              onChange={(e) => updateField("subheading", e.target.value)}
              className="w-full rounded-xl border border-os-line bg-os-inset p-3 text-xs text-os-text outline-none"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-os-secondary">
              Primary Button (CTA)
            </label>
            <input
              value={current.cta}
              onChange={(e) => updateField("cta", e.target.value)}
              className="h-10 w-full rounded-xl border border-os-line bg-os-inset px-3 text-xs text-os-text outline-none"
            />
          </div>

          <div className="flex items-center gap-3 pt-2">
            <button
              type="button"
              onClick={() => setSaved(true)}
              className="inline-flex h-10 items-center gap-2 rounded-xl bg-os-accent px-5 text-xs font-semibold text-white transition hover:bg-os-accent-strong"
            >
              {saved ? <Check className="h-4 w-4" /> : <Globe className="h-4 w-4" />}
              {saved ? "Saved!" : `Save ${active} Section`}
            </button>
          </div>
        </div>

        {/* Image Preview & Upload */}
        <div className="space-y-3 lg:col-span-5">
          <label className="block text-xs font-semibold text-os-secondary">
            Section Image
          </label>
          <div className="relative aspect-[16/10] w-full overflow-hidden rounded-xl border border-os-line bg-os-inset">
            <img
              src={current.image}
              alt={active}
              className="h-full w-full object-cover"
            />
          </div>
          <label className="inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl border border-os-line bg-os-raised px-4 py-2.5 text-xs font-semibold text-os-text transition hover:border-os-accent/40">
            <Upload className="h-4 w-4 text-os-accent" />
            Upload New Image
            <input type="file" accept="image/*" onChange={handleImageUpload} className="hidden" />
          </label>
        </div>
      </div>
    </div>
  );
}
