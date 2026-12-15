"use client";

import { Camera, Phone, MapPin } from "lucide-react";
import Link from "next/link";
import { site } from "@/data/site";
import { useLang } from "@/lib/i18n";
import { Separator } from "@/components/ui/separator";

export default function Footer() {
  const { t } = useLang();
  return (
    <footer className="border-t border-border bg-background pt-16 pb-24">
      <div className="mx-auto max-w-7xl px-5 md:px-10">
        <div className="grid gap-10 md:grid-cols-4">
          <div>
            <div className="flex items-center gap-2.5">
              <span className="flex h-7 w-7 items-center justify-center rounded-md bg-primary font-display text-base font-bold leading-none text-primary-foreground">
                F
              </span>
              <span className="font-display text-lg tracking-wide text-foreground uppercase">
                THE FREAK GYM
              </span>
            </div>
            <p className="mt-4 text-sm leading-relaxed text-muted-foreground">
              {site.tagline}. Strength, bodybuilding, fat loss, and functional
              training in Sadar, Jabalpur.
            </p>
          </div>

          <div>
            <span className="text-xs font-semibold tracking-wider text-brand-soft uppercase">
              {t.footer.quickLinks}
            </span>
            <ul className="mt-3 space-y-2 text-sm text-muted-foreground">
              <li>
                <a href="#about" className="transition-colors hover:text-foreground">
                  About Us
                </a>
              </li>
              <li>
                <a href="#programs" className="transition-colors hover:text-foreground">
                  Programs
                </a>
              </li>
              <li>
                <a href="#trainers" className="transition-colors hover:text-foreground">
                  Trainers
                </a>
              </li>
              <li>
                <a href="#pricing" className="transition-colors hover:text-foreground">
                  Membership Plans
                </a>
              </li>
              <li>
                <a href="#contact" className="transition-colors hover:text-foreground">
                  Contact &amp; Location
                </a>
              </li>
            </ul>
          </div>

          <div>
            <span className="text-xs font-semibold tracking-wider text-brand-soft uppercase">
              {t.footer.timings}
            </span>
            <ul className="mt-3 space-y-2 text-sm text-muted-foreground">
              <li>Mon–Sat: {site.hours.monSat}</li>
              <li>Sunday: {site.hours.sun}</li>
            </ul>
          </div>

          <div>
            <span className="text-xs font-semibold tracking-wider text-brand-soft uppercase">
              {t.footer.connect}
            </span>
            <div className="mt-3 space-y-3 text-sm text-muted-foreground">
              <a
                href={site.phoneHref}
                className="flex items-center gap-2 transition-colors hover:text-foreground"
              >
                <Phone className="h-4 w-4 text-primary" />
                {site.phone}
              </a>
              <a
                href={site.instagram}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-2 transition-colors hover:text-foreground"
              >
                <Camera className="h-4 w-4 text-primary" />
                {site.instagramHandle}
              </a>
              <a
                href={site.mapsUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-start gap-2 transition-colors hover:text-foreground"
              >
                <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                <span>{site.shortAddress}</span>
              </a>
            </div>
          </div>
        </div>

        <Separator className="my-8" />

        <div className="flex flex-wrap items-center justify-between gap-4 text-xs text-muted-foreground">
          <span>
            © {new Date().getFullYear()} THE FREAK GYM. {t.footer.rights}
          </span>
          <div className="flex items-center gap-5">
            <Link href="/blog" className="transition-colors hover:text-foreground">
              Blog
            </Link>
            <Link href="/tools/calculators" className="transition-colors hover:text-foreground">
              Calculators
            </Link>
            <Link href="/terms" className="transition-colors hover:text-foreground">
              Terms
            </Link>
            <Link href="/refund" className="transition-colors hover:text-foreground">
              Refunds
            </Link>
            <Link
              href="/privacy"
              className="transition-colors hover:text-foreground"
            >
              {t.footer.privacy}
            </Link>
            <span>{t.footer.made}</span>
          </div>
        </div>
      </div>
    </footer>
  );
}
