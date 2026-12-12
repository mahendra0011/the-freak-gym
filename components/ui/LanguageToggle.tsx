"use client";

import { Languages } from "lucide-react";
import { useLang } from "@/lib/i18n";

export default function LanguageToggle({ className = "" }: { className?: string }) {
  const { toggle, t } = useLang();

  return (
    <button
      onClick={toggle}
      aria-label="Toggle language"
      className={`inline-flex cursor-pointer items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-semibold text-muted-foreground transition-colors hover:bg-accent hover:text-foreground ${className}`}
    >
      <Languages className="h-3.5 w-3.5 text-primary" />
      {t.languageLabel}
    </button>
  );
}
