"use client";

import { useRef } from "react";
import { useGSAP } from "@gsap/react";
import { gsap, SplitText } from "@/lib/gsap";

export default function SplitHeading({
  children,
  className = "",
  as: Tag = "h2",
  uppercase = true,
}: {
  children: string;
  className?: string;
  as?: "h1" | "h2" | "h3";
  uppercase?: boolean;
}) {
  const ref = useRef<HTMLHeadingElement>(null);

  useGSAP(
    () => {
      const el = ref.current;
      if (!el) return;
      if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

      const split = SplitText.create(el, {
        type: "chars,words",
        mask: "chars",
      });

      gsap.from(split.chars, {
        yPercent: 110,
        stagger: 0.025,
        duration: 0.85,
        ease: "power4.out",
        scrollTrigger: {
          trigger: el,
          start: "top 88%",
          once: true,
        },
      });
    },
    { scope: ref }
  );

  return (
    <Tag ref={ref} className={`font-display ${uppercase ? "uppercase" : ""} ${className}`}>
      {children}
    </Tag>
  );
}
