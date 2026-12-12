"use client";

interface ShinyTextProps {
  text: string;
  disabled?: boolean;
  speed?: number;
  className?: string;
}

export default function ShinyText({
  text,
  disabled = false,
  speed = 4,
  className = "",
}: ShinyTextProps) {
  return (
    <span
      className={`inline-block bg-clip-text ${
        disabled ? "" : "animate-shiny-text"
      } ${className}`}
      style={{
        backgroundImage:
          "linear-gradient(120deg, currentColor 35%, rgba(37, 99, 235, 0.95) 50%, currentColor 65%)",
        backgroundSize: "220% 100%",
        WebkitBackgroundClip: "text",
        animationDuration: `${speed}s`,
      }}
    >
      {text}
    </span>
  );
}
