import type { Metadata } from "next";
import { requirePermission } from "@/lib/auth/session";
import { gymCodeOf } from "@/lib/os/settings";
import { ModuleHeader, Panel, Tag } from "@/components/os/owner/OwnerModule";

export const metadata: Metadata = { title: "Integrations" };

const ITEMS = [
  {
    name: "Google Gemini (AI Coach + Copilot)",
    vars: ["GEMINI_API_KEY"],
    hint: "The member AI coach and owner copilot run on this key. Default model: gemini-flash-latest.",
  },
  {
    name: "Razorpay (online payments)",
    vars: ["RAZORPAY_KEY_ID", "RAZORPAY_KEY_SECRET", "RAZORPAY_WEBHOOK_SECRET"],
    hint: "Member pay-now and gateway webhook. Without keys, only cash/UPI manual collection works.",
  },
  {
    name: "MSG91 SMS",
    vars: ["MSG91_AUTH_KEY", "MSG91_FLOW_ID"],
    hint: "Phone OTP (Flow API) and SMS reminders. Flow ID is required — sender ID alone is not enough.",
  },
  {
    name: "Database",
    vars: ["DATABASE_URL"],
    hint: "Postgres / Supabase connection.",
  },
  {
    name: "Attendance QR signing",
    vars: ["SESSION_SECRET"],
    hint: "Signs the dynamic member QR tokens (30-second rotation). Give this secret to your developer to set in the server environment — production requires it. Never share it with members.",
  },
  {
    name: "Biometric device sync",
    vars: ["DEVICE_SYNC_SECRET"],
    hint: "Shared secret for fingerprint machines (ZKTeco/eSSL bridge) to push attendance. Give this key to your developer to set in the server environment, then enable Biometric in Settings > Attendance methods. The device also needs your gym join code shown above.",
  },
] as const;

export default async function IntegrationsPage() {
  const user = await requirePermission("settings.manage");
  const gymCode = user.gymId ? gymCodeOf(user.gymId) : null;

  return (
    <div className="mx-auto max-w-4xl space-y-4">
      <ModuleHeader
        title="Integrations"
        desc="Which keys are configured on the server environment. Keys are never exposed to the client."
      />
      {gymCode && (
        <div className="rounded-2xl border border-os-line bg-os-surface p-4">
          <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-os-muted">Member join code</p>
          <p className="mt-1 font-mono text-[15px] font-semibold text-os-accent">{gymCode}</p>
          <p className="mt-1 text-[11.5px] text-os-muted">
            Members can use this code to join the gym in the app.
          </p>
        </div>
      )}
      <Panel title="Provider status">
        <div className="divide-y divide-os-line/70">
          {ITEMS.map((item) => {
            const missing = item.vars.filter((v) => !process.env[v]);
            const ready = missing.length === 0;
            return (
              <div key={item.name} className="flex flex-wrap items-start justify-between gap-3 px-4 py-3">
                <div>
                  <p className="text-[13px] font-semibold text-os-text">{item.name}</p>
                  <p className="mt-0.5 max-w-xl text-[11.5px] leading-relaxed text-os-muted">{item.hint}</p>
                  {!ready && (
                    <p className="mt-1 font-mono text-[10.5px] text-os-warning">missing: {missing.join(", ")}</p>
                  )}
                </div>
                <Tag tone={ready ? "ok" : "warn"}>{ready ? "connected" : "not configured"}</Tag>
              </div>
            );
          })}
        </div>
      </Panel>
      <p className="text-[11px] text-os-muted">
        WhatsApp sending is not wired in this build — broadcasts and reminders queue inside
        the CRM until your developer enables the WhatsApp connector. Owner note: the keys
        above are set by your developer in the server environment — ask your developer to
        configure any missing key and restart the server. Values are never shown here.
        Never commit real secrets to the repo.
      </p>
    </div>
  );
}
