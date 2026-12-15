"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { CreditCard, KeyRound } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { setMemberCardAction, setMemberPinAction } from "@/app/actions/memberAccess";

/**
 * Owner-side access credentials for gate check-in methods:
 * RFID card number + check-in PIN (set from the member profile).
 */
export default function MemberAccessCard({
  memberId,
  initialCard,
  hasPin,
}: {
  memberId: string;
  initialCard: string | null;
  hasPin: boolean;
}) {
  const router = useRouter();
  const [card, setCard] = useState(initialCard ?? "");
  const [pin, setPin] = useState("");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, startTransition] = useTransition();

  const run = (fn: () => Promise<{ ok: boolean; error?: string }>, okText: string) => {
    setMsg(null);
    startTransition(async () => {
      const res = await fn();
      if (res.ok) {
        setMsg({ ok: true, text: okText });
        router.refresh();
      } else {
        setMsg({ ok: false, text: res.error ?? "Something went wrong. Please try again" });
      }
    });
  };

  return (
    <div className="rounded-xl border border-os-line bg-os-surface p-4">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-[220px] flex-1">
          <p className="flex items-center gap-1.5 text-[12px] font-semibold text-os-text">
            <CreditCard className="h-3.5 w-3.5 text-os-accent" /> RFID card number
          </p>
          <p className="mt-0.5 text-[10.5px] text-os-muted">
            {initialCard ? `Assigned: ${initialCard}` : "No card assigned. Tap-to-check-in needs the Card method on in Settings."}
          </p>
          <div className="mt-2 flex gap-2">
            <Input
              value={card}
              onChange={(e) => setCard(e.target.value)}
              placeholder="Scan/tap card or type number"
              className="max-w-[240px]"
            />
            <Button
              size="sm"
              disabled={pending}
              onClick={() => run(() => setMemberCardAction(memberId, card), card.trim() ? "Card assigned ✓" : "Card removed ✓")}
            >
              Save card
            </Button>
            {initialCard && (
              <Button
                size="sm"
                variant="secondary"
                disabled={pending}
                onClick={() => {
                  setCard("");
                  run(() => setMemberCardAction(memberId, ""), "Card removed ✓");
                }}
              >
                Remove
              </Button>
            )}
          </div>
        </div>

        <div className="min-w-[220px] flex-1">
          <p className="flex items-center gap-1.5 text-[12px] font-semibold text-os-text">
            <KeyRound className="h-3.5 w-3.5 text-os-accent" /> Check-in PIN
          </p>
          <p className="mt-0.5 text-[10.5px] text-os-muted">
            {hasPin ? "PIN is set (digits only, length from Settings)." : "No PIN set. Member can check in with ID + PIN once enabled."}
          </p>
          <div className="mt-2 flex gap-2">
            <Input
              value={pin}
              onChange={(e) => setPin(e.target.value.replace(/\D/g, ""))}
              placeholder="New PIN"
              inputMode="numeric"
              type="password"
              autoComplete="new-password"
              className="max-w-[160px]"
            />
            <Button
              size="sm"
              disabled={pending || !pin}
              onClick={() =>
                run(async () => {
                  const res = await setMemberPinAction(memberId, pin);
                  if (res.ok) setPin("");
                  return res;
                }, "PIN updated ✓")
              }
            >
              Set PIN
            </Button>
            {hasPin && (
              <Button
                size="sm"
                variant="secondary"
                disabled={pending}
                onClick={() => run(() => setMemberPinAction(memberId, ""), "PIN removed ✓")}
              >
                Clear PIN
              </Button>
            )}
          </div>
        </div>
      </div>

      {msg && (
        <p
          className={
            msg.ok
              ? "mt-3 rounded-lg border border-emerald-500/25 bg-emerald-500/10 px-3 py-2 text-[11px] text-emerald-300"
              : "mt-3 rounded-lg border border-[#ff4d4d]/30 bg-[#ff4d4d]/10 px-3 py-2 text-[11px] text-[#ff8a8a]"
          }
        >
          {msg.text}
        </p>
      )}
    </div>
  );
}
