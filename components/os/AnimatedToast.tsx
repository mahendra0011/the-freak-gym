"use client";

import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { CheckCircle2, Info, AlertTriangle, X } from "lucide-react";

type ToastItem = {
  id: number;
  title: string;
  tone?: "ok" | "warn" | "info";
};

export default function AnimatedToast() {
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  useEffect(() => {
    const onToast = (e: Event) => {
      const detail = (e as CustomEvent<{ title: string; tone?: "ok" | "warn" | "info" }>).detail;
      if (!detail?.title) return;
      const id = Date.now();
      setToasts((prev) => [...prev.slice(-2), { id, title: detail.title, tone: detail.tone ?? "ok" }]);
      setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 3500);
    };
    window.addEventListener("freak-toast", onToast);
    return () => window.removeEventListener("freak-toast", onToast);
  }, []);

  return (
    <div className="pointer-events-none fixed right-4 bottom-4 z-[150] flex w-full max-w-sm flex-col gap-2">
      <AnimatePresence>
        {toasts.map((t) => (
          <motion.div
            key={t.id}
            initial={{ opacity: 0, y: 18, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 10, scale: 0.96 }}
            transition={{ type: "spring", stiffness: 380, damping: 28 }}
            className="pointer-events-auto flex items-center justify-between gap-3 rounded-2xl border border-os-line bg-os-surface px-4 py-3 text-xs font-medium text-os-text shadow-2xl backdrop-blur-md"
          >
            <div className="flex items-center gap-2.5">
              {t.tone === "warn" ? (
                <AlertTriangle className="h-4 w-4 shrink-0 text-amber-400" />
              ) : t.tone === "info" ? (
                <Info className="h-4 w-4 shrink-0 text-[#0a8cff]" />
              ) : (
                <CheckCircle2 className="h-4 w-4 shrink-0 text-[#00e676]" />
              )}
              <span>{t.title}</span>
            </div>
            <button
              type="button"
              onClick={() => setToasts((prev) => prev.filter((x) => x.id !== t.id))}
              className="rounded-lg p-1 text-os-muted hover:text-os-text"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
}
