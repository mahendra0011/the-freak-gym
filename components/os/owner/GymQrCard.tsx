"use client";

import { useEffect, useState } from "react";
import QRCode from "qrcode";
import { Download, QrCode, X } from "lucide-react";

/**
 * Gym onboarding QR: /join URL ka QR + PNG download.
 * Entrance, reception, poster, Instagram bio par lagane for.
 */
export default function GymQrCard() {
  const [url, setUrl] = useState("");
  const [qr, setQr] = useState("");
  const [zoomOpen, setZoomOpen] = useState(false);

  useEffect(() => {
    const u = `${window.location.origin}/join`;
    setUrl(u);
    QRCode.toDataURL(u, { width: 480, margin: 2 })
      .then(setQr)
      .catch(() => {});
  }, []);

  return (
    <section className="flex flex-wrap items-center gap-4 rounded-2xl border border-os-line bg-os-surface p-4">
      <button
        type="button"
        onClick={() => qr && setZoomOpen(true)}
        title="Click to enlarge QR"
        className="flex h-[120px] w-[120px] shrink-0 cursor-pointer items-center justify-center rounded-xl bg-white p-2 transition hover:ring-2 hover:ring-os-accent"
      >
        {qr ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={qr} alt="Gym join QR" className="h-full w-full object-contain" />
        ) : (
          <QrCode className="h-8 w-8 text-os-muted" />
        )}
      </button>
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
      {zoomOpen && qr && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
          onClick={() => setZoomOpen(false)}
        >
          <div
            className="relative flex w-full max-w-sm flex-col items-center gap-4 rounded-2xl border border-os-line bg-os-surface p-6 text-center shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setZoomOpen(false)}
              className="absolute right-3 top-3 rounded-lg p-1.5 text-os-muted hover:bg-os-raised hover:text-os-text"
              aria-label="Close"
            >
              <X className="h-4 w-4" />
            </button>
            <h3 className="text-sm font-bold text-os-text">Gym Onboarding QR</h3>
            <div className="rounded-2xl bg-white p-3">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={qr} alt="Gym join QR large" className="h-64 w-64 object-contain" />
            </div>
            <p className="break-all font-mono text-[11px] text-os-accent">{url}</p>
            <a href={qr} download="gym-join-qr.png" className="os-btn os-btn-primary os-btn-sm w-full justify-center">
              <Download className="h-3.5 w-3.5" /> Download PNG
            </a>
          </div>
        </div>
      )}
    </section>
  );
}
