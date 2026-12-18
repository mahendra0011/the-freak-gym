"use client";

import { usePathname } from "next/navigation";

/**
 * Decorative blurred background orbs. They run three huge `blur(80px)`
 * layers with an infinite drift animation — far too expensive to keep
 * compositing behind dense OS dashboards / member app screens, where they
 * also add nothing. Only render them on the public marketing site.
 */
const HIDDEN_PREFIXES = ["/owner", "/member", "/auth", "/join", "/offline"];

export default function AmbientGlow() {
  const pathname = usePathname();
  if (HIDDEN_PREFIXES.some((p) => pathname === p || pathname.startsWith(`${p}/`))) {
    return null;
  }
  return (
    <div className="ambient-glow" aria-hidden="true">
      <div className="ambient-glow-orb ambient-glow-orb-1" />
      <div className="ambient-glow-orb ambient-glow-orb-2" />
      <div className="ambient-glow-orb ambient-glow-orb-3" />
    </div>
  );
}
