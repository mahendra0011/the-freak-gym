import { GeistSans } from "geist/font/sans";
import { GeistMono } from "geist/font/mono";
import { Space_Grotesk, Noto_Sans_Devanagari } from "next/font/google";

/**
 * FREAK OS type system:
 * - Geist Sans  → product UI (owner panel + member app)
 * - Geist Mono  → numbers, codes, prices (always tabular)
 * - Space Grotesk → modern geometric marketing display headings
 * - Noto Sans Devanagari → Hindi/Hinglish fallback
 */
export const anton = Space_Grotesk({
  subsets: ["latin"],
  weight: ["600", "700"],
  variable: "--font-anton",
  display: "swap",
});

export const notoSansDevanagari = Noto_Sans_Devanagari({
  subsets: ["devanagari"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-devanagari",
  display: "swap",
});

export const fontClassNames = [
  GeistSans.variable,
  GeistMono.variable,
  anton.variable,
  notoSansDevanagari.variable,
].join(" ");
