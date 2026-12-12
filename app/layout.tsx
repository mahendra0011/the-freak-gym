import type { Metadata } from "next";
import Script from "next/script";
import { Barlow_Condensed, Inter, Noto_Sans_Devanagari } from "next/font/google";
import "./globals.css";
import SmoothScroll from "@/components/layout/SmoothScroll";
import { LanguageProvider } from "@/lib/i18n";
import { faqs } from "@/data/faq";

const barlowCondensed = Barlow_Condensed({
  subsets: ["latin"],
  weight: ["600", "700", "800"],
  variable: "--font-display",
  display: "swap",
});

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-sans",
  display: "swap",
});

const notoSansDevanagari = Noto_Sans_Devanagari({
  subsets: ["devanagari"],
  variable: "--font-devanagari",
  display: "swap",
});

export const metadata: Metadata = {
  metadataBase: new URL("https://thefreakgym.in"),
  title: {
    default: "THE FREAK GYM | Best Gym in Sadar, Jabalpur",
    template: "%s | THE FREAK GYM",
  },
  description:
    "The Freak Gym, 3rd Floor above Woodland Showroom, Sadar Main Road, Cantt, Jabalpur. Strength training, bodybuilding, fat loss, HIIT & personal training. Book your free trial.",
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
      "Jabalpur ka Sabse Bada FREAK. Strength, bodybuilding, fat loss & certified personal training in Sadar, Cantt.",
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
      className={`dark ${barlowCondensed.variable} ${inter.variable} ${notoSansDevanagari.variable}`}
    >
      <body className="min-h-screen bg-background text-foreground font-sans antialiased">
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
      </body>
    </html>
  );
}
