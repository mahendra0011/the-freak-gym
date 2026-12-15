"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, MapPinOff } from "lucide-react";

/**
 * Asks the browser for the member's location, then reloads the QR page with
 * ?lat=&lng= so the server can apply the gym geo-fence before rendering any
 * QR token. No location permission = no QR.
 */
export default function GeoLocator() {
  const router = useRouter();
  const started = useRef(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (started.current) return;
    started.current = true;

    if (!("geolocation" in navigator)) {
      setError(
        "Location is not available on this device, so the check-in QR cannot be shown. Please open this page on your phone at the gym."
      );
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const { latitude, longitude } = pos.coords;
        router.replace(
          `/member/qr?lat=${latitude.toFixed(5)}&lng=${longitude.toFixed(5)}`
        );
      },
      () => {
        setError(
          "Location permission was denied. The check-in QR is only available at the gym — allow location access for this site, then try again."
        );
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 30000 }
    );
  }, [router]);

  return (
    <div className="mx-auto flex max-w-[280px] flex-col items-center gap-3 py-6">
      {error ? (
        <>
          <MapPinOff className="h-10 w-10 text-amber-400" />
          <p className="text-[12px] leading-relaxed text-white/60">{error}</p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="inline-flex h-9 items-center rounded-lg border border-[#0a8cff]/40 bg-[#0a8cff]/10 px-4 text-[12px] font-semibold text-[#7cc4ff] transition hover:bg-[#0a8cff]/20"
          >
            Try again
          </button>
        </>
      ) : (
        <>
          <Loader2 className="h-8 w-8 animate-spin text-[#7cc4ff]" />
          <p className="text-[12px] leading-relaxed text-white/60">
            Detecting your location… the check-in QR appears only inside the gym premises.
          </p>
        </>
      )}
    </div>
  );
}
