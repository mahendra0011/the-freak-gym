import type { Metadata } from "next";
import { requirePermission } from "@/lib/auth/session";
import { isDbConfigured } from "@/lib/db/client";
import {
  getWallet,
  gymNameFor,
  listMessageLogs,
  listTemplates,
  type LogRow,
  type TemplateRow,
  type WalletRow,
} from "@/lib/os/messages";
import MessagesHub from "@/components/os/messages/MessagesHub";
import { listThreadsForOwner } from "@/lib/os/ops";

export const metadata: Metadata = { title: "Messages" };

const DEMO_TEMPLATES: TemplateRow[] = [
  {
    id: "demo-tpl-1",
    channel: "whatsapp",
    name: "Expiry reminder",
    body: "Hi {name}, your {plan} plan expires on {expiry_date}. Visit the gym or reply to renew. — {gym_name}",
    approvalStatus: "approved",
  },
  {
    id: "demo-tpl-2",
    channel: "whatsapp",
    name: "Dues reminder",
    body: "Hi {name}, ₹{due_amount} in dues is pending. Payment link: {link} — {gym_name}",
    approvalStatus: "draft",
  },
  {
    id: "demo-tpl-3",
    channel: "sms",
    name: "Welcome",
    body: "Welcome to THE FREAK GYM, {name}! Your training starts today. App link: {link}",
    approvalStatus: "approved",
  },
];

const DEMO_LOGS: LogRow[] = [
  {
    id: "demo-log-1",
    memberName: "Rahul Verma",
    leadName: null,
    channel: "whatsapp",
    status: "queued",
    sentAt: null,
    createdAt: "2026-12-13T04:00:00.000Z",
  },
];

const DEMO_WALLET: WalletRow[] = [
  { channel: "whatsapp", balance: 450 },
  { channel: "sms", balance: 1200 },
  { channel: "push", balance: 0 },
  { channel: "in_app", balance: 0 },
];

export default async function MessagesPage() {
  const user = await requirePermission("crm.manage");

  let templates = DEMO_TEMPLATES;
  let logs = DEMO_LOGS;
  let wallet = DEMO_WALLET;
  let gymName = "THE FREAK GYM";
  let threads: Awaited<ReturnType<typeof listThreadsForOwner>> = [];
  let demo = true;

  if (user.gymId && isDbConfigured()) {
    demo = false;
    templates = [];
    logs = [];
    try {
      [templates, logs, wallet, gymName, threads] = await Promise.all([
        listTemplates(user.gymId),
        listMessageLogs(user.gymId),
        getWallet(user.gymId),
        gymNameFor(user.gymId),
        listThreadsForOwner(user.gymId),
      ]);
    } catch {
      // keep the live empty state; a DB error must never show demo rows
    }
  }

  return (
    <div className="mx-auto max-w-7xl">
      <MessagesHub templates={templates} logs={logs} wallet={wallet} gymName={gymName} threads={threads} demo={demo} />
    </div>
  );
}
