"use client";

import { useEffect, useState } from "react";

export function useIsOpen() {
  const [status, setStatus] = useState<{ open: boolean; label: string } | null>(
    null
  );

  useEffect(() => {
    const check = () => {
      const now = new Date();
      const istString = now.toLocaleString("en-US", {
        timeZone: "Asia/Kolkata",
      });
      const ist = new Date(istString);
      const day = ist.getDay(); // 0 = Sunday
      const hour = ist.getHours() + ist.getMinutes() / 60;

      const isOpen = day === 0 ? hour >= 9 && hour < 12 : hour >= 6 && hour < 22;
      setStatus({
        open: isOpen,
        label: isOpen ? "OPEN NOW" : "CLOSED",
      });
    };

    check();
    const timer = setInterval(check, 60000);
    return () => clearInterval(timer);
  }, []);

  return status;
}
