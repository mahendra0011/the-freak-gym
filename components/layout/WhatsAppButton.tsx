"use client";

import { MessageCircle } from "lucide-react";
import { getWhatsAppUrl } from "@/data/site";
import { track } from "@/lib/analytics";

export default function WhatsAppButton() {
  return (
    <a
      href={getWhatsAppUrl()}
      onClick={() => track("click_whatsapp", { source: "floating_button" })}
      target="_blank"
      rel="noopener noreferrer"
      aria-label="Chat on WhatsApp"
      className="group fixed right-4 bottom-4 z-[75] flex items-center gap-2 rounded-full bg-[#1fb95a] px-3 py-2.5 text-neutral-950 shadow-[0_6px_24px_rgba(0,0,0,0.45)] transition hover:bg-[#25d366] sm:right-5 sm:bottom-5 sm:px-3.5"
    >
      <MessageCircle className="h-[18px] w-[18px]" />
      <span className="hidden text-[11px] font-bold tracking-wide uppercase sm:inline">
        WhatsApp
      </span>
    </a>
  );
}
