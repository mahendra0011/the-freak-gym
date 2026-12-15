"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Megaphone, Send } from "lucide-react";
import { broadcastAction } from "@/app/actions/messages";

type TemplateOpt = { id: string; name: string; channel: string };

const SEGMENTS: { value: string; label: string; hint: string }[] = [
  { value: "all_active", label: "All active members", hint: "Everyone with an active plan" },
  { value: "expiring", label: "Expiring soon", hint: "Plans expiring in the next 7 days" },
  { value: "expired", label: "Expired members", hint: "Win-back segment" },
  { value: "due", label: "Members with dues", hint: "Pending invoices only" },
];

export default function CampaignWizard({ templates }: { templates: TemplateOpt[] }) {
  const router = useRouter();
  const [templateId, setTemplateId] = useState(templates[0]?.id ?? "");
  const [segment, setSegment] = useState("all_active");
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<number | null>(null);

  const selected = SEGMENTS.find((s) => s.value === segment);

  const send = () => {
    setError(null);
    setDone(null);
    if (!templateId) {
      setError("Select a template first — create one from the Messages page.");
      return;
    }
    startTransition(async () => {
      const res = await broadcastAction({ templateId, segment });
      if (res.ok) {
        setDone(res.queued ?? 0);
        router.refresh();
      } else setError(res.error ?? "Broadcast failed. Please try again.");
    });
  };

  const inputCls =
    "h-10 w-full rounded-xl border border-os-line bg-os-inset px-3 text-[12.5px] text-os-text outline-none focus:border-os-accent/50";

  if (templates.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-os-line p-4 text-center">
        <p className="text-[12.5px] font-medium text-os-text">No templates yet</p>
        <p className="mt-1 text-[11.5px] text-os-muted">
          Create a WhatsApp/SMS template on the Messages page first, then launch campaigns from here.
        </p>
      </div>
    );
  }

  return (
    <div className="rounded-2xl border border-os-line bg-os-surface p-4">
      <h3 className="flex items-center gap-2 text-[13px] font-semibold text-os-text">
        <Megaphone className="h-4 w-4 text-os-accent" /> New campaign broadcast
      </h3>
      <div className="mt-3 grid gap-2.5 sm:grid-cols-2">
        <label className="block">
          <span className="mb-1 block text-[10px] font-bold uppercase tracking-wider text-os-muted">Template</span>
          <select value={templateId} onChange={(e) => setTemplateId(e.target.value)} className={inputCls}>
            {templates.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name} ({t.channel})
              </option>
            ))}
          </select>
        </label>
        <label className="block">
          <span className="mb-1 block text-[10px] font-bold uppercase tracking-wider text-os-muted">Send to</span>
          <select value={segment} onChange={(e) => setSegment(e.target.value)} className={inputCls}>
            {SEGMENTS.map((s) => (
              <option key={s.value} value={s.value}>
                {s.label}
              </option>
            ))}
          </select>
        </label>
      </div>
      {selected && <p className="mt-2 text-[11px] text-os-muted">{selected.hint}</p>}
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={send}
          disabled={pending || !templateId}
          className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-os-accent px-4 text-[12px] font-semibold text-[#031018] transition hover:bg-os-accent-strong disabled:opacity-50"
        >
          {pending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
          Queue broadcast
        </button>
        {done != null && (
          <span className="text-[11.5px] text-os-success">
            Queued for {done} member{done === 1 ? "" : "s"} ✓ See Recent sends below.
          </span>
        )}
        {error && <span className="text-[11px] text-os-danger">{error}</span>}
      </div>
    </div>
  );
}
