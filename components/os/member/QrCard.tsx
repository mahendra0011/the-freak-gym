"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Image from "next/image";
import { RefreshCw } from "lucide-react";

export default function QrCard({ qrDataUrl }: { qrDataUrl: string }) {
  const router = useRouter();
  const [seconds, setSeconds] = useState(30);

  useEffect(() => {
    const tick = setInterval(() => {
      setSeconds((s) => {
        if (s <= 1) {
          router.refresh();
          return 30;
        }
        return s - 1;
      });
    }, 1000);
    return () => clearInterval(tick);
  }, [router]);

  return (
    <div className="flex flex-col items-center">
      <div className="rounded-xl bg-white p-3">
        <Image src={qrDataUrl} alt="Entry QR code" width={168} height={168} unoptimized className="h-[168px] w-[168px]" />
      </div>
      <p className="mt-3 flex items-center gap-1.5 text-[11px] text-white/45 tabular-nums">
        <RefreshCw className="h-3 w-3 text-[#0a8cff]" />
        QR refreshes in {seconds}s — reception par scan karo
      </p>
    </div>
  );
}
