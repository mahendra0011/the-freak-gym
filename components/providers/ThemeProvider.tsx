"use client";

import { ThemeProvider as NextThemesProvider } from "next-themes";

/** Dark-first theming with class strategy + system support (file 18/19). */
export default function ThemeProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <NextThemesProvider
      attribute="class"
      defaultTheme="dark"
      enableSystem
      disableTransitionOnChange
      themes={["light", "dark"]}
    >
      {children}
    </NextThemesProvider>
  );
}
