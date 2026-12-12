"use client";

import { useRef, useState } from "react";

const CHARS = "!<>-_\\/[]{}—=+*^?#";

export default function ScrambleText({
  text,
  className = "",
}: {
  text: string;
  className?: string;
}) {
  const [display, setDisplay] = useState(text);
  const frameRef = useRef<number | null>(null);

  const scramble = () => {
    let iteration = 0;
    if (frameRef.current) cancelAnimationFrame(frameRef.current);

    const step = () => {
      setDisplay(
        text
          .split("")
          .map((char, idx) => {
            if (char === " ") return " ";
            if (idx < iteration) return text[idx];
            return CHARS[Math.floor(Math.random() * CHARS.length)];
          })
          .join("")
      );
      iteration += 0.5;
      if (iteration < text.length) {
        frameRef.current = requestAnimationFrame(step);
      } else {
        setDisplay(text);
      }
    };
    frameRef.current = requestAnimationFrame(step);
  };

  return (
    <span onMouseEnter={scramble} className={className}>
      {display}
    </span>
  );
}
