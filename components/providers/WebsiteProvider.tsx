"use client";

import { createContext, useContext } from "react";
import type { WebsiteSections } from "@/lib/os/settings";

type Sections = Partial<WebsiteSections>;

const WebsiteContext = createContext<Sections>({});

export function useWebsiteSections(): Sections {
  return useContext(WebsiteContext);
}

export function useWebsiteHeroHeading(): string | null {
  const sections = useContext(WebsiteContext);
  const heading = sections.Hero?.heading?.trim();
  return heading ? heading : null;
}

export default function WebsiteProvider({
  sections = {},
  children,
}: {
  sections?: Sections;
  children: React.ReactNode;
}) {
  return <WebsiteContext.Provider value={sections}>{children}</WebsiteContext.Provider>;
}
