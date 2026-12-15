"use client";

import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  MapPin,
  Phone,
  Navigation,
  MessageCircle,
  CheckCircle2,
  ArrowRight,
} from "lucide-react";
import { leadSchema, type Lead } from "@/lib/schema";
import { site, getWhatsAppUrl } from "@/data/site";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { track } from "@/lib/analytics";
import { useWebsiteSections } from "@/components/providers/WebsiteProvider";

export default function Contact() {
  const cms = useWebsiteSections();
  const contactHeading = cms.Contact?.heading?.trim() || "Start Your Training.";
  const [sent, setSent] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<Lead>({
    resolver: zodResolver(leadSchema),
    defaultValues: { goal: "Strength" },
  });

  const onSubmit = async (data: Lead) => {
    setSubmitError(null);
    try {
      const res = await fetch("/api/lead", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });
      const json = (await res.json().catch(() => null)) as { error?: string } | null;
      if (res.ok) {
        setSent(true);
        track("submit_lead", { source: "contact_form" });
        reset();
      } else {
        setSubmitError(json?.error ?? "Could not send right now. Please call or WhatsApp us.");
      }
    } catch {
      setSubmitError("Network error. Please call or WhatsApp us.");
    }
  };

  return (
    <section
      id="contact"
      className="relative border-t border-border bg-card/20 py-20 md:py-28"
    >
      <div className="mx-auto max-w-7xl px-5 md:px-10">
        <div className="mb-12">
          <p className="text-xs font-semibold tracking-wider text-brand-soft uppercase">
            Visit Or Message Us
          </p>
          <h2 className="mt-2 font-display text-[clamp(2.5rem,5vw,4.5rem)] leading-[0.98] text-foreground uppercase">
            {contactHeading}
          </h2>
        </div>

        <div className="grid gap-8 lg:grid-cols-12">
          {/* Form */}
          <Card className="border-border bg-card lg:col-span-5">
            <CardContent className="p-6 md:p-8">
              {sent ? (
                <div className="py-12 text-center">
                  <CheckCircle2 className="mx-auto h-12 w-12 text-emerald-400" />
                  <h3 className="mt-4 font-display text-3xl text-foreground uppercase">
                    Message Received
                  </h3>
                  <p className="mt-2 text-sm text-muted-foreground">
                    Our Sadar front-desk team will reach out shortly.
                  </p>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => setSent(false)}
                    className="mt-6"
                  >
                    Send Another
                  </Button>
                </div>
              ) : (
                <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
                  <h3 className="font-display text-2xl text-foreground uppercase">
                    Book Your Visit
                  </h3>
                  <input
                    type="text"
                    {...register("website")}
                    className="hidden"
                    tabIndex={-1}
                    autoComplete="off"
                  />

                  <div>
                    <Label>Name *</Label>
                    <Input {...register("name")} placeholder="Your full name" />
                    {errors.name && (
                      <p className="mt-1 text-xs text-destructive">
                        {errors.name.message}
                      </p>
                    )}
                  </div>

                  <div>
                    <Label>Phone / WhatsApp *</Label>
                    <Input
                      {...register("phone")}
                      type="tel"
                      placeholder="10-digit mobile number"
                    />
                    {errors.phone && (
                      <p className="mt-1 text-xs text-destructive">
                        {errors.phone.message}
                      </p>
                    )}
                  </div>

                  <div>
                    <Label>Fitness Goal</Label>
                    <select
                      {...register("goal")}
                      className="flex h-10 w-full rounded-lg border border-input bg-secondary/60 px-3.5 py-2 text-sm text-foreground transition-colors focus:border-primary focus:bg-secondary focus-visible:outline-none"
                    >
                      <option value="Strength">Strength &amp; Power</option>
                      <option value="Muscle Gain">Muscle Gain</option>
                      <option value="Weight Loss">Weight Loss</option>
                      <option value="Fitness">General Fitness</option>
                      <option value="Personal Training">Personal Training</option>
                      <option value="Other">Other</option>
                    </select>
                  </div>

                  <div>
                    <Label>Message</Label>
                    <Textarea
                      {...register("message")}
                      rows={3}
                      placeholder="Any questions about timings, fees, or trial..."
                    />
                  </div>

                  {submitError && (
                    <p className="rounded-lg border border-destructive/40 bg-destructive/10 px-3.5 py-2.5 text-xs text-destructive">
                      {submitError}
                    </p>
                  )}

                  <Button
                    type="submit"
                    disabled={isSubmitting}
                    size="lg"
                    className="w-full"
                  >
                    {isSubmitting ? "Sending..." : "Submit Inquiry"}
                    <ArrowRight className="h-4 w-4" />
                  </Button>
                </form>
              )}
            </CardContent>
          </Card>

          {/* Map + Info */}
          <div className="flex flex-col justify-between gap-6 lg:col-span-7">
            <Card className="overflow-hidden border-border bg-card">
              <iframe
                title="The Freak Gym Jabalpur Location"
                src={site.mapsEmbedUrl}
                width="100%"
                height="360"
                style={{ border: 0 }}
                className="dark:invert dark:hue-rotate-180"
                loading="lazy"
                referrerPolicy="no-referrer-when-downgrade"
              />
            </Card>

            <div className="grid gap-4 sm:grid-cols-2">
              <Card className="border-border bg-card">
                <CardContent className="flex items-start gap-3 p-5">
                  <MapPin className="mt-0.5 h-5 w-5 shrink-0 text-primary" />
                  <div>
                    <span className="block text-xs font-semibold text-muted-foreground uppercase">
                      Address
                    </span>
                    <p className="mt-1 text-sm text-foreground">{site.address}</p>
                  </div>
                </CardContent>
              </Card>

              <Card className="border-border bg-card">
                <CardContent className="flex flex-col justify-center gap-3 p-5">
                  <a
                    href={site.phoneHref}
                    className="inline-flex items-center gap-2.5 text-sm font-semibold text-foreground hover:text-primary"
                  >
                    <Phone className="h-4 w-4 text-primary" />
                    {site.phone}
                  </a>
                  <div className="flex flex-wrap gap-2">
                    <Button asChild variant="secondary" size="sm">
                      <a
                        href={site.directionsUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        <Navigation className="h-3.5 w-3.5 text-primary" />
                        Get Directions
                      </a>
                    </Button>
                    <Button
                      asChild
                      size="sm"
                      className="bg-emerald-500 text-zinc-950 hover:bg-emerald-400"
                    >
                      <a
                        href={getWhatsAppUrl()}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        <MessageCircle className="h-3.5 w-3.5" />
                        WhatsApp
                      </a>
                    </Button>
                  </div>
                </CardContent>
              </Card>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
