"use client";

/** Last-resort error page if the root layout itself fails. Must render its own <html>/<body>. */
export default function GlobalError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <html lang="en">
      <body
        style={{
          margin: 0,
          minHeight: "100vh",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          background: "#07090d",
          color: "#fff",
          fontFamily: "system-ui, sans-serif",
          textAlign: "center",
          padding: "24px",
        }}
      >
        <h1 style={{ fontSize: "26px", margin: "0 0 10px" }}>Something went wrong</h1>
        <p style={{ color: "rgba(255,255,255,0.6)", maxWidth: "420px", lineHeight: 1.6, margin: 0 }}>
          The Freak Gym app hit an unexpected problem. Please reload the page — if it keeps
          happening, contact the gym and we will fix it right away.
        </p>
        <button
          type="button"
          onClick={reset}
          style={{
            marginTop: "22px",
            background: "#0a8cff",
            color: "#031018",
            border: "none",
            borderRadius: "12px",
            padding: "11px 22px",
            fontSize: "14px",
            fontWeight: 700,
            cursor: "pointer",
          }}
        >
          Try again
        </button>
      </body>
    </html>
  );
}
