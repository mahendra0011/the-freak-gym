"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { CalendarPlus, Clock, MessageCircle, Send, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { bookClassForSelfAction, cancelBookingForSelfAction } from "@/app/actions/classes";
import { memberSendChatAction, memberThreadAction } from "@/app/actions/ops";
import type { ClassRow, MemberBookingRow } from "@/lib/os/classes";
import { addDays, todayIST } from "@/lib/os/membership";

/** Mirrors lib/os/classes classRunsOn (client-safe copy). */
function runsOn(daysRaw: string, dateISO: string): boolean {
  const names = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];
  const range = daysRaw.match(/(mon|tue|wed|thu|fri|sat|sun)\s*[-–—]\s*(mon|tue|wed|thu|fri|sat|sun)/i);
  const weekday = new Date(`${dateISO}T12:00:00Z`).getUTCDay();
  if (range) {
    const a = names.indexOf(range[1].toLowerCase());
    const b = names.indexOf(range[2].toLowerCase());
    return a <= b ? weekday >= a && weekday <= b : weekday >= a || weekday <= b;
  }
  const tokens: string[] = daysRaw.toLowerCase().match(/mon|tue|wed|thu|fri|sat|sun/g) ?? [];
  if (tokens.length === 0) return true;
  return tokens.includes(names[weekday]);
}
import { formatDateIST, formatTimeIST } from "@/lib/os/format";
import { cn } from "@/lib/utils";

type ChatMsg = { id: string; senderRole: string; body: string; createdAt: string; mine: boolean };

export default function MemberClasses({
  classes,
  bookings = [],
  ptBalance,
}: {
  classes: ClassRow[];
  bookings?: MemberBookingRow[];
  ptBalance?: number;
}) {
  const router = useRouter();
  const [busyId, setBusyId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const [chatOpen, setChatOpen] = useState(false);
  const [chatText, setChatText] = useState("");
  const [messages, setMessages] = useState<ChatMsg[]>([]);

  const today = todayIST();
  const [selDate, setSelDate] = useState(today);
  const weekDays = Array.from({ length: 7 }, (_, i) => addDays(today, i));
  const upcoming = bookings.filter((b) => b.date >= today && b.status !== "cancelled" && b.status !== "done");

  const loadChat = async () => {
    const res = await memberThreadAction();
    setMessages(res.messages as ChatMsg[]);
  };

  const toggleChat = () => {
    setChatOpen((o) => {
      if (!o) void loadChat();
      return !o;
    });
  };

  const sendChat = () => {
    if (!chatText.trim()) return;
    setError(null);
    startTransition(async () => {
      const res = await memberSendChatAction(chatText);
      if (res.ok) {
        setChatText("");
        await loadChat();
      } else setError(res.error ?? "Message could not be sent");
    });
  };

  const book = (classId: string) => {
    setError(null);
    setNotice(null);
    setBusyId(classId);
    startTransition(async () => {
      const res = await bookClassForSelfAction(classId, selDate);
      setBusyId(null);
      if (res.ok) {
        setNotice(res.status === "waitlist" ? "Class full — you've been added to the waitlist" : "Booking confirmed ✓");
        router.refresh();
      } else setError(res.error ?? "Booking failed. Please try again");
    });
  };

  const cancel = (bookingId: string) => {
    setError(null);
    setBusyId(bookingId);
    startTransition(async () => {
      const res = await cancelBookingForSelfAction(bookingId);
      setBusyId(null);
      if (res.ok) {
        setNotice("Booking cancelled");
        router.refresh();
      } else setError(res.error ?? "Cancel failed");
    });
  };

  return (
    <div id="classes" className="mt-6 scroll-mt-20 rounded-2xl border border-white/10 bg-[#0b0f14] p-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <CalendarPlus className="h-4 w-4 text-[#0a8cff]" />
          <h2 className="font-accent text-[11px] font-bold tracking-[0.2em] text-white/70 uppercase">
            Classes &amp; PT
          </h2>
          {ptBalance !== undefined && (
            <span className="rounded-full border border-[#0a8cff]/30 bg-[#0a8cff]/10 px-2.5 py-0.5 text-[10px] font-semibold text-[#7cc4ff]">
              PT balance: {ptBalance} session{ptBalance === 1 ? "" : "s"}
            </span>
          )}
        </div>
        <button
          type="button"
          onClick={toggleChat}
          className="inline-flex items-center gap-1.5 rounded-lg border border-[#0a8cff]/30 bg-[#0a8cff]/10 px-3 py-1.5 text-[11px] font-semibold text-[#7cc4ff] transition hover:bg-[#0a8cff]/20"
        >
          <MessageCircle className="h-3.5 w-3.5" /> Chat with coach
        </button>
      </div>

      {notice && (
        <p className="mt-3 rounded-lg border border-[#00e676]/25 bg-[#00e676]/10 px-3 py-2 text-[11px] text-[#7dffb8]">{notice}</p>
      )}
      {error && (
        <p className="mt-3 rounded-lg border border-[#ff4d4d]/30 bg-[#ff4d4d]/10 px-3 py-2 text-[11px] text-[#ff8a8a]">{error}</p>
      )}

      <div className="mt-4 flex flex-wrap gap-1.5">
        {weekDays.map((d) => (
          <button
            key={d}
            type="button"
            onClick={() => setSelDate(d)}
            className={cn(
              "rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold transition",
              d === selDate
                ? "border-[#0a8cff]/50 bg-[#0a8cff]/15 text-[#7cc4ff]"
                : "border-white/[0.08] bg-white/[0.02] text-white/55 hover:text-white"
            )}
          >
            {d === today ? "Today" : formatDateIST(d)}
          </button>
        ))}
      </div>
      <p className="mt-1.5 text-[10.5px] text-white/35">
        Booking for {formatDateIST(selDate)}. Seat counts shown are for today.
        {ptBalance !== undefined && ptBalance > 0 && " PT sessions are marked done by your trainer after each session."}
      </p>

      {classes.length === 0 ? (
        <p className="mt-4 rounded-xl border border-dashed border-white/[0.08] px-4 py-6 text-center text-[12px] text-white/40">
          No classes scheduled yet. New batches will appear here once the gym adds them.
        </p>
      ) : (
        <div className="mt-4 grid gap-2.5 sm:grid-cols-2">
          {classes.map((c) => {
            const full = c.bookedToday >= c.capacity;
            const runs = runsOn(c.days, selDate);
            return (
              <div key={c.id} className="flex items-center justify-between gap-3 rounded-xl border border-white/[0.07] bg-white/[0.02] px-4 py-3">
                <div className="min-w-0">
                  <p className="truncate text-[13px] font-semibold text-white">{c.title}</p>
                  <p className="mt-0.5 flex items-center gap-1 text-[11px] text-white/40">
                    <Clock className="h-3 w-3 text-[#0a8cff]" /> {c.days} · {c.time} · {c.bookedToday}/{c.capacity}
                  </p>
                </div>
                <Button size="sm" disabled={(pending && busyId === c.id) || !runs} onClick={() => book(c.id)}>
                  {!runs ? "Not this day" : selDate === today && full ? "Waitlist" : "Book"}
                </Button>
              </div>
            );
          })}
        </div>
      )}

      {upcoming.length > 0 && (
        <div className="mt-4">
          <p className="text-[11px] font-semibold text-white/50 uppercase tracking-wide">My upcoming bookings</p>
          <ul className="mt-2 space-y-1.5">
            {upcoming.map((b) => (
              <li key={b.id} className="flex items-center justify-between gap-2 rounded-lg border border-white/[0.06] px-3 py-2 text-[12px]">
                <span className="text-white/70">
                  {b.classTitle} · {formatDateIST(b.date)} · {b.time}
                  <span className={cn("ml-2 rounded border px-1.5 py-0.5 text-[9px] font-bold uppercase", b.status === "waitlist" ? "border-amber-400/30 text-amber-300" : "border-[#00e676]/30 text-[#7dffb8]")}>
                    {b.status}
                  </span>
                </span>
                <button
                  type="button"
                  disabled={pending && busyId === b.id}
                  onClick={() => cancel(b.id)}
                  className="inline-flex items-center gap-1 rounded-md border border-[#ff4d4d]/30 px-2 py-1 text-[10px] font-semibold text-[#ff8a8a] transition hover:bg-[#ff4d4d]/10 disabled:opacity-50"
                >
                  <X className="h-3 w-3" /> Cancel
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}

      {chatOpen && (
        <div className="mt-4 rounded-xl border border-white/[0.08] bg-white/[0.02] p-4">
          <p className="text-[11px] font-semibold text-white/60">Chat with coach / gym team</p>
          <div className="mt-3 max-h-56 space-y-2 overflow-y-auto pr-1">
            {messages.length === 0 ? (
              <p className="text-[11px] text-white/30">No messages yet. Ask your first question — diet, workouts, timings, anything.</p>
            ) : (
              messages.map((msg) => (
                <div key={msg.id} className={cn("flex", msg.mine ? "justify-end" : "justify-start")}>
                  <div
                    className={cn(
                      "max-w-[80%] rounded-2xl px-3.5 py-2 text-[12px] leading-relaxed",
                      msg.mine ? "bg-[#0a8cff] text-white" : "bg-white/[0.06] text-white/75"
                    )}
                  >
                    <p>{msg.body}</p>
                    <p className={cn("mt-1 text-[9px]", msg.mine ? "text-white/60" : "text-white/30")}>
                      {msg.senderRole} · {formatTimeIST(msg.createdAt)}
                    </p>
                  </div>
                </div>
              ))
            )}
          </div>
          <form
            className="mt-3 flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              sendChat();
            }}
          >
            <Input value={chatText} onChange={(e) => setChatText(e.target.value)} placeholder="Write a message…" />
            <Button type="submit" disabled={pending || !chatText.trim()} size="sm">
              <Send className="h-3.5 w-3.5" /> Send
            </Button>
          </form>
        </div>
      )}
    </div>
  );
}
