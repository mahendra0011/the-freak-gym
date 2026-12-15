"use client";

import { useEffect, useState } from "react";
import { Bell, BellOff, Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";

function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; i++) outputArray[i] = rawData.charCodeAt(i);
  return outputArray as Uint8Array<ArrayBuffer>;
}

type State = "unknown" | "unsupported" | "off" | "on" | "busy";

export default function PushToggle() {
  const [state, setState] = useState<State>("unknown");
  const [error, setError] = useState<string | null>(null);
  const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;

  useEffect(() => {
    if (!publicKey || !("serviceWorker" in navigator) || !("PushManager" in window)) {
      setState("unsupported");
      return;
    }
    navigator.serviceWorker.ready
      .then(async (reg) => {
        const sub = await reg.pushManager.getSubscription();
        setState(sub ? "on" : Notification.permission === "denied" ? "unsupported" : "off");
      })
      .catch(() => setState("unsupported"));
  }, [publicKey]);

  const subscribe = async () => {
    if (!publicKey) return;
    setError(null);
    setState("busy");
    try {
      const permission = await Notification.requestPermission();
      if (permission !== "granted") {
        setError("The browser denied notification permission. Allow it from site settings.");
        setState("off");
        return;
      }
      const reg = await navigator.serviceWorker.ready;
      const sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(publicKey),
      });
      const res = await fetch("/api/v1/push/subscribe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ subscription: sub.toJSON() }),
      });
      if (!res.ok) throw new Error("subscribe failed");
      setState("on");
    } catch {
      setError("Push subscription failed. Check browser support.");
      setState("off");
    }
  };

  const unsubscribe = async () => {
    setError(null);
    setState("busy");
    try {
      const reg = await navigator.serviceWorker.ready;
      const sub = await reg.pushManager.getSubscription();
      if (sub) {
        await fetch("/api/v1/push/subscribe", {
          method: "DELETE",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ endpoint: sub.endpoint }),
        }).catch(() => {});
        await sub.unsubscribe();
      }
      setState("off");
    } catch {
      setError("Unsubscribe failed");
      setState("on");
    }
  };

  if (state === "unknown") return null;
  if (state === "unsupported") {
    return (
      <p className="text-[11px] text-os-muted">
        Web Push is not supported on this browser/device (on iPhone, use "Add to Home Screen" first).
      </p>
    );
  }

  return (
    <div className="flex flex-wrap items-center gap-3">
      {state === "on" ? (
        <button
          type="button"
          onClick={() => void unsubscribe()}
          className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-os-line px-3 text-[11px] font-semibold text-os-secondary"
        >
          <BellOff className="h-3.5 w-3.5" /> Turn push OFF
        </button>
      ) : (
        <button
          type="button"
          onClick={() => void subscribe()}
          disabled={state === "busy"}
          className={cn(
            "inline-flex h-8 items-center gap-1.5 rounded-lg bg-os-accent px-3 text-[11px] font-semibold text-[#031018]",
            state === "busy" && "opacity-60"
          )}
        >
          {state === "busy" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Bell className="h-3.5 w-3.5" />}
          Turn push notifications ON
        </button>
      )}
      {state === "on" && <span className="text-[11px] text-os-success">Push notifications ON ✓</span>}
      {error && <span className="text-[11px] text-os-danger">{error}</span>}
    </div>
  );
}
