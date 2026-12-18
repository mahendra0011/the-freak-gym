"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Check, Loader2, Search, Send, Trash2, UserMinus, UserPlus, X } from "lucide-react";
import {
  createPostAction,
  deletePostAction,
  joinChallengeAction,
  leaveChallengeAction,
  removeFriendAction,
  respondFriendRequestAction,
  searchMembersAction,
  sendFriendRequestAction,
  setCommunityOptInAction,
  type CommunityResult,
} from "@/app/actions/community";
import type { CommunityPostView, FriendCandidate, FriendLists } from "@/lib/os/community";
import { cn } from "@/lib/utils";

const BTN =
  "inline-flex items-center gap-1.5 rounded-lg border border-os-line bg-os-raised px-2.5 py-1.5 text-[11px] font-semibold text-os-secondary transition hover:text-os-text disabled:cursor-not-allowed disabled:opacity-50";
const BTN_PRIMARY =
  "inline-flex items-center gap-1.5 rounded-lg bg-os-accent px-2.5 py-1.5 text-[11px] font-semibold text-[#031018] transition hover:bg-os-accent-strong disabled:cursor-not-allowed disabled:opacity-50";
const INPUT =
  "h-9 w-full rounded-xl border border-os-line bg-os-inset px-2.5 text-[12px] text-os-text outline-none placeholder:text-os-muted focus:border-os-accent/50";

function fmtWhen(iso: string) {
  try {
    return new Intl.DateTimeFormat("en-IN", {
      timeZone: "Asia/Kolkata",
      day: "2-digit",
      month: "short",
      hour: "2-digit",
      minute: "2-digit",
    }).format(new Date(iso));
  } catch {
    return "";
  }
}

/** Toggle whether this member appears on the gym leaderboard. */
export function CommunityOptInToggle({ optIn, compact = false }: { optIn: boolean; compact?: boolean }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const toggle = () => {
    startTransition(async () => {
      const res = await setCommunityOptInAction(!optIn);
      setMsg(
        res.ok
          ? { ok: true, text: res.message ?? "Saved." }
          : { ok: false, text: res.error ?? "Could not save. Try again." }
      );
      if (res.ok) router.refresh();
    });
  };

  return (
    <div
      className={cn(
        "flex flex-wrap items-center gap-x-3 gap-y-1.5",
        compact ? "" : "rounded-2xl border border-os-line bg-os-surface p-4"
      )}
    >
      <div className="min-w-0 flex-1">
        <p className="text-[12px] font-semibold text-os-text">Show me on the gym leaderboard</p>
        <p className="text-[10.5px] leading-relaxed text-os-muted">
          When visible, your name and 30-day visits/PRs appear to other members. Your friends feed is always
          friends-only.
        </p>
      </div>
      <button
        type="button"
        onClick={toggle}
        disabled={pending}
        aria-pressed={optIn}
        className={optIn ? BTN_PRIMARY : BTN}
      >
        {pending ? (
          <Loader2 className="h-3.5 w-3.5 animate-spin" />
        ) : optIn ? (
          <Check className="h-3.5 w-3.5" />
        ) : (
          <X className="h-3.5 w-3.5" />
        )}
        {optIn ? "Visible" : "Hidden"}
      </button>
      {msg && (
        <p className={cn("w-full text-[10.5px]", msg.ok ? "text-os-success" : "text-os-danger")}>{msg.text}</p>
      )}
    </div>
  );
}

/** Join or leave a gym challenge (leaderboard ranks only joined members). */
export function ChallengeJoinButton({
  challengeId,
  joined,
  disabled = false,
}: {
  challengeId: string;
  joined: boolean;
  disabled?: boolean;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  const run = () => {
    startTransition(async () => {
      setError(null);
      const res = joined ? await leaveChallengeAction(challengeId) : await joinChallengeAction(challengeId);
      if (res.ok) router.refresh();
      else setError(res.error ?? "Could not update. Try again.");
    });
  };

  return (
    <span className="inline-flex flex-col items-end gap-1">
      <button type="button" onClick={run} disabled={pending || disabled} className={joined ? BTN : BTN_PRIMARY}>
        {pending ? (
          <Loader2 className="h-3.5 w-3.5 animate-spin" />
        ) : joined ? (
          <X className="h-3.5 w-3.5" />
        ) : (
          <UserPlus className="h-3.5 w-3.5" />
        )}
        {joined ? "Leave challenge" : "Join challenge"}
      </button>
      {error && <span className="text-[10px] text-os-danger">{error}</span>}
    </span>
  );
}

/** Friends search/requests + friends-only feed. */
export default function FriendsPanel({ lists, feed }: { lists: FriendLists; feed: CommunityPostView[] }) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [candidates, setCandidates] = useState<FriendCandidate[] | null>(null);
  const [searching, setSearching] = useState(false);
  const [searched, setSearched] = useState(false);
  const [post, setPost] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const [, startTransition] = useTransition();

  const run = (key: string, fn: () => Promise<CommunityResult>, after?: () => void) => {
    if (busy) return;
    setBusy(key);
    setFeedback(null);
    startTransition(async () => {
      const res = await fn();
      setBusy(null);
      setFeedback(
        res.ok
          ? { ok: true, text: res.message ?? "Done." }
          : { ok: false, text: res.error ?? "Something went wrong. Try again." }
      );
      if (res.ok) {
        after?.();
        router.refresh();
      }
    });
  };

  const refreshSearch = async () => {
    const q = query.trim();
    if (q.length < 2) return;
    const res = await searchMembersAction(q);
    setCandidates(res);
    setSearched(true);
  };

  const search = () => {
    const q = query.trim();
    if (q.length < 2) {
      setFeedback({ ok: false, text: "Type at least 2 characters of a name or member code." });
      return;
    }
    setSearching(true);
    setFeedback(null);
    startTransition(async () => {
      await refreshSearch();
      setSearching(false);
    });
  };

  const sharePost = () => {
    const text = post.trim();
    if (text.length < 2) {
      setFeedback({ ok: false, text: "Write a short update first." });
      return;
    }
    run("post", () => createPostAction(text), () => setPost(""));
  };

  return (
    <div className="space-y-4">
      {feedback && (
        <div
          className={cn(
            "rounded-xl border px-3 py-2 text-[11.5px]",
            feedback.ok
              ? "border-emerald-400/30 bg-emerald-400/10 text-emerald-200"
              : "border-red-400/30 bg-red-400/10 text-red-200"
          )}
          role="status"
        >
          {feedback.text}
        </div>
      )}

      {/* Find friends */}
      <section className="rounded-2xl border border-os-line bg-os-surface p-4">
        <h2 className="text-[13px] font-semibold text-os-text">Find friends</h2>
        <p className="mt-0.5 text-[11px] text-os-muted">
          Search members of your gym by name or member code, then send a request.
        </p>
        <form
          className="mt-3 flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            search();
          }}
        >
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Name or member code (e.g. FRK-1042)"
            maxLength={60}
            className={INPUT}
            aria-label="Search members"
          />
          <button type="submit" disabled={searching} className={BTN_PRIMARY}>
            {searching ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Search className="h-3.5 w-3.5" />}
            Search
          </button>
        </form>

        {candidates !== null && (
          <div className="mt-3 divide-y divide-os-line/70 rounded-xl border border-os-line bg-os-raised/60">
            {candidates.length === 0 ? (
              <p className="px-3 py-4 text-center text-[11.5px] text-os-muted">
                {searched ? "No members matched that search." : "Search to see results."}
              </p>
            ) : (
              candidates.map((c) => (
                <div key={c.memberId} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2">
                  <div className="min-w-0">
                    <p className="truncate text-[12px] font-medium text-os-text">{c.name}</p>
                    <p className="font-mono text-[10px] text-os-muted">{c.memberCode}</p>
                  </div>
                  {c.relation === "friends" ? (
                    <span className="rounded-full border border-emerald-400/30 bg-emerald-400/10 px-2 py-0.5 text-[10px] font-semibold text-emerald-300">
                      Friends
                    </span>
                  ) : c.relation === "outgoing" ? (
                    <span className="text-[10.5px] text-os-muted">Request sent</span>
                  ) : (
                    <button
                      type="button"
                      disabled={busy !== null}
                      onClick={() =>
                        run(`add-${c.memberId}`, () => sendFriendRequestAction(c.memberId), () => {
                          void refreshSearch();
                        })
                      }
                      className={c.relation === "incoming" ? BTN_PRIMARY : BTN}
                    >
                      {busy === `add-${c.memberId}` ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <UserPlus className="h-3.5 w-3.5" />
                      )}
                      {c.relation === "incoming" ? "Accept request" : "Add friend"}
                    </button>
                  )}
                </div>
              ))
            )}
          </div>
        )}
      </section>

      {/* Requests + friends */}
      <div className="grid gap-3 sm:grid-cols-2">
        <section className="rounded-2xl border border-os-line bg-os-surface p-4">
          <h2 className="text-[13px] font-semibold text-os-text">
            Requests
            {lists.incoming.length > 0 && (
              <span className="ml-1.5 rounded-full bg-os-accent/15 px-1.5 py-0.5 text-[10px] font-bold text-os-accent">
                {lists.incoming.length}
              </span>
            )}
          </h2>
          {lists.incoming.length === 0 ? (
            <p className="mt-2 text-[11.5px] text-os-muted">No incoming requests.</p>
          ) : (
            <ul className="mt-2 space-y-2">
              {lists.incoming.map((r) => (
                <li
                  key={r.requestId}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-os-line bg-os-raised/60 px-3 py-2"
                >
                  <div className="min-w-0">
                    <p className="truncate text-[12px] font-medium text-os-text">{r.name}</p>
                    <p className="font-mono text-[10px] text-os-muted">{r.memberCode}</p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={busy !== null}
                      onClick={() =>
                        run(`accept-${r.requestId}`, () => respondFriendRequestAction(r.requestId, true))
                      }
                      className={BTN_PRIMARY}
                    >
                      {busy === `accept-${r.requestId}` ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Check className="h-3.5 w-3.5" />
                      )}
                      Accept
                    </button>
                    <button
                      type="button"
                      disabled={busy !== null}
                      onClick={() =>
                        run(`decline-${r.requestId}`, () => respondFriendRequestAction(r.requestId, false))
                      }
                      className={BTN}
                      aria-label={`Decline request from ${r.name}`}
                    >
                      {busy === `decline-${r.requestId}` ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <X className="h-3.5 w-3.5" />
                      )}
                      Decline
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}

          {lists.outgoing.length > 0 && (
            <div className="mt-4 border-t border-os-line pt-3">
              <p className="text-[10.5px] font-semibold tracking-wide text-os-muted uppercase">Sent requests</p>
              <ul className="mt-2 space-y-1.5">
                {lists.outgoing.map((r) => (
                  <li key={r.requestId} className="flex items-center justify-between gap-2 text-[11.5px]">
                    <span className="min-w-0 truncate text-os-secondary">
                      {r.name} <span className="font-mono text-[10px] text-os-muted">{r.memberCode}</span>
                    </span>
                    <button
                      type="button"
                      disabled={busy !== null}
                      onClick={() => run(`cancel-${r.memberId}`, () => removeFriendAction(r.memberId))}
                      className="text-[10.5px] font-semibold text-os-muted hover:text-os-danger disabled:opacity-50"
                    >
                      {busy === `cancel-${r.memberId}` ? "Cancelling..." : "Cancel"}
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>

        <section className="rounded-2xl border border-os-line bg-os-surface p-4">
          <h2 className="text-[13px] font-semibold text-os-text">Your friends ({lists.friends.length})</h2>
          {lists.friends.length === 0 ? (
            <p className="mt-2 text-[11.5px] text-os-muted">
              No friends yet. Search above to add gym buddies and see their updates.
            </p>
          ) : (
            <ul className="mt-2 space-y-2">
              {lists.friends.map((f) => (
                <li
                  key={f.memberId}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-os-line bg-os-raised/60 px-3 py-2"
                >
                  <div className="min-w-0">
                    <p className="truncate text-[12px] font-medium text-os-text">{f.name}</p>
                    <p className="font-mono text-[10px] text-os-muted">{f.memberCode}</p>
                  </div>
                  <button
                    type="button"
                    disabled={busy !== null}
                    onClick={() => run(`remove-${f.memberId}`, () => removeFriendAction(f.memberId))}
                    className={BTN}
                    aria-label={`Remove ${f.name} from friends`}
                  >
                    {busy === `remove-${f.memberId}` ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <UserMinus className="h-3.5 w-3.5" />
                    )}
                    Remove
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      {/* Friends feed */}
      <section className="rounded-2xl border border-os-line bg-os-surface p-4">
        <div className="flex items-baseline justify-between gap-2">
          <h2 className="text-[13px] font-semibold text-os-text">Friends feed</h2>
          <span className="text-[10px] text-os-muted">Visible to you and your friends only</span>
        </div>
        <div className="mt-3 space-y-2">
          <textarea
            value={post}
            onChange={(e) => setPost(e.target.value)}
            rows={2}
            maxLength={500}
            placeholder="Share a win, a workout or a tip with your friends..."
            className="w-full resize-none rounded-xl border border-os-line bg-os-inset px-3 py-2 text-[12px] text-os-text outline-none placeholder:text-os-muted focus:border-os-accent/50"
          />
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10px] text-os-muted">{post.trim().length}/500</span>
            <button
              type="button"
              onClick={sharePost}
              disabled={busy !== null || post.trim().length < 2}
              className={BTN_PRIMARY}
            >
              {busy === "post" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
              Share update
            </button>
          </div>
        </div>

        <div className="mt-4 space-y-2 border-t border-os-line pt-3">
          {feed.length === 0 ? (
            <p className="py-4 text-center text-[11.5px] text-os-muted">
              No updates yet. Add friends or share your first update above.
            </p>
          ) : (
            feed.map((p) => (
              <article key={p.id} className="rounded-xl border border-os-line bg-os-raised/60 px-3.5 py-3">
                <div className="flex items-center justify-between gap-2">
                  <p className="min-w-0 truncate text-[12px] font-semibold text-os-text">
                    {p.mine ? "You" : p.authorName}
                    <span className="ml-2 text-[10px] font-normal text-os-muted">{fmtWhen(p.createdAt)}</span>
                  </p>
                  {p.mine && (
                    <button
                      type="button"
                      disabled={busy !== null}
                      onClick={() => run(`del-post-${p.id}`, () => deletePostAction(p.id))}
                      aria-label="Delete post"
                      title="Delete post"
                      className="rounded-md border border-os-line p-1.5 text-os-muted transition hover:border-red-400/40 hover:text-red-300 disabled:opacity-50"
                    >
                      {busy === `del-post-${p.id}` ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Trash2 className="h-3.5 w-3.5" />
                      )}
                    </button>
                  )}
                </div>
                <p className="mt-1.5 text-[12px] leading-relaxed whitespace-pre-wrap text-os-secondary">{p.content}</p>
              </article>
            ))
          )}
        </div>
      </section>
    </div>
  );
}
