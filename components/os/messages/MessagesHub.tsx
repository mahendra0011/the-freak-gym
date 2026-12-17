"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useForm, type Resolver } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { BellRing, MessageSquare, Pencil, Plus, Send, Trash2 } from "lucide-react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Dialog, DialogModalContent, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import PageHeader from "@/components/os/PageHeader";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { formatDateTimeIST } from "@/lib/os/format";
import { renderTemplate, TRIGGERS, type LogRow, type TemplateRow, type WalletRow } from "@/lib/os/message-types";
import { broadcastAction, createTemplateAction, deleteTemplateAction, runRemindersAction, updateTemplateAction } from "@/app/actions/messages";
import { ownerReplyChatAction, ownerThreadMessagesAction } from "@/app/actions/ops";
import { cn } from "@/lib/utils";

const CHANNELS = ["whatsapp", "sms", "push", "in_app", "email"] as const;
const SEGMENTS = [
  { value: "all_active", label: "All active members" },
  { value: "expiring", label: "Expiring in 7 days" },
  { value: "expired", label: "Expired" },
  { value: "due", label: "Dues pending" },
] as const;

const SELECT_CLASS =
  "flex h-10 w-full rounded-lg border border-input bg-secondary/60 px-3.5 py-2 text-sm text-foreground transition-colors focus:border-primary focus:bg-secondary focus-visible:outline-none";

const templateSchema = z.object({
  channel: z.enum(CHANNELS),
  name: z.string().min(2, "Enter a template name"),
  body: z.string().min(5, "Enter the message body"),
  approvalStatus: z.enum(["draft", "approved"]).default("draft"),
});

export type ThreadSummaryView = {
  threadId: string;
  memberId: string;
  memberName: string;
  lastBody: string | null;
  lastAt: string | null;
};

export default function MessagesHub({
  templates,
  logs,
  wallet,
  gymName,
  threads = [],
  demo = false,
}: {
  templates: TemplateRow[];
  logs: LogRow[];
  wallet: WalletRow[];
  gymName: string;
  threads?: ThreadSummaryView[];
  demo?: boolean;
}) {
  const router = useRouter();
  const [addOpen, setAddOpen] = useState(false);
  const [editingTemplateId, setEditingTemplateId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const [segmentTemplate, setSegmentTemplate] = useState("");
  const [segment, setSegment] = useState<string>("all_active");
  const [selectedThread, setSelectedThread] = useState<string | null>(null);
  const [threadMessages, setThreadMessages] = useState<
    { id: string; senderRole: string; body: string; createdAt: string; mine: boolean }[]
  >([]);
  const [chatReply, setChatReply] = useState("");

  const {
    register,
    handleSubmit,
    reset,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<z.infer<typeof templateSchema>>({
    resolver: zodResolver(templateSchema) as unknown as Resolver<z.infer<typeof templateSchema>>,
    defaultValues: { channel: "whatsapp", name: "", body: "", approvalStatus: "draft" },
  });
  const bodyValue = watch("body") ?? "";

  const submitTemplate = async (data: z.infer<typeof templateSchema>) => {
    setError(null);
    const res = editingTemplateId
      ? await updateTemplateAction(editingTemplateId, data)
      : await createTemplateAction(data);
    if (res.ok) {
      setAddOpen(false);
      setEditingTemplateId(null);
      reset({ channel: "whatsapp", name: "", body: "", approvalStatus: "draft" });
      router.refresh();
    } else setError(res.error ?? "Template could not be saved. Please try again");
  };

  const openEditTemplate = (t: TemplateRow) => {
    setEditingTemplateId(t.id);
    setError(null);
    reset({
      channel: (CHANNELS as readonly string[]).includes(t.channel) ? (t.channel as (typeof CHANNELS)[number]) : "whatsapp",
      name: t.name,
      body: t.body,
      approvalStatus: t.approvalStatus === "approved" ? "approved" : "draft",
    });
    setAddOpen(true);
  };

  const removeTemplate = (id: string) => {
    setError(null);
    startTransition(async () => {
      const res = await deleteTemplateAction(id);
      if (res.ok) router.refresh();
      else setError(res.error ?? "Template could not be deleted");
    });
  };

  const sendBroadcast = () => {
    setError(null);
    setNotice(null);
    if (!segmentTemplate) {
      setError("Please select a template first");
      return;
    }
    startTransition(async () => {
      const res = await broadcastAction({ templateId: segmentTemplate, segment });
      if (res.ok) {
        setNotice(`${res.queued ?? 0} messages queued (provider pending — status: queued)`);
        router.refresh();
      } else setError(res.error ?? "Broadcast failed");
    });
  };

  const runRemindersNow = () => {
    setError(null);
    setNotice(null);
    startTransition(async () => {
      const res = await runRemindersAction();
      if (res.ok && res.counts) {
        setNotice(
          `Reminders queued: expiring ${res.counts.expiring} · expired ${res.counts.expired} · dues ${res.counts.dues} · absent ${res.counts.absent} · birthdays ${res.counts.birthdays} (total ${res.counts.total})`
        );
        router.refresh();
      } else setError(res.error ?? "Reminders could not be run");
    });
  };

  const preview = renderTemplate(bodyValue || "Hi {name}, your plan {plan} is valid until {expiry_date}. Dues: {due_amount}. — {gym_name}", {
    name: "Rahul",
    plan: "3 Months",
    expiry_date: "20 Dec 2026",
    due_amount: "₹1,200",
    gym_name: gymName,
  });

  return (
    <>
      <PageHeader
        eyebrow="Communication Hub"
        title="Messages"
        subtitle="Templates, broadcasts and credits. The delivery provider (SMS/WhatsApp) is pending — messages go to the queue."
        actions={
          <div className="flex gap-2">
            <Button onClick={() => setAddOpen(true)}>
              <Plus className="h-4 w-4" /> New template
            </Button>
          </div>
        }
      />

      {error && (
        <p className="mt-4 rounded-lg border border-[#ff4d4d]/30 bg-[#ff4d4d]/10 px-3.5 py-2.5 text-xs text-[#ff8a8a]">{error}</p>
      )}
      {notice && (
        <p className="mt-4 rounded-lg border border-[#00e676]/25 bg-[#00e676]/10 px-3.5 py-2.5 text-xs text-[#7dffb8]">{notice}</p>
      )}

      {/* Wallet */}
      <div className="mt-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {CHANNELS.slice(0, 4).map((ch) => {
          const w = wallet.find((x) => x.channel === ch);
          return (
            <div key={ch} className="rounded-xl border border-white/[0.07] bg-[#0a0e13] p-4">
              <p className="text-[10px] font-semibold tracking-wide text-white/40 uppercase">{ch} credits</p>
              <p className="mt-2 text-[19px] font-semibold tracking-[-0.02em] tabular-nums">{w ? w.balance.toLocaleString("en-IN") : 0}</p>
            </div>
          );
        })}
      </div>

      <Tabs defaultValue="templates" className="mt-5">
        <TabsList>
          <TabsTrigger value="templates">Templates ({templates.length})</TabsTrigger>
          <TabsTrigger value="broadcast">Broadcast</TabsTrigger>
          <TabsTrigger value="logs">Log</TabsTrigger>
          <TabsTrigger value="chat">Chat ({threads.length})</TabsTrigger>
          <TabsTrigger value="automation">Automation</TabsTrigger>
        </TabsList>

        <TabsContent value="templates" className="mt-4">
          {templates.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-white/[0.12] bg-white/[0.015] px-6 py-14 text-center">
              <MessageSquare className="h-6 w-6 text-white/20" />
              <p className="mt-3 text-sm font-semibold text-white/55">No templates yet</p>
              <p className="mt-1 text-[11px] text-white/30">Create welcome, expiry and dues templates.</p>
            </div>
          ) : (
            <div className="grid gap-3 md:grid-cols-2">
              {templates.map((t) => (
                <div key={t.id} className="rounded-xl border border-white/[0.07] bg-[#0a0e13] p-4">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-[15px] font-semibold tracking-[-0.01em]">{t.name}</p>
                    <span
                      className={cn(
                        "rounded-md border px-2 py-0.5 text-[10px] font-semibold uppercase",
                        t.approvalStatus === "approved"
                          ? "border-[#00e676]/25 bg-[#00e676]/10 text-[#7dffb8]"
                          : "border-white/10 bg-white/[0.03] text-white/40"
                      )}
                    >
                      {t.channel} · {t.approvalStatus}
                    </span>
                  </div>
                  <p className="mt-2 line-clamp-3 text-[12px] leading-relaxed text-white/55">{t.body}</p>
                  {!demo && (
                    <div className="mt-3 flex items-center gap-2 border-t border-white/[0.06] pt-2.5">
                      <button
                        type="button"
                        onClick={() => openEditTemplate(t)}
                        className="inline-flex items-center gap-1 rounded-md border border-white/10 px-2.5 py-1 text-[11px] font-medium text-white/70 transition hover:bg-white/[0.06] hover:text-white"
                      >
                        <Pencil className="h-3 w-3" /> Edit
                      </button>
                      <button
                        type="button"
                        disabled={pending}
                        onClick={() => removeTemplate(t.id)}
                        className="inline-flex items-center gap-1 rounded-md border border-rose-500/25 bg-rose-500/10 px-2.5 py-1 text-[11px] font-medium text-rose-300 transition hover:bg-rose-500/20"
                      >
                        <Trash2 className="h-3 w-3" /> Delete
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </TabsContent>

        <TabsContent value="broadcast" className="mt-4">
          <div className="space-y-4 rounded-xl border border-white/[0.07] bg-[#0a0e13] p-5">
            <div className="grid gap-5 lg:grid-cols-12">
              <div className="lg:col-span-5">
                <p className="mb-2 text-[10px] font-bold tracking-[0.18em] text-[#7dffb8] uppercase">
                  WhatsApp Bubble Preview
                </p>
                <div className="rounded-2xl border border-[#25d366]/25 bg-[#0b141a] p-3 shadow-lg">
                  <div className="max-w-sm rounded-xl rounded-tl-sm border border-[#25d366]/20 bg-[#005c4b]/40 p-2.5 text-white">
                    <div className="overflow-hidden rounded-lg border border-white/10">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src="/images/generated/whatsapp-offer-banner.jpg"
                        alt="WhatsApp campaign poster preview"
                        className="h-32 w-full object-cover"
                      />
                    </div>
                    <p className="mt-2.5 text-[12px] leading-relaxed text-white/90">
                      {renderTemplate(
                        templates.find((t) => t.id === segmentTemplate)?.body ||
                          "Hi {name}, your {plan} plan expires on {expiry_date}. Renew today & get a bonus session! — {gym_name}",
                        {
                          name: "Rahul",
                          plan: "Quarterly Strength",
                          expiry_date: "20 Dec 2026",
                          due_amount: "₹1,200",
                          gym_name: gymName,
                        }
                      )}
                    </p>
                    <p className="mt-1.5 text-right text-[9px] text-white/50">
                      {gymName} · 10:30 AM ✓✓
                    </p>
                  </div>
                </div>
              </div>

              <div className="flex flex-col justify-between gap-4 lg:col-span-7">
                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <Label htmlFor="bc-template">Template</Label>
                    <select
                      id="bc-template"
                      value={segmentTemplate}
                      onChange={(e) => setSegmentTemplate(e.target.value)}
                      className={SELECT_CLASS}
                    >
                      <option value="">Select template</option>
                      {templates.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.name} ({t.channel})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <Label htmlFor="bc-segment">Audience</Label>
                    <select
                      id="bc-segment"
                      value={segment}
                      onChange={(e) => setSegment(e.target.value)}
                      className={SELECT_CLASS}
                    >
                      {SEGMENTS.map((s) => (
                        <option key={s.value} value={s.value}>
                          {s.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/[0.06] bg-white/[0.02] p-3.5">
                  <p className="max-w-md text-[11px] leading-relaxed text-white/45">
                    Once the provider is configured, these rows go to real delivery. Quiet hours (9 PM–8 AM) are respected for marketing sends.
                  </p>
                  <Button onClick={sendBroadcast} disabled={pending} className="shrink-0">
                    <Send className="h-4 w-4" /> Queue broadcast
                  </Button>
                </div>
              </div>
            </div>
          </div>
        </TabsContent>

        <TabsContent value="logs" className="mt-4">
          <div className="overflow-hidden rounded-xl border border-white/[0.07] bg-[#0a0e13]">
            {logs.length === 0 ? (
              <p className="px-4 py-10 text-center text-[12px] text-white/30">No message log yet.</p>
            ) : (
              <ul className="divide-y divide-white/[0.05]">
                {logs.map((l) => (
                  <li key={l.id} className="flex flex-wrap items-center gap-2 px-4 py-3 text-[12px]">
                    <span className="font-medium text-white">{l.memberName ?? l.leadName ?? "—"}</span>
                    <span className="rounded border border-white/10 px-1.5 py-0.5 text-[10px] uppercase text-white/45">{l.channel}</span>
                    <span className="rounded border border-amber-400/25 bg-amber-400/10 px-1.5 py-0.5 text-[10px] text-amber-300 uppercase">{l.status}</span>
                    <span className="ml-auto text-white/35">{l.sentAt ? formatDateTimeIST(l.sentAt) : formatDateTimeIST(l.createdAt)}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </TabsContent>

        <TabsContent value="chat" className="mt-4">
          <div className="grid gap-4 lg:grid-cols-3">
            <div className="overflow-hidden rounded-xl border border-white/[0.07] bg-[#0a0e13]">
              <div className="border-b border-white/[0.07] px-4 py-3 text-[11px] font-bold tracking-[0.18em] text-white/60 uppercase">
                Member chats ({threads.length})
              </div>
              {threads.length === 0 ? (
                <p className="px-4 py-8 text-center text-[12px] text-white/30">
                  No chats yet. The first message will come from the member app.
                </p>
              ) : (
                <ul className="divide-y divide-white/[0.05]">
                  {threads.map((t) => (
                    <li key={t.threadId}>
                      <button
                        type="button"
                        onClick={async () => {
                          setSelectedThread(t.threadId);
                          const msgs = await ownerThreadMessagesAction(t.threadId);
                          setThreadMessages(msgs);
                        }}
                        className={cn(
                          "w-full px-4 py-3 text-left transition hover:bg-white/[0.03]",
                          selectedThread === t.threadId && "bg-[#0a8cff]/[0.07]"
                        )}
                      >
                        <span className="block truncate text-[13px] font-semibold text-white">{t.memberName}</span>
                        <span className="mt-0.5 block truncate text-[11px] text-white/40">
                          {t.lastBody ?? "No messages yet"}
                        </span>
                        {t.lastAt && (
                          <span className="text-[9px] text-white/25">{formatDateTimeIST(t.lastAt)}</span>
                        )}
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="flex flex-col rounded-xl border border-white/[0.07] bg-[#0a0e13] lg:col-span-2">
              <div className="border-b border-white/[0.07] px-4 py-3 text-[11px] font-bold tracking-[0.18em] text-white/60 uppercase">
                {selectedThread ? "Conversation" : "Select a thread"}
              </div>
              <div className="max-h-80 flex-1 space-y-2 overflow-y-auto p-4">
                {!selectedThread ? (
                  <p className="py-8 text-center text-[12px] text-white/30">Select a member on the left.</p>
                ) : threadMessages.length === 0 ? (
                  <p className="py-8 text-center text-[12px] text-white/30">No messages in this thread.</p>
                ) : (
                  threadMessages.map((msg) => (
                    <div key={msg.id} className={cn("flex", msg.mine ? "justify-end" : "justify-start")}>
                      <div
                        className={cn(
                          "max-w-[80%] rounded-2xl px-3.5 py-2 text-[12px] leading-relaxed",
                          msg.mine ? "bg-[#0a8cff] text-white" : "bg-white/[0.06] text-white/75"
                        )}
                      >
                        <p>{msg.body}</p>
                        <p className={cn("mt-1 text-[9px]", msg.mine ? "text-white/60" : "text-white/30")}>
                          {msg.senderRole} · {formatDateTimeIST(msg.createdAt)}
                        </p>
                      </div>
                    </div>
                  ))
                )}
              </div>
              {selectedThread && (
                <form
                  className="flex gap-2 border-t border-white/[0.07] p-3"
                  onSubmit={async (e) => {
                    e.preventDefault();
                    if (!chatReply.trim()) return;
                    const res = await ownerReplyChatAction({ threadId: selectedThread, body: chatReply });
                    if (res.ok) {
                      setChatReply("");
                      const msgs = await ownerThreadMessagesAction(selectedThread);
                      setThreadMessages(msgs);
                      router.refresh();
                    }
                  }}
                >
                  <Input value={chatReply} onChange={(e) => setChatReply(e.target.value)} placeholder="Write a reply…" />
                  <Button type="submit" size="sm">Send</Button>
                </form>
              )}
            </div>
          </div>
        </TabsContent>

        <TabsContent value="automation" className="mt-4">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <p className="text-[11px] text-white/40">
              Manual run queues now; the daily schedule (9 AM expiry/due, 8 AM birthdays, 6 PM absent) runs via cron.
            </p>
            <Button size="sm" onClick={runRemindersNow} disabled={pending}>
              <BellRing className="h-3.5 w-3.5" /> Run reminders now
            </Button>
          </div>
          <div className="overflow-hidden rounded-xl border border-white/[0.07] bg-[#0a0e13]">
            <ul className="divide-y divide-white/[0.05]">
              {TRIGGERS.map((t) => (
                <li key={t.trigger} className="flex flex-wrap items-center gap-2 px-4 py-3 text-[12px]">
                  <BellRing className="h-3.5 w-3.5 text-[#0a8cff]" />
                  <span className="font-medium text-white">{t.trigger}</span>
                  <span className="text-white/40">{t.message}</span>
                  <span className="ml-auto rounded border border-white/10 px-1.5 py-0.5 text-[10px] text-white/45">{t.channel}</span>
                </li>
              ))}
            </ul>
            <p className="border-t border-white/[0.06] px-4 py-3 text-[10px] text-white/30">
              The triggers engine (cron) goes live with the provider. Schedule: expiry/due daily 9 AM IST, absent 6 PM, owner digest 9 PM.
            </p>
          </div>
        </TabsContent>
      </Tabs>

      {demo && <p className="mt-3 text-[10px] text-white/30">Demo data · connect DATABASE_URL to see real templates/logs.</p>}

      {/* New template */}
      <Dialog open={addOpen} onOpenChange={setAddOpen}>
        <DialogModalContent>
          <DialogTitle className="text-[19px] font-semibold tracking-[-0.02em]">New Template</DialogTitle>
          <form onSubmit={handleSubmit(submitTemplate)} className="mt-5 space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <Label htmlFor="tpl-name">Name</Label>
                <Input id="tpl-name" placeholder="Expiry reminder" {...register("name")} />
                {errors.name && <p className="mt-1 text-[11px] text-[#ff8a8a]">{errors.name.message}</p>}
              </div>
              <div>
                <Label htmlFor="tpl-channel">Channel</Label>
                <select id="tpl-channel" className={SELECT_CLASS} {...register("channel")}>
                  {CHANNELS.map((c) => (
                    <option key={c} value={c}>{c.toUpperCase()}</option>
                  ))}
                </select>
              </div>
            </div>
            <div>
              <Label htmlFor="tpl-body">Message body</Label>
              <Textarea id="tpl-body" rows={4} placeholder="Hi {name}, your plan is valid until {expiry_date}…" {...register("body")} />
              {errors.body && <p className="mt-1 text-[11px] text-[#ff8a8a]">{errors.body.message}</p>}
              <p className="mt-1 text-[10px] text-white/30">Variables: {"{name} {plan} {expiry_date} {due_amount} {gym_name}"}</p>
            </div>
            <div>
              <Label htmlFor="tpl-status">Status</Label>
              <select id="tpl-status" className={SELECT_CLASS} {...register("approvalStatus")}>
                <option value="draft">Draft</option>
                <option value="approved">Approved</option>
              </select>
            </div>
            <div className="rounded-lg border border-white/[0.08] bg-white/[0.02] p-3">
              <p className="text-[10px] font-semibold tracking-wide text-white/35 uppercase">Preview</p>
              <p className="mt-1 text-[12px] leading-relaxed text-white/65">{preview}</p>
            </div>
            <Button type="submit" disabled={isSubmitting} className="w-full" size="lg">
              {isSubmitting ? "Saving…" : "Save template"}
            </Button>
          </form>
        </DialogModalContent>
      </Dialog>

    </>
  );
}
