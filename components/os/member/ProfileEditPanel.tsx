"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Pencil } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { updateOwnProfileAction } from "@/app/actions/profile";

const inputCls =
  "h-10 w-full rounded-xl border border-os-line bg-os-inset px-3 text-[13px] text-os-text outline-none focus:border-os-accent/50";

export default function ProfileEditPanel({
  initialName,
  initialPhone,
  initialEmail,
}: {
  initialName: string;
  initialPhone: string;
  initialEmail: string;
}) {
  const router = useRouter();
  const [name, setName] = useState(initialName);
  const [phone, setPhone] = useState(initialPhone);
  const [email, setEmail] = useState(initialEmail);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, startTransition] = useTransition();

  const save = () => {
    setMsg(null);
    startTransition(async () => {
      const res = await updateOwnProfileAction({ name, phone, email });
      if (res.ok) {
        setMsg({ ok: true, text: "Profile updated ✓" });
        router.refresh();
      } else {
        setMsg({ ok: false, text: res.error ?? "Could not save. Please try again" });
      }
    });
  };

  return (
    <div className="rounded-xl border border-white/[0.07] bg-[#0a0e13] p-5">
      <h3 className="flex items-center gap-1.5 text-[12px] font-bold tracking-wider text-white/50 uppercase">
        <Pencil className="h-3.5 w-3.5 text-[#0a8cff]" /> Edit profile
      </h3>
      <div className="mt-4 space-y-3">
        <div>
          <Label htmlFor="pf-name">Full name</Label>
          <input id="pf-name" value={name} onChange={(e) => setName(e.target.value)} className={inputCls} />
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <Label htmlFor="pf-phone">Phone (WhatsApp)</Label>
            <input
              id="pf-phone"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="10-digit mobile"
              inputMode="tel"
              className={inputCls}
            />
          </div>
          <div>
            <Label htmlFor="pf-email">Email</Label>
            <Input id="pf-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" />
          </div>
        </div>
        <div className="flex items-center gap-3">
          <Button type="button" onClick={save} disabled={pending || !name.trim()} size="sm">
            {pending ? "Saving…" : "Save profile"}
          </Button>
          {msg && (
            <span className={msg.ok ? "text-[11px] text-os-success" : "text-[11px] text-os-danger"}>{msg.text}</span>
          )}
        </div>
        <p className="text-[10.5px] text-os-muted">
          Your phone is also your OTP login ID — changing it changes how you sign in.
        </p>
      </div>
    </div>
  );
}
