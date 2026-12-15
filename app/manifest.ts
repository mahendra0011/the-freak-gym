import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "THE FREAK GYM — Jabalpur",
    short_name: "FREAK GYM",
    description:
      "The Freak Gym, Sadar, Jabalpur. Strength, bodybuilding, fat loss & certified personal training. Track diet, workouts, progress and QR check-in.",
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    lang: "en-IN",
    background_color: "#05070a",
    theme_color: "#0a8cff",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
      { src: "/icon.ico", sizes: "any", type: "image/x-icon" },
    ],
    shortcuts: [
      { name: "Member Dashboard", url: "/member/dashboard" },
      { name: "Today's Diet", url: "/member/diet" },
      { name: "Workout", url: "/member/workout" },
      { name: "My QR", url: "/member/qr" },
    ],
  };
}
