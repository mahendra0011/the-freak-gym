import { ImageResponse } from "next/og";

export const alt = "THE FREAK GYM — Best Gym in Sadar, Jabalpur";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function OpengraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          background:
            "radial-gradient(circle at 78% 20%, rgba(10,140,255,0.55), transparent 55%), #05070a",
          padding: 72,
          fontFamily: "sans-serif",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 18 }}>
          <div
            style={{
              width: 64,
              height: 64,
              borderRadius: 14,
              background: "#0a8cff",
              color: "#fff",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              fontSize: 40,
              fontWeight: 900,
            }}
          >
            F
          </div>
          <div
            style={{
              color: "#fff",
              fontSize: 26,
              letterSpacing: 6,
              textTransform: "uppercase",
            }}
          >
            Sadar · Jabalpur
          </div>
        </div>

        <div style={{ display: "flex", flexDirection: "column" }}>
          <div
            style={{
              color: "#fff",
              fontSize: 150,
              fontWeight: 900,
              lineHeight: 0.85,
              letterSpacing: -4,
              textTransform: "uppercase",
            }}
          >
            THE FREAK
          </div>
          <div
            style={{
              color: "#0a8cff",
              fontSize: 150,
              fontWeight: 900,
              lineHeight: 0.85,
              letterSpacing: -4,
              textTransform: "uppercase",
            }}
          >
            GYM
          </div>
        </div>

        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            color: "#cfcfcf",
            fontSize: 26,
          }}
        >
          <span>Strength · Bodybuilding · Fat Loss · HIIT</span>
          <span style={{ color: "#00e676", fontWeight: 700 }}>
            4.8 Google Rating · 64 Reviews
          </span>
        </div>
      </div>
    ),
    { ...size }
  );
}
