"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { KeyRound } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { joinGymAction } from "@/app/actions/coaching";

export default function JoinGymCard() {
  const router = useRouter();
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const join = () => {
    setError(null);
    startTransition(async () => {
      const res = await joinGymAction(code);
      if (res.ok) router.refresh();
      else setError(res.error ?? "Could not join. Please try again");
    });
  };

  return (
    <div className="mt-6 rounded-2xl border border-[#0a8cff]/30 bg-gradient-to-br from-[#0a8cff]/12 via-[#0b0f14] to-[#0b0f14] p-6">
      <div className="flex items-center gap-2">
        <KeyRound className="h-4 w-4 text-[#0a8cff]" />
        <h2 className="font-accent text-[11px] font-bold tracking-[0.2em] text-white/70 uppercase">
          Join your gym
        </h2>
      </div>
      <p className="mt-2 max-w-lg text-[12px] leading-relaxed text-white/45">
        Enter the gym's 8-digit join code (available at reception/on the poster) — your member
        account will be created, then onboarding sets up calories + diet plan.
      </p>
      <div className="mt-4 flex max-w-md gap-2">
        <div className="flex-1">
          <Label htmlFor="join-code" className="sr-only">Gym code</Label>
          <Input
            id="join-code"
            value={code}
            onChange={(e) => setCode(e.target.value.toUpperCase())}
            placeholder="GYM CODE (8 chars)"
            className="font-mono tracking-widest uppercase"
            maxLength={8}
          />
        </div>
        <Button onClick={join} disabled={pending || code.trim().length < 6} size="lg">
          {pending ? "Joining…" : "Join gym"}
        </Button>
      </div>
      {error && <p className="mt-3 text-[11px] text-[#ff8a8a]">{error}</p>}
    </div>
  );
}
