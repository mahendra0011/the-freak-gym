"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Check, Loader2, Trash2 } from "lucide-react";
import {
  requestAccountDeletionAction,
  updatePreferencesAction,
} from "@/app/actions/preferences";
import PushToggle from "@/components/os/member/PushToggle";

export default function PreferencesPanel({
  initialWeightUnit,
  initialLanguage,
}: {
  initialWeightUnit: "kg" | "lb";
  initialLanguage: "en" | "hi" | "hinglish" | "pa" | "mr" | "gu" | "ta";
}) {
  const router = useRouter();
  const [weightUnit, setWeightUnit] = useState<"kg" | "lb">(initialWeightUnit);
  const [language, setLanguage] = useState<"en" | "hi" | "hinglish" | "pa" | "mr" | "gu" | "ta">(initialLanguage);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [pending, startTransition] = useTransition();

  const save = () => {
    setError(null);
    setSaved(false);
    startTransition(async () => {
      const res = await updatePreferencesAction({ weightUnit, language });
      if (res.ok) {
        setSaved(true);
        router.refresh();
      } else setError(res.error ?? "Save failed");
    });
  };

  const del = () => {
    setError(null);
    startTransition(async () => {
      const res = await requestAccountDeletionAction();
      if (res && !res.ok) setError(res.error ?? "Delete failed");
    });
  };

  const selectCls =
    "w-full rounded-xl border border-os-line bg-os-raised px-3 py-2 text-[13px] text-os-text outline-none focus:border-os-accent/50";

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block">
          <span className="mb-1 block text-[10px] font-bold uppercase tracking-wider text-os-muted">
            Weight unit
          </span>
          <select
            value={weightUnit}
            onChange={(e) => {
              setWeightUnit(e.target.value as "kg" | "lb");
              setSaved(false);
            }}
            className={selectCls}
          >
            <option value="kg">Kilograms (kg)</option>
            <option value="lb">Pounds (lb)</option>
          </select>
        </label>
        <label className="block">
          <span className="mb-1 block text-[10px] font-bold uppercase tracking-wider text-os-muted">
            Language
          </span>
          <select
            value={language}
            onChange={(e) => {
              setLanguage(e.target.value as "en" | "hi" | "hinglish" | "pa" | "mr" | "gu" | "ta");
              setSaved(false);
            }}
            className={selectCls}
          >
            <option value="en">English</option>
            <option value="hinglish">Hinglish</option>
            <option value="pa">ਪੰਜਾਬੀ (Punjabi)</option>
            <option value="mr">मराठी (Marathi)</option>
            <option value="gu">ગુજરાતી (Gujarati)</option>
            <option value="ta">தமிழ் (Tamil)</option>
            <option value="hi">हिन्दी (Hindi)</option>
          </select>
        </label>
      </div>

      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={save}
          disabled={pending}
          className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-os-accent px-4 text-[12px] font-semibold text-[#031018] transition hover:bg-os-accent-strong disabled:opacity-50"
        >
          {pending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />}
          Save
        </button>
        {saved && <span className="text-[11px] text-os-success">Saved ✓</span>}
        {error && <span className="text-[11px] text-os-danger">{error}</span>}
      </div>

      <div className="rounded-xl border border-os-line bg-os-inset/40 p-3">
        <p className="text-[12px] font-semibold text-os-text">Web-push notifications</p>
        <p className="mb-2 mt-0.5 text-[11px] text-os-muted">
          Get a phone alert on diet approval / trainer replies (in-app notifications keep working too).
        </p>
        <PushToggle />
      </div>

      <div className="rounded-xl border border-os-danger/20 bg-os-danger/5 p-3">
        <p className="text-[12px] font-semibold text-os-text">Delete account</p>
        <p className="mt-0.5 text-[11px] text-os-muted">
          Login will be disabled. Gym records (invoices, attendance) are retained for audit.
        </p>
        {confirmDelete ? (
          <div className="mt-2 flex items-center gap-2">
            <button
              type="button"
              onClick={del}
              disabled={pending}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-os-danger px-3 text-[11px] font-semibold text-white disabled:opacity-50"
            >
              <Trash2 className="h-3 w-3" /> Confirm delete
            </button>
            <button
              type="button"
              onClick={() => setConfirmDelete(false)}
              className="h-8 rounded-lg border border-os-line px-3 text-[11px] font-semibold text-os-secondary"
            >
              Cancel
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => setConfirmDelete(true)}
            className="mt-2 inline-flex h-8 items-center gap-1.5 rounded-lg border border-os-danger/40 px-3 text-[11px] font-semibold text-os-danger"
          >
            <Trash2 className="h-3 w-3" /> Delete my account
          </button>
        )}
      </div>
    </div>
  );
}
