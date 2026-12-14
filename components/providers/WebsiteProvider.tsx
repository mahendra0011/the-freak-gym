"use client";

import { createContext, useContext } from "react";

const WebsiteContext = createContext<string | null>(null);

export function useWebsiteHeroHeading(): string | null {
  return useContext(WebsiteContext);
}

export default function WebsiteProvider({
  heroHeading,
  children,
}: {
  heroHeading: string | null;
  children: React.ReactNode;
}) {
  return <WebsiteContext.Provider value={heroHeading}>{children}</WebsiteContext.Provider>;
}
