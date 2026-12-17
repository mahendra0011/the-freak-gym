"use client";

import { useEffect, useState } from "react";
import QRCode from "qrcode";
import { Download, QrCode } from "lucide-react";

/**
 * Gym onboarding QR: /join URL ka QR + PNG download.
 * Entrance, reception, poster, Instagram bio par lagane for.
 */
export default function GymQrCard() {
  const [url, setUrl] = useState("");
  const [qr, setQr] = useState("");

  useEffect(() => {
    const u = `${window.location.origin}/join`;
    setUrl(u);
    QRCode.toDataURL(u, { width: 480, margin: 2 })
      .then(setQr)
      .catch(() => {});
  }, []);

  return (
    <section className="flex flex-wrap items-center gap-4 rounded-2xl border border-os-line bg-os-surface p-4">
      <div className="flex h-[120px] w-[120px] shrink-0 items-center justify-center rounded-xl bg-white p-2">
        {qr ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={qr} alt="Gym join QR" className="h-full w-full object-contain" />
        ) : (
          <QrCode className="h-8 w-8 text-os-muted" />
        )}
      </div>
      <div className="min-w-0 flex-1 space-y-1">
        <h2 className="flex items-center gap-2 text-[14px] font-semibold text-os-text">
          <QrCode className="h-4 w-4 text-os-accent" /> Gym QR (join / enquiry)
        </h2>
        <p className="text-[11.5px] text-os-muted">
          Put it at the entrance, reception, on posters or in your Instagram bio. Scanning opens the public landing page
          (Join Membership / Enquiry).
        </p>
        <p className="truncate font-mono text-[11px] text-os-accent">{url || "/join"}</p>
        <div className="flex flex-wrap gap-2 pt-1">
          <a
            href={qr || "#"}
            download="gym-join-qr.png"
            className={`os-btn os-btn-secondary os-btn-sm ${qr ? "" : "pointer-events-none opacity-50"}`}
          >
            <Download className="h-3.5 w-3.5" /> Download PNG
          </a>
          <a href="/join" target="_blank" rel="noreferrer" className="os-btn os-btn-ghost os-btn-sm">
            Preview page →
          </a>
        </div>
      </div>
    </section>
  );
}
