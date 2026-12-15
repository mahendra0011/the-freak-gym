"use client";

import { useState } from "react";
import ScrollProgress from "@/components/layout/ScrollProgress";
import Navbar from "@/components/layout/Navbar";
import WhatsAppButton from "@/components/layout/WhatsAppButton";
import Hero from "@/components/sections/Hero";
import MarqueeBands from "@/components/sections/MarqueeBands";
import About from "@/components/sections/About";
import Programs from "@/components/sections/Programs";
import Process from "@/components/sections/Process";
import Trainers from "@/components/sections/Trainers";
import Transformations from "@/components/sections/Transformations";
import Pricing from "@/components/sections/Pricing";
import Gallery from "@/components/sections/Gallery";
import Reels from "@/components/sections/Reels";
import Testimonials from "@/components/sections/Testimonials";
import Timings from "@/components/sections/Timings";
import DownloadApp from "@/components/sections/DownloadApp";
import Contact from "@/components/sections/Contact";
import Faq from "@/components/sections/Faq";
import Schedule from "@/components/sections/Schedule";
import Tools from "@/components/sections/Tools";
import OfferPopup from "@/components/ui/OfferPopup";
import Footer from "@/components/sections/Footer";
import TrialModal from "@/components/ui/TrialModal";
import ClickSpark from "@/components/reactbits/ClickSpark";
import { track } from "@/lib/analytics";
import type { PublicPlan } from "@/lib/os/public-plans";

export default function HomeClient({
  plans,
  plansLive,
}: {
  plans: PublicPlan[];
  plansLive: boolean;
}) {
  const [trialOpen, setTrialOpen] = useState(false);
  const [trialLabel, setTrialLabel] = useState<string | undefined>(undefined);

  const openTrialWithContext = (label?: string) => {
    setTrialLabel(label);
    setTrialOpen(true);
    track("open_trial_modal", { source: label ?? "generic" });
  };

  return (
    <ClickSpark sparkColor="#2563eb" sparkSize={10} sparkRadius={18} sparkCount={8} duration={400}>
      <ScrollProgress />
      <Navbar onOpenTrial={() => openTrialWithContext()} />

      <main>
        <Hero onOpenTrial={() => openTrialWithContext("Hero Free Trial")} />
        <MarqueeBands />
        <About />
        <Programs onSelectProgram={(p) => openTrialWithContext(`Program: ${p}`)} />
        <Process />
        <Trainers />
        <Transformations />
        <Pricing
          plans={plans}
          live={plansLive}
          onSelectPlan={(plan) => openTrialWithContext(plan)}
        />
        <Schedule onBookSlot={(label) => openTrialWithContext(`Class: ${label}`)} />
        <Tools />
        <Gallery />
        <Reels />
        <Testimonials />
        <Timings />
        <DownloadApp />
        <Contact />
        <Faq />
      </main>

      <Footer />
      <WhatsAppButton />

      <TrialModal
        open={trialOpen}
        onClose={() => setTrialOpen(false)}
        planLabel={trialLabel}
      />
      <OfferPopup onOpenTrial={() => openTrialWithContext("Monthly offer")} />
    </ClickSpark>
  );
}
