"use client";

import { useCallback, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { CreditCard, Loader2, ShieldCheck } from "lucide-react";

type RazorpayInstance = { open: () => void };

declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => RazorpayInstance;
  }
}

const CHECKOUT_SRC = "https://checkout.razorpay.com/v1/checkout.js";

function loadCheckout(): Promise<void> {
  if (typeof window === "undefined") return Promise.resolve();
  if (window.Razorpay) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>(
      `script[src="${CHECKOUT_SRC}"]`
    );
    if (existing) {
      existing.addEventListener("load", () => resolve(), { once: true });
      existing.addEventListener("error", () => reject(new Error("Checkout failed to load")), {
        once: true,
      });
      return;
    }
    const script = document.createElement("script");
    script.src = CHECKOUT_SRC;
    script.async = true;
    script.onload = () => resolve();
    script.onerror = () => reject(new Error("Checkout failed to load"));
    document.body.appendChild(script);
  });
}

export default function MemberPayButton({
  amountLabel,
  memberName,
  memberPhone,
  memberEmail,
}: {
  amountLabel: string;
  memberName?: string | null;
  memberPhone?: string | null;
  memberEmail?: string | null;
}) {
  const router = useRouter();
  const [state, setState] = useState<"idle" | "opening" | "verifying">("idle");
  const [error, setError] = useState<string | null>(null);
  const busyRef = useRef(false);

  const pay = useCallback(async () => {
    if (busyRef.current) return;
    busyRef.current = true;
    setError(null);
    setState("opening");

    try {
      const orderRes = await fetch("/api/v1/member/pay", { method: "POST" });
      const orderJson = await orderRes.json().catch(() => null);
      if (!orderRes.ok || !orderJson?.data) {
        throw new Error(orderJson?.error ?? "Could not start payment");
      }
      const order = orderJson.data as {
        orderId: string;
        amount: number;
        currency: string;
        key: string;
        invoiceId: string;
        invoiceNo: string;
      };

      await loadCheckout();
      if (!window.Razorpay) throw new Error("Payment gateway unavailable");

      const checkout = new window.Razorpay({
        key: order.key,
        order_id: order.orderId,
        amount: order.amount,
        currency: order.currency,
        name: "THE FREAK GYM",
        description: `Membership invoice ${order.invoiceNo}`,
        prefill: {
          name: memberName ?? "",
          contact: memberPhone ?? "",
          email: memberEmail ?? "",
        },
        notes: { invoiceNo: order.invoiceNo },
        theme: { color: "#0a8cff" },
        modal: {
          ondismiss: () => {
            busyRef.current = false;
            setState("idle");
          },
        },
        handler: async (response: {
          razorpay_order_id: string;
          razorpay_payment_id: string;
          razorpay_signature: string;
        }) => {
          setState("verifying");
          try {
            const verifyRes = await fetch("/api/v1/member/pay/verify", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                razorpayOrderId: response.razorpay_order_id,
                razorpayPaymentId: response.razorpay_payment_id,
                razorpaySignature: response.razorpay_signature,
                invoiceId: order.invoiceId,
              }),
            });
            const verifyJson = await verifyRes.json().catch(() => null);
            if (!verifyRes.ok) {
              throw new Error(verifyJson?.error ?? "Payment could not be confirmed");
            }
            setState("idle");
            busyRef.current = false;
            router.refresh();
          } catch (err) {
            setState("idle");
            busyRef.current = false;
            setError(
              err instanceof Error
                ? `${err.message}. If money was debited, it will reflect shortly — contact reception with your receipt.`
                : "Payment could not be confirmed"
            );
          }
        },
      });

      checkout.open();
      // Checkout is open; the modal callbacks release the lock.
    } catch (err) {
      busyRef.current = false;
      setState("idle");
      setError(err instanceof Error ? err.message : "Could not start payment");
    }
  }, [memberEmail, memberName, memberPhone, router]);

  const busy = state !== "idle";

  return (
    <div className="space-y-2">
      <button
        type="button"
        onClick={pay}
        disabled={busy}
        className="flex w-full items-center justify-center rounded-lg border border-[#00e676]/30 bg-[#00e676]/10 py-3 text-center text-sm font-semibold text-[#00e676] transition hover:bg-[#00e676]/20 disabled:cursor-not-allowed disabled:opacity-60"
      >
        {busy ? (
          <Loader2 className="mr-2 h-4 w-4 animate-spin" />
        ) : (
          <CreditCard className="mr-2 h-4 w-4" />
        )}
        {state === "verifying"
          ? "Confirming payment…"
          : state === "opening"
            ? "Opening secure checkout…"
            : `Pay ${amountLabel} online`}
      </button>
      <p className="flex items-center justify-center gap-1.5 text-[10.5px] text-white/35">
        <ShieldCheck className="h-3 w-3" /> Secured by Razorpay · UPI, cards, netbanking
      </p>
      {error && (
        <p className="rounded-lg border border-[#ff4d4d]/25 bg-[#ff4d4d]/10 px-3 py-2 text-[11px] text-[#ff8a8a]">
          {error}
        </p>
      )}
    </div>
  );
}
