"use client";

import { Eye, EyeOff } from "lucide-react";
import { updateProductAction } from "@/app/actions/store";
import { useRunner } from "./kit";

/**
 * One-click toggle for a product's member-app visibility (show_in_member_app).
 * A product only appears in the member store when this is ON *and* status is Active.
 */
export default function MemberVisibilityToggle({
  id,
  name,
  showInMemberApp,
  active = true,
  withLabel = false,
  className = "",
}: {
  id: string;
  name: string;
  showInMemberApp: boolean;
  active?: boolean;
  withLabel?: boolean;
  className?: string;
}) {
  const r = useRunner();
  const next = !showInMemberApp;
  const title = r.error
    ? r.error
    : showInMemberApp
      ? active
        ? "Visible in member app - click to hide"
        : "Marked visible, but product is inactive so members cannot see it"
      : "Hidden from member app - click to show";

  async function toggle() {
    await r.run(() => updateProductAction(id, { showInMemberApp: next }), {
      success: next
        ? active
          ? `"${name}" is now visible in the member app`
          : `"${name}" visibility is on - activate the product to show it in the member app`
        : `"${name}" is now hidden from the member app`,
    });
  }

  if (withLabel) {
    const visible = showInMemberApp && active;
    return (
      <button
        type="button"
        disabled={r.busy}
        title={title}
        aria-pressed={showInMemberApp}
        onClick={() => void toggle()}
        className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-semibold transition disabled:opacity-50 ${
          visible
            ? "border-os-success/30 bg-os-success-soft text-os-success"
            : showInMemberApp
              ? "border-os-warning/30 bg-os-warning-soft text-os-warning"
              : "border-os-line bg-os-raised text-os-secondary"
        } ${className}`}
      >
        {showInMemberApp ? <Eye className="h-3 w-3" /> : <EyeOff className="h-3 w-3" />}
        {visible ? "Member app: visible" : showInMemberApp ? "Member app: inactive" : "Member app: hidden"}
      </button>
    );
  }

  return (
    <button
      type="button"
      disabled={r.busy}
      title={title}
      aria-label={showInMemberApp ? `Hide ${name} from member app` : `Show ${name} in member app`}
      aria-pressed={showInMemberApp}
      onClick={() => void toggle()}
      className={`shrink-0 rounded-lg border p-1.5 transition disabled:opacity-50 ${
        showInMemberApp
          ? "border-os-success/40 bg-os-success-soft text-os-success hover:border-os-success"
          : "border-os-line text-os-muted hover:border-os-accent/50 hover:text-os-accent"
      } ${className}`}
    >
      {showInMemberApp ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
    </button>
  );
}
