"use client";

import { useState, useTransition } from "react";
import { Check, Globe, Loader2, Upload } from "lucide-react";
import PageHeader from "@/components/os/PageHeader";
import { saveWebsiteSectionsAction } from "@/app/actions/settings";
import type { WebsiteSectionKey, WebsiteSections } from "@/lib/os/settings";

const DEFAULT_SECTIONS: WebsiteSections = {
  Hero: {
    heading: "BIGGER BETTER STRONGER",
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
    subheading: "Machines, free weights, stair climber, and AC training floor.",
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

export default function WebsiteEditor({ initial }: { initial: Partial<WebsiteSections> }) {
  const [active, setActive] = useState<WebsiteSectionKey>("Hero");
  const [sections, setSections] = useState<WebsiteSections>(() => ({
    ...DEFAULT_SECTIONS,
    ...Object.fromEntries(
      Object.entries(initial).filter(([, v]) => v && v.heading)
    ),
  }));
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const current = sections[active];

  const updateField = (field: "heading" | "subheading" | "cta" | "image", value: string) => {
    setSaved(false);
    setError(null);
    setSections((prev) => ({
      ...prev,
      [active]: { ...prev[active], [field]: value },
    }));
  };

  // Real upload: downscale in-browser, persist as a compact data URL in the
  // CMS record (no external storage needed). Saved images survive reloads
  // and render on the public site immediately.
  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    try {
      const bitmap = await createImageBitmap(file);
      const maxDim = 1200;
      const scale = Math.min(1, maxDim / Math.max(bitmap.width, bitmap.height));
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(bitmap.width * scale));
      canvas.height = Math.max(1, Math.round(bitmap.height * scale));
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("Could not process image");
      ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      const dataUrl = canvas.toDataURL("image/jpeg", 0.82);
      updateField("image", dataUrl);
    } catch {
      setError("Could not read that image. Try a JPG/PNG file.");
    } finally {
      e.target.value = "";
    }
  };

  const save = () => {
    setError(null);
    startTransition(async () => {
      const res = await saveWebsiteSectionsAction({ sections });
      if (res.ok) setSaved(true);
      else setError(res.error ?? "Save failed. Please try again.");
    });
  };

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <PageHeader
        eyebrow="THE FREAK GYM · CMS"
        title="Website Section Editor"
        subtitle="Edit landing page headings, copy, CTAs and images section by section. Changes save to the database and appear on the public site."
      />

      <div className="flex flex-wrap gap-2">
        {(Object.keys(sections) as WebsiteSectionKey[]).map((key) => (
          <button
            key={key}
            type="button"
            onClick={() => {
              setActive(key);
              setSaved(false);
              setError(null);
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

      <div className="grid grid-cols-1 gap-6 rounded-2xl border border-os-line bg-os-surface p-6 lg:grid-cols-12">
        <div className="space-y-4 lg:col-span-7">
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-os-secondary" htmlFor="ws-heading">
              Section Heading
            </label>
            <input
              id="ws-heading"
              value={current.heading}
              onChange={(e) => updateField("heading", e.target.value)}
              className="h-10 w-full rounded-xl border border-os-line bg-os-inset px-3 text-xs text-os-text outline-none"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-os-secondary" htmlFor="ws-sub">
              Subtitle / Description
            </label>
            <textarea
              id="ws-sub"
              rows={3}
              value={current.subheading}
              onChange={(e) => updateField("subheading", e.target.value)}
              className="w-full rounded-xl border border-os-line bg-os-inset p-3 text-xs text-os-text outline-none"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-os-secondary" htmlFor="ws-cta">
              Primary Button (CTA)
            </label>
            <input
              id="ws-cta"
              value={current.cta}
              onChange={(e) => updateField("cta", e.target.value)}
              className="h-10 w-full rounded-xl border border-os-line bg-os-inset px-3 text-xs text-os-text outline-none"
            />
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-2">
            <button
              type="button"
              onClick={save}
              disabled={pending}
              className="inline-flex h-10 items-center gap-2 rounded-xl bg-os-accent px-5 text-xs font-semibold text-white transition hover:bg-os-accent-strong disabled:opacity-50"
            >
              {pending ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : saved ? (
                <Check className="h-4 w-4" />
              ) : (
                <Globe className="h-4 w-4" />
              )}
              {pending ? "Saving…" : saved ? "Saved!" : `Save ${active} Section`}
            </button>
            {saved && <span className="text-[11px] text-os-success">Saved to database ✓ Live on the public site ({active} section)</span>}
            {error && <span className="text-[11px] text-os-danger">{error}</span>}
          </div>
        </div>

        <div className="space-y-3 lg:col-span-5">
          <label className="block text-xs font-semibold text-os-secondary" htmlFor="ws-image-url">
            Section Image
          </label>
          <div className="relative aspect-[16/10] w-full overflow-hidden rounded-xl border border-os-line bg-os-inset">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={current.image} alt={active} className="h-full w-full object-cover" />
          </div>
          <input
            id="ws-image-url"
            value={current.image.startsWith("blob:") || current.image.startsWith("data:") ? "" : current.image}
            onChange={(e) => updateField("image", e.target.value)}
            placeholder="/images/...webp or paste image URL"
            className="h-9 w-full rounded-xl border border-os-line bg-os-inset px-3 text-[11px] text-os-text outline-none"
          />
          <label className="inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl border border-os-line bg-os-raised px-4 py-2.5 text-xs font-semibold text-os-text transition hover:border-os-accent/40">
            <Upload className="h-4 w-4 text-os-accent" />
            Upload New Image (resized &amp; saved with the section)
            <input type="file" accept="image/*" onChange={handleImageUpload} className="hidden" />
          </label>
        </div>
      </div>
    </div>
  );
}
