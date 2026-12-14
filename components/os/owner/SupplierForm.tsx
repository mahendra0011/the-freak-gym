"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { createSupplierAction } from "@/app/actions/ops";
import { Button } from "@/components/ui/button";

export default function SupplierForm() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const save = () => {
    if (name.trim().length < 2) {
      setError("Enter the supplier name");
      return;
    }
    setError(null);
    startTransition(async () => {
      const res = await createSupplierAction({ name: name.trim(), phone: phone.trim() || undefined });
      if (res.ok) {
        setName("");
        setPhone("");
        router.refresh();
      } else {
        setError(res.error ?? "Supplier could not be saved");
      }
    });
  };

  return (
    <div className="rounded-2xl border border-os-line bg-os-surface p-4">
      <div className="flex flex-wrap items-end gap-3">
        <label className="block">
          <span className="mb-1 block text-[11px] font-medium text-os-secondary">Name</span>
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Vendor name"
            className="h-9 w-52 rounded-xl border border-os-line bg-os-inset px-3 text-[13px] text-os-text outline-none focus:border-os-accent/50"
          />
        </label>
        <label className="block">
          <span className="mb-1 block text-[11px] font-medium text-os-secondary">Phone</span>
          <input
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="98xxxxxxxx"
            className="h-9 w-40 rounded-xl border border-os-line bg-os-inset px-3 text-[13px] text-os-text outline-none focus:border-os-accent/50"
          />
        </label>
        <Button type="button" onClick={save} disabled={pending}>
          {pending ? "Saving…" : "Add supplier"}
        </Button>
      </div>
      {error && <p className="mt-2 text-[11.5px] text-os-danger">{error}</p>}
    </div>
  );
}
