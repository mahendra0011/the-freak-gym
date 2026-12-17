"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  Menu,
  Phone,
  Camera,
  ArrowRight,
  Download,
  User,
  MapPin,
  Clock,
  Dumbbell,
} from "lucide-react";
import { site } from "@/data/site";
import { useIsOpen } from "@/hooks/useIsOpen";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import LanguageToggle from "@/components/ui/LanguageToggle";
import ThemeToggle from "@/components/ui/ThemeToggle";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { useLang } from "@/lib/i18n";
import { track } from "@/lib/analytics";

const APK_URL = `${process.env.NEXT_PUBLIC_RELEASES_URL || "https://github.com/mahendra0011/the-freak-gym/releases/latest/download"}/app-release.apk`;

const navLinks = [
  { key: "home", href: "#hero" },
  { key: "about", href: "#about" },
  { key: "programs", href: "#programs" },
  { key: "trainers", href: "#trainers" },
  { key: "pricing", href: "#pricing" },
  { key: "gallery", href: "#gallery" },
  { key: "contact", href: "#contact" },
] as const;

export default function Navbar({ onOpenTrial }: { onOpenTrial: () => void }) {
  const { t } = useLang();
  const [scrolled, setScrolled] = useState(false);
  const [hidden, setHidden] = useState(false);
  const openStatus = useIsOpen();

  useEffect(() => {
    let lastY = window.scrollY;
    const onScroll = () => {
      const y = window.scrollY;
      setScrolled(y > 24);
      setHidden(y > 280 && y > lastY);
      lastY = y;
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  return (
    <header
      className={`fixed inset-x-0 top-0 z-[70] transition-all duration-300 ${
        hidden ? "-translate-y-full" : "translate-y-0"
      } ${
        scrolled
          ? "border-b border-border bg-background/92"
          : "border-b border-transparent bg-transparent"
      }`}
    >
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-5 md:px-10">
        {/* Brand */}
        <a href="#hero" className="flex shrink-0 items-center gap-2.5">
          <img
            src="/images/logo-thumb.webp"
            alt="The Freak Gym"
            className="h-9 w-9 shrink-0 rounded-full object-cover ring-1 ring-border"
          />
          <span className="leading-none whitespace-nowrap">
            <span className="block font-display text-lg tracking-wide text-foreground uppercase sm:text-xl">
              THE <span className="text-primary">FREAK</span> GYM
            </span>
            <span className="mt-0.5 block text-[10px] font-medium tracking-wider text-muted-foreground">
              — Sadar, Jabalpur —
            </span>
          </span>
        </a>

        {/* Desktop Nav */}
        <nav className="hidden items-center gap-7 lg:flex">
          {navLinks.map((link, idx) => (
            <a
              key={link.href}
              href={link.href}
              className={`relative py-1 text-sm font-medium transition-colors hover:text-foreground ${
                idx === 0
                  ? "text-foreground after:absolute after:inset-x-0 after:-bottom-0.5 after:h-0.5 after:rounded-full after:bg-primary"
                  : "text-muted-foreground"
              }`}
            >
              {t.nav[link.key]}
            </a>
          ))}
        </nav>

        {/* Actions */}
        <div className="flex items-center gap-2 sm:gap-3">
          {openStatus && (
            <span className="hidden items-center gap-1.5 text-xs font-medium text-muted-foreground uppercase xl:inline-flex">
              <span
                className={`h-2 w-2 rounded-full ${
                  openStatus.open ? "bg-emerald-500" : "bg-primary"
                }`}
              />
              {openStatus.label}
            </span>
          )}

          <span className="hidden xl:inline-flex">
            <LanguageToggle />
          </span>

          <span className="hidden sm:inline-flex">
            <ThemeToggle />
          </span>

          <div className="flex items-center gap-1.5 sm:hidden">
            <Button asChild variant="outline" size="sm" className="h-7 px-2.5 text-[11px]">
              <Link href="/join?mode=enquiry">Enquiry</Link>
            </Button>
            <Button asChild size="sm" className="h-7 px-2.5 text-[11px]">
              <Link href="/join?mode=join">Join</Link>
            </Button>
          </div>

          <Button asChild variant="outline" size="sm" className="hidden rounded-full sm:inline-flex">
            <a
              href={APK_URL}
              onClick={() => track("click_download_apk", { source: "navbar" })}
            >
              <Download className="h-3.5 w-3.5" />
              Download APK
            </a>
          </Button>

          <Button asChild variant="ghost" size="sm" className="hidden sm:inline-flex">
            <Link href="/join?mode=enquiry">
              Enquiry
            </Link>
          </Button>

          <Button asChild variant="ghost" size="sm" className="hidden sm:inline-flex">
            <Link href="/auth">
              <User className="h-3.5 w-3.5" />
              Login
            </Link>
          </Button>

          <Button
            size="sm"
            onClick={() => {
              track("open_trial_modal", { source: "navbar" });
              onOpenTrial();
            }}
            className="hidden rounded-full px-5 shadow-[0_0_20px_-4px_rgba(37,99,235,0.7)] sm:inline-flex"
          >
            {t.joinNow}
            <ArrowRight className="h-3.5 w-3.5" />
          </Button>

          {/* Mobile Menu Sheet */}
          <Dialog>
            <DialogTrigger asChild>
              <Button
                variant="outline"
                size="icon"
                aria-label="Open menu"
                className="lg:hidden"
              >
                <Menu className="h-4 w-4" />
              </Button>
            </DialogTrigger>
            <DialogContent>
              <DialogTitle className="sr-only">Navigation Menu</DialogTitle>

              <div className="flex items-center gap-2.5">
                <Dumbbell className="h-6 w-6 text-primary" />
                <span className="font-display text-lg tracking-wide text-foreground uppercase">
                  THE <span className="text-primary">FREAK</span> GYM
                </span>
              </div>

              <nav className="mt-8 flex flex-1 flex-col">
                {navLinks.map((link) => (
                  <DialogClose key={link.href} asChild>
                    <a
                      href={link.href}
                      className="border-b border-border py-3.5 font-display text-2xl tracking-wide text-foreground/90 transition-colors hover:text-primary"
                    >
                      {t.nav[link.key]}
                    </a>
                  </DialogClose>
                ))}
              </nav>

              <Separator className="my-5" />

              <div className="space-y-2.5 text-sm text-muted-foreground">
                <p className="flex items-start gap-2">
                  <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                  {site.shortAddress}
                </p>
                <p className="flex items-center gap-2">
                  <Clock className="h-4 w-4 shrink-0 text-primary" />
                  Mon–Sat {site.hours.monSat} · Sun {site.hours.sun}
                </p>
              </div>

              <div className="mt-6 flex flex-col gap-2.5">
                <Button asChild variant="outline" size="lg" className="rounded-full">
                  <Link href="/join?mode=enquiry">Enquiry</Link>
                </Button>
                <Button asChild variant="outline" size="lg" className="rounded-full">
                  <Link href="/auth">
                    <User className="h-4 w-4" />
                    Login
                  </Link>
                </Button>
                <Button asChild variant="secondary" size="lg" className="rounded-full">
                  <a
                    href={APK_URL}
                    onClick={() => track("click_download_apk", { source: "mobile_menu" })}
                  >
                    <Download className="h-4 w-4" />
                    Download APK
                  </a>
                </Button>
                <Button
                  size="lg"
                  className="rounded-full"
                  onClick={() => {
                    track("open_trial_modal", { source: "mobile_menu" });
                    onOpenTrial();
                  }}
                >
                  {t.joinNow}
                  <ArrowRight className="h-4 w-4" />
                </Button>
                <div className="grid grid-cols-2 gap-2.5">
                  <Button asChild variant="secondary">
                    <a href={site.phoneHref}>
                      <Phone className="h-4 w-4" />
                      Call
                    </a>
                  </Button>
                  <Button asChild variant="secondary">
                    <a
                      href={site.instagram}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      <Camera className="h-4 w-4" />
                      Instagram
                    </a>
                  </Button>
                </div>
              </div>
            </DialogContent>
          </Dialog>
        </div>
      </div>
    </header>
  );
}
