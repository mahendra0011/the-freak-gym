import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "THE FREAK GYM — Jabalpur",
    short_name: "FREAK GYM",
    description:
      "The Freak Gym, Sadar, Jabalpur. Strength, bodybuilding, fat loss & certified personal training. Book your free trial.",
    start_url: "/",
    display: "standalone",
    background_color: "#05070a",
    theme_color: "#0a8cff",
    icons: [
      { src: "/icon", sizes: "512x512", type: "image/png" },
      { src: "/favicon.ico", sizes: "any", type: "image/x-icon" },
    ],
  };
}
