import type { Metadata } from "next";
import { cookies } from "next/headers";
import "./globals.css";
import SmoothScroll from "@/components/layout/SmoothScroll";
import ThemeProvider from "@/components/providers/ThemeProvider";
import AnimatedToast from "@/components/os/AnimatedToast";
import { fontClassNames } from "./fonts";
import { LanguageProvider } from "@/lib/i18n";
import WebsiteProvider from "@/components/providers/WebsiteProvider";
import { getPublicWebsiteSections } from "@/lib/os/settings";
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
    "personal training Jabalpur",
    "weight loss gym Jabalpur",
    "fat loss program Jabalpur",
    "bodybuilding gym Jabalpur",
    "strength training Jabalpur",
    "HIIT workout Jabalpur",
    "gym membership Jabalpur",
    "gym membership fees Jabalpur",
    "ladies gym Jabalpur",
    "women gym Jabalpur",
    "beginner gym Jabalpur",
    "fitness coach Jabalpur",
    "diet plan Jabalpur",
    "free gym trial Jabalpur",
    "Mr India gym Jabalpur",
    "Anshul Prajapati gym",
    "best fitness centre Jabalpur",
    "gym near me Jabalpur",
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

const THEME_CLASSES = ["light", "dark", "obsidian", "midnight", "emerald", "crimson", "sand"] as const;

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  // Theme comes from a cookie (set by ThemeProvider) so the correct class is
  // server-rendered on <html> at first paint — no inline <script> needed,
  // which React 19 warns about ("Encountered a script tag...").
  const cookieTheme = (await cookies()).get("theme")?.value ?? "";
  // CMS sections override (Website page) — empty object falls back to defaults.
  const websiteSections = await getPublicWebsiteSections().catch(() => ({}));
  const serverTheme: string =
    cookieTheme === "system"
      ? "dark" // refined client-side by ThemeProvider after mount
      : (THEME_CLASSES as readonly string[]).includes(cookieTheme)
        ? cookieTheme
        : "obsidian";

  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={`${serverTheme} ${fontClassNames}`}
      style={{ colorScheme: serverTheme === "light" || serverTheme === "sand" ? "light" : "dark" }}
    >
      <body className="min-h-screen bg-background text-foreground font-sans antialiased">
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

          <LanguageProvider>
            <WebsiteProvider sections={websiteSections}>
              <SmoothScroll>{children}</SmoothScroll>
            </WebsiteProvider>
          </LanguageProvider>
          <ServiceWorkerRegister />
        </ThemeProvider>
      </body>
    </html>
  );
}
