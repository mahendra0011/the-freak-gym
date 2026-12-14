import type { Metadata } from "next";
import Script from "next/script";
import "./globals.css";
import SmoothScroll from "@/components/layout/SmoothScroll";
import ThemeProvider from "@/components/providers/ThemeProvider";
import { fontClassNames } from "./fonts";
import { LanguageProvider } from "@/lib/i18n";
import ServiceWorkerRegister from "@/components/os/ServiceWorkerRegister";
import { faqs } from "@/data/faq";

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL || "https://the-freak-gym.onrender.com"),
  title: {
    default: "THE FREAK GYM | Best Gym in Sadar, Jabalpur",
    template: "%s | THE FREAK GYM",
  },
  description:
    "The Freak Gym, 3rd Floor above Woodland Showroom, Sadar Main Road, Cantt, Jabalpur. Strength training, bodybuilding, fat loss, HIIT & personal training. Book your free trial.",
  icons: {
    icon: "/images/logo.jpg",
    apple: "/images/logo.jpg",
  },
  keywords: [
    "THE FREAK GYM",
    "best gym in Jabalpur",
    "gym in Sadar Jabalpur",
    "gym in Cantt Jabalpur",
    "gym above Woodland showroom Jabalpur",
    "personal trainer Jabalpur",
    "weight loss gym Jabalpur",
    "bodybuilding gym Jabalpur",
  ],
  openGraph: {
    title: "THE FREAK GYM | Best Gym in Jabalpur",
    description:
      "The Biggest Gym in Jabalpur. Strength, bodybuilding, fat loss & certified personal training in Sadar, Cantt.",
    locale: "en_IN",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "THE FREAK GYM | Best Gym in Jabalpur",
    description:
      "Strength, bodybuilding, fat loss & certified personal training in Sadar, Cantt, Jabalpur.",
  },
  alternates: { canonical: "/" },
  manifest: "/manifest.webmanifest",
  appleWebApp: {
    capable: true,
    title: "FREAK GYM",
    statusBarStyle: "black-translucent",
  },
};

const jsonLd = {
  "@context": "https://schema.org",
  "@type": "HealthClub",
  name: "THE FREAK GYM",
  telephone: "+919630947917",
  address: {
    "@type": "PostalAddress",
    streetAddress:
      "3rd Floor, above Woodland Showroom, Sadar Main Road, Malhotra Compound, Cantt",
    addressLocality: "Jabalpur",
    addressRegion: "Madhya Pradesh",
    postalCode: "482001",
    addressCountry: "IN",
  },
  geo: {
    "@type": "GeoCoordinates",
    latitude: 23.1545615,
    longitude: 79.9449334,
  },
  openingHoursSpecification: [
    {
      "@type": "OpeningHoursSpecification",
      dayOfWeek: [
        "Monday",
        "Tuesday",
        "Wednesday",
        "Thursday",
        "Friday",
        "Saturday",
      ],
      opens: "06:00",
      closes: "22:00",
    },
    {
      "@type": "OpeningHoursSpecification",
      dayOfWeek: "Sunday",
      opens: "09:00",
      closes: "12:00",
    },
  ],
  priceRange: "₹₹",
  aggregateRating: {
    "@type": "AggregateRating",
    ratingValue: "4.8",
    reviewCount: "64",
  },
  sameAs: ["https://www.instagram.com/the_freak_gym/"],
};

const faqJsonLd = {
  "@context": "https://schema.org",
  "@type": "FAQPage",
  mainEntity: faqs.map((f) => ({
    "@type": "Question",
    name: f.q,
    acceptedAnswer: { "@type": "Answer", text: f.a },
  })),
};

const gaId = process.env.NEXT_PUBLIC_GA_ID;

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={`dark ${fontClassNames}`}
    >
      <body className="min-h-screen bg-background text-foreground font-sans antialiased">
        {/*
          Theme init — runs before hydration so the saved theme class is on
          <html> at first paint (no flash, no hydration mismatch). This is a
          next/script beforeInteractive script rendered by the root layout,
          NOT a <script> inside a client component (React 19 warns about and
          skips those — the old next-themes behaviour).
          Keep the list/key in sync with components/providers/ThemeProvider.
        */}
        <Script id="theme-init" strategy="beforeInteractive">
          {`(function(){try{var t=localStorage.getItem('theme');var list=['light','dark','obsidian','midnight','emerald','crimson','sand','system'];if(!t||list.indexOf(t)<0)t='obsidian';var r=t==='system'?(window.matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light'):t;var d=document.documentElement;list.forEach(function(c){d.classList.remove(c)});d.classList.add(r);d.style.colorScheme=(r==='light'||r==='sand')?'light':'dark';}catch(e){}})()`}
        </Script>
        <ThemeProvider>
          <div className="ambient-glow">
            <div className="ambient-glow-orb ambient-glow-orb-1" />
            <div className="ambient-glow-orb ambient-glow-orb-2" />
            <div className="ambient-glow-orb ambient-glow-orb-3" />
          </div>
          <script
            type="application/ld+json"
            dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
          />
          <script
            type="application/ld+json"
            dangerouslySetInnerHTML={{ __html: JSON.stringify(faqJsonLd) }}
          />

          {gaId && (
            <>
              <Script
                src={`https://www.googletagmanager.com/gtag/js?id=${gaId}`}
                strategy="afterInteractive"
              />
              <Script id="ga-init" strategy="afterInteractive">
                {`window.dataLayer = window.dataLayer || [];
function gtag(){dataLayer.push(arguments);}
gtag('js', new Date());
gtag('config', '${gaId}');`}
              </Script>
            </>
          )}

          <LanguageProvider>
            <SmoothScroll>{children}</SmoothScroll>
          </LanguageProvider>
          <ServiceWorkerRegister />
        </ThemeProvider>
      </body>
    </html>
  );
}
