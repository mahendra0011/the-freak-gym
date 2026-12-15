"use client";

import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import { Loader2, MessageSquare, RefreshCw, Send } from "lucide-react";
import { memberSendChatAction, memberThreadAction } from "@/app/actions/ops";
import { cn } from "@/lib/utils";

type ChatMsg = { id: string; senderRole: string; body: string; createdAt: string; mine: boolean };

function timeOf(iso: string) {
  try {
    return new Intl.DateTimeFormat("en-IN", {
      timeZone: "Asia/Kolkata",
      hour: "2-digit",
      minute: "2-digit",
    }).format(new Date(iso));
  } catch {
    return "";
  }
}

export default function MemberChatPanel() {
  const [messages, setMessages] = useState<ChatMsg[]>([]);
  const [text, setText] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const bottomRef = useRef<HTMLDivElement | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await memberThreadAction();
      setMessages(res.messages as ChatMsg[]);
    } catch {
      setError("Chat could not load. Try again in a moment.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
    const id = setInterval(() => void load(), 15000);
    return () => clearInterval(id);
  }, [load]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length]);

  const send = () => {
    const body = text.trim();
    if (!body || pending) return;
    setError(null);
    startTransition(async () => {
      const res = await memberSendChatAction(body);
      if (res.ok) {
        setText("");
        await load();
      } else {
        setError(res.error ?? "Message could not be sent. Try again.");
      }
    });
  };

  return (
    <div className="flex min-h-[60vh] flex-col rounded-2xl border border-os-line bg-os-surface">
      <div className="flex items-center gap-2 border-b border-os-line px-4 py-3">
        <MessageSquare className="h-4 w-4 text-os-accent" />
        <div className="min-w-0">
          <p className="text-[13px] font-semibold text-os-text">Chat with gym</p>
          <p className="text-[10px] text-os-muted">Message the owner / trainer directly</p>
        </div>
        <button
          type="button"
          onClick={() => void load()}
          aria-label="Refresh chat"
          className="ml-auto rounded-lg border border-os-line bg-os-raised p-1.5 text-os-muted transition hover:text-os-text"
        >
          <RefreshCw className={cn("h-3.5 w-3.5", loading && "animate-spin")} />
        </button>
      </div>

      <div className="flex-1 space-y-3 overflow-y-auto px-4 py-4" style={{ maxHeight: "55vh" }}>
        {loading ? (
          <p className="flex items-center justify-center gap-2 py-8 text-[12px] text-os-muted">
            <Loader2 className="h-4 w-4 animate-spin" /> Loading…
          </p>
        ) : messages.length === 0 ? (
          <div className="py-10 text-center">
            <p className="text-[13px] font-medium text-os-text">No messages yet</p>
            <p className="mt-1 text-[11px] text-os-muted">
              Send a message below — your trainer will see it.
            </p>
          </div>
        ) : (
          messages.map((m) => (
            <div key={m.id} className={cn("flex", m.mine ? "justify-end" : "justify-start")}>
              <div
                className={cn(
                  "max-w-[78%] rounded-2xl px-3.5 py-2 text-[13px] leading-relaxed",
                  m.mine
                    ? "rounded-br-sm bg-os-accent text-[#031018]"
                    : "rounded-bl-sm border border-os-line bg-os-raised text-os-text"
                )}
              >
                <p className="whitespace-pre-wrap break-words">{m.body}</p>
                <p className={cn("mt-1 text-[9px]", m.mine ? "text-[#031018]/60" : "text-os-muted")}>
                  {m.mine ? "You" : m.senderRole === "owner" ? "Owner" : "Gym"} · {timeOf(m.createdAt)}
                </p>
              </div>
            </div>
          ))
        )}
        <div ref={bottomRef} />
      </div>

      {error && <p className="px-4 pb-2 text-[11px] text-os-danger">{error}</p>}

      <div className="flex items-end gap-2 border-t border-os-line p-3">
        <textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              send();
            }
          }}
          rows={1}
          maxLength={2000}
          placeholder="Write a message…"
          className="max-h-32 min-h-9 flex-1 resize-none rounded-xl border border-os-line bg-os-raised px-3 py-2 text-[13px] text-os-text outline-none placeholder:text-os-muted focus:border-os-accent/50"
        />
        <button
          type="button"
          onClick={send}
          disabled={pending || !text.trim()}
          className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-os-accent px-3.5 text-[12px] font-semibold text-[#031018] transition hover:bg-os-accent-strong disabled:cursor-not-allowed disabled:opacity-50"
        >
          {pending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
          Send
        </button>
      </div>
    </div>
  );
}
