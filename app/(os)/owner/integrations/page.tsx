import type { Metadata } from "next";
import { requirePermission } from "@/lib/auth/session";
import { gymCodeOf } from "@/lib/os/settings";
import { ModuleHeader, Panel, Tag } from "@/components/os/owner/OwnerModule";

export const metadata: Metadata = { title: "Integrations" };

const ITEMS = [
  {
    name: "Google Gemini (AI Coach + Copilot)",
    vars: ["GEMINI_API_KEY"],
    hint: "Member AI coach aur owner copilot isi key se chalte hain. Model default: gemini-flash-latest.",
  },
  {
    name: "Razorpay (online payments)",
    vars: ["RAZORPAY_KEY_ID", "RAZORPAY_KEY_SECRET", "RAZORPAY_WEBHOOK_SECRET"],
    hint: "Member pay-now aur gateway webhook. Keys na hone par sirf cash/UPI manual collection kaam karega.",
  },
  {
    name: "WhatsApp Business",
    vars: ["WHATSAPP_TOKEN", "WHATSAPP_PHONE_ID"],
    hint: "Broadcast aur reminders. Token na hone par messages queue me rahenge.",
  },
  {
    name: "MSG91 SMS",
    vars: ["MSG91_AUTH_KEY", "MSG91_SENDER_ID"],
    hint: "OTP aur SMS reminders.",
  },
  {
    name: "Database",
    vars: ["DATABASE_URL"],
    hint: "Postgres / Supabase connection.",
  },
] as const;

export default async function IntegrationsPage() {
  const user = await requirePermission("settings.manage");
  const gymCode = user.gymId ? gymCodeOf(user.gymId) : null;

  return (
    <div className="mx-auto max-w-4xl space-y-4">
      <ModuleHeader
        title="Integrations"
        desc="Server environment me kaunsi keys configured hain. Keys kabhi client par expose nahi hoti."
      />
      {gymCode && (
        <div className="rounded-2xl border border-os-line bg-os-surface p-4">
          <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-os-muted">Member join code</p>
          <p className="mt-1 font-mono text-[15px] font-semibold text-os-accent">{gymCode}</p>
          <p className="mt-1 text-[11.5px] text-os-muted">
            Members is code se app me gym join kar sakte hain.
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
        Keys badalne ke baad dev server restart karo. Real secrets kabhi repo me commit na karo.
      </p>
    </div>
  );
}
