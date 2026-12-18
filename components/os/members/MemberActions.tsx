"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Ban, CalendarClock, PauseCircle, PlayCircle, RefreshCw } from "lucide-react";
import { Dialog, DialogModalContent, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  freezeAction,
  renewAction,
  setMemberStatusAction,
  transferAction,
  unfreezeAction,
  upgradeAction,
} from "@/app/actions/members";
import { formatDateIST, formatINR } from "@/lib/os/format";
import { cn } from "@/lib/utils";

const SELECT_CLASS =
  "flex h-10 w-full rounded-lg border border-input bg-secondary/60 px-3.5 py-2 text-sm text-foreground transition-colors focus:border-primary focus:bg-secondary focus-visible:outline-none";

type Sub = { id: string; start: string; end: string; status: string };
type PlanOpt = { id: string; name: string; price: string; durationDays: number };

export default function MemberActions({
  memberId,
  status,
  subscriptions,
  plans,
  memberOptions = [],
}: {
  memberId: string;
  status: string;
  subscriptions: Sub[];
  plans: PlanOpt[];
  memberOptions?: { id: string; name: string; memberCode: string }[];
}) {
  const router = useRouter();
  const [openKind, setOpenKind] = useState<"freeze" | "renew" | "transfer" | "upgrade" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const [freezeSub, setFreezeSub] = useState("");
  const [freezeDays, setFreezeDays] = useState("7");
  const [freezeReason, setFreezeReason] = useState("");
  const [renewPlan, setRenewPlan] = useState("");
  const [renewMode, setRenewMode] = useState<"continue" | "today" | "custom">("continue");
  const [renewDiscount, setRenewDiscount] = useState("");
  const [customStartDate, setCustomStartDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [customEndDate, setCustomEndDate] = useState("");
  const [transferTo, setTransferTo] = useState("");
  const [upgradePlan, setUpgradePlan] = useState("");
  const [upgradeDiscount, setUpgradeDiscount] = useState("");

  const activeSubs = subscriptions.filter((s) => s.status === "active");
  const frozenSubs = subscriptions.filter((s) => s.status === "frozen");

  const run = (fn: () => Promise<{ ok: boolean; error?: string; invoiceNo?: string }>, doneMsg?: string) => {
    setError(null);
    setNotice(null);
    startTransition(async () => {
      const res = await fn();
      if (res.ok) {
        setNotice(doneMsg ?? "Done ✓");
        setOpenKind(null);
        router.refresh();
      } else setError(res.error ?? "Failed. Please try again");
    });
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        <Button size="sm" onClick={() => { setOpenKind("renew"); setError(null); }}>
          <RefreshCw className="h-3.5 w-3.5" /> Renew plan
        </Button>

        {activeSubs.length > 0 && (
          <>
            <Button
              size="sm"
              variant="secondary"
              onClick={() => {
                setFreezeSub(activeSubs[0].id);
                setOpenKind("freeze");
                setError(null);
              }}
            >
              <PauseCircle className="h-3.5 w-3.5" /> Freeze
            </Button>
            <Button
              size="sm"
              variant="secondary"
              onClick={() => {
                setFreezeSub(activeSubs[0].id);
                setOpenKind("transfer");
                setError(null);
              }}
            >
              Transfer
            </Button>
            <Button size="sm" variant="secondary" onClick={() => { setOpenKind("upgrade"); setError(null); }}>
              Upgrade
            </Button>
          </>
        )}

        {frozenSubs.length > 0 && (
          <Button
            size="sm"
            variant="secondary"
            onClick={() => run(() => unfreezeAction(frozenSubs[0].id), "Membership unfrozen ✓")}
            disabled={pending}
          >
            <PlayCircle className="h-3.5 w-3.5" /> Unfreeze
          </Button>
        )}

        {status === "blocked" ? (
          <Button
            size="sm"
            variant="outline"
            disabled={pending}
            onClick={() => run(() => setMemberStatusAction({ memberId, status: "active" }), "Member unblocked ✓")}
          >
            Unblock member
          </Button>
        ) : (
          <Button
            size="sm"
            variant="outline"
            disabled={pending}
            onClick={() => run(() => setMemberStatusAction({ memberId, status: "blocked" }), "Member blocked — entry denied ab")}
            className="border-[#ff4d4d]/30 text-[#ff8a8a]"
          >
            <Ban className="h-3.5 w-3.5" /> Block member
          </Button>
        )}
      </div>

      {error && (
        <p className="rounded-lg border border-[#ff4d4d]/30 bg-[#ff4d4d]/10 px-3 py-2 text-[11px] text-[#ff8a8a]">{error}</p>
      )}
      {notice && (
        <p className="rounded-lg border border-[#00e676]/25 bg-[#00e676]/10 px-3 py-2 text-[11px] text-[#7dffb8]">{notice}</p>
      )}

      {/* Freeze dialog */}
      <Dialog open={openKind === "freeze"} onOpenChange={(o) => !o && setOpenKind(null)}>
        <DialogModalContent>
          <DialogTitle className="text-[19px] font-semibold tracking-[-0.02em]">Freeze Membership</DialogTitle>
          <p className="mt-1 text-xs text-white/40">
            Expiry moves forward by that many days. Stay within the plan's freeze-days allowance.
          </p>
          <div className="mt-5 space-y-4">
            <div>
              <Label htmlFor="fz-sub">Subscription</Label>
              <select id="fz-sub" value={freezeSub} onChange={(e) => setFreezeSub(e.target.value)} className={SELECT_CLASS}>
                {activeSubs.map((s) => (
                  <option key={s.id} value={s.id}>
                    {formatDateIST(s.start)} → {formatDateIST(s.end)}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <Label htmlFor="fz-days">Days</Label>
              <Input id="fz-days" type="number" min={1} max={365} value={freezeDays} onChange={(e) => setFreezeDays(e.target.value)} />
            </div>
            <div>
              <Label htmlFor="fz-reason">Reason</Label>
              <Textarea id="fz-reason" rows={2} placeholder="Travel / injury…" value={freezeReason} onChange={(e) => setFreezeReason(e.target.value)} />
            </div>
            <Button
              className="w-full"
              size="lg"
              disabled={pending}
              onClick={() =>
                run(() =>
                  freezeAction({ subscriptionId: freezeSub, days: Number(freezeDays), reason: freezeReason || undefined }),
                  "Membership frozen ✓"
                )
              }
            >
              <PauseCircle className="h-4 w-4" /> Freeze
            </Button>
          </div>
        </DialogModalContent>
      </Dialog>

      {/* Renew dialog */}
      <Dialog open={openKind === "renew"} onOpenChange={(o) => !o && setOpenKind(null)}>
        <DialogModalContent>
          <DialogTitle className="text-[19px] font-semibold tracking-[-0.02em]">Renew Plan</DialogTitle>
          <p className="mt-1 text-xs text-white/40">
            A new subscription + invoice will be created (collect payment from Billing).
          </p>
          <div className="mt-5 space-y-4">
            <div>
              <Label htmlFor="rn-plan">Plan</Label>
              <select id="rn-plan" value={renewPlan} onChange={(e) => setRenewPlan(e.target.value)} className={SELECT_CLASS}>
                <option value="">Select plan</option>
                {plans.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} · {formatINR(Number(p.price))} · {p.durationDays}d
                  </option>
                ))}
              </select>
            </div>
            <div>
              <Label htmlFor="rn-mode">Start from</Label>
              <select
                id="rn-mode"
                value={renewMode}
                onChange={(e) => setRenewMode(e.target.value as "continue" | "today" | "custom")}
                className={SELECT_CLASS}
              >
                <option value="continue">Continue from end of current plan (gap-free)</option>
                <option value="today">Start today</option>
                <option value="custom">Custom start date (Calendar)</option>
              </select>
            </div>
            {renewMode === "custom" && (
              <div className="space-y-3 rounded-2xl border border-[#0a8cff]/30 bg-gradient-to-br from-[#0a8cff]/10 via-[#0a1220] to-[#070b12] p-3.5 shadow-[0_0_24px_rgba(10,140,255,0.12)]">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[11px] font-bold tracking-wider text-[#7cc4ff] uppercase">
                    Custom Membership Dates
                  </span>
                  <div className="flex flex-wrap gap-1">
                    {[
                      { label: "+1M", months: 1 },
                      { label: "+3M", months: 3 },
                      { label: "+6M", months: 6 },
                      { label: "+1Y", months: 12 },
                    ].map((p) => (
                      <button
                        key={p.label}
                        type="button"
                        onClick={() => {
                          const base = customStartDate ? new Date(`${customStartDate}T00:00:00Z`) : new Date();
                          base.setUTCMonth(base.getUTCMonth() + p.months);
                          base.setUTCDate(base.getUTCDate() - 1);
                          setCustomEndDate(base.toISOString().slice(0, 10));
                        }}
                        className="rounded-md border border-[#0a8cff]/30 bg-[#0a8cff]/15 px-2 py-0.5 text-[10px] font-semibold text-[#7cc4ff] transition hover:bg-[#0a8cff]/30"
                      >
                        {p.label}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <Label htmlFor="rn-date" className="text-[11px] text-white/75">Start Date</Label>
                    <Input
                      id="rn-date"
                      type="date"
                      value={customStartDate}
                      onChange={(e) => setCustomStartDate(e.target.value)}
                      className="mt-1 h-10 rounded-xl border-[#0a8cff]/35 bg-[#05080f] text-xs font-medium text-white [color-scheme:dark] focus:border-[#0a8cff]"
                    />
                  </div>
                  <div>
                    <Label htmlFor="rn-end" className="text-[11px] text-white/75">End Date (Override)</Label>
                    <Input
                      id="rn-end"
                      type="date"
                      value={customEndDate}
                      onChange={(e) => setCustomEndDate(e.target.value)}
                      className="mt-1 h-10 rounded-xl border-[#0a8cff]/35 bg-[#05080f] text-xs font-medium text-white [color-scheme:dark] focus:border-[#0a8cff]"
                    />
                  </div>
                </div>
              </div>
            )}
            <div>
              <div className="flex items-center justify-between">
                <Label htmlFor="renew-discount">Discount (₹)</Label>
                {(() => {
                  const selectedPlan = plans.find((p) => p.id === renewPlan);
                  const basePrice = Number(selectedPlan?.price ?? 0);
                  const disc = Math.max(0, Number(renewDiscount) || 0);
                  const finalAmt = Math.max(0, basePrice - disc);
                  return selectedPlan ? (
                    <span className="text-[11px] font-semibold text-emerald-400">
                      Final: ₹{finalAmt.toLocaleString("en-IN")}
                    </span>
                  ) : null;
                })()}
              </div>
              <Input
                id="renew-discount"
                type="number"
                min={0}
                placeholder="0 (e.g. 200)"
                value={renewDiscount}
                onChange={(e) => setRenewDiscount(e.target.value)}
                className="mt-1"
              />
            </div>
            <Button
              className="w-full"
              size="lg"
              disabled={pending || !renewPlan}
              onClick={() =>
                run(
                  () =>
                    renewAction({
                      memberId,
                      planId: renewPlan,
                      mode: renewMode === "custom" ? "today" : renewMode,
                      startDate: renewMode === "custom" ? customStartDate : undefined,
                      endDate: renewMode === "custom" && customEndDate ? customEndDate : undefined,
                      discount: Number(renewDiscount) > 0 ? Number(renewDiscount) : undefined,
                    }),
                  "Renewal done — invoice created in Billing ✓"
                )
              }
            >
              <CalendarClock className="h-4 w-4" /> Renew
            </Button>
            <p className={cn("text-[10px] text-white/30")}>Pro-rata/upgrade difference authority: lib/os/membership.ts</p>
          </div>
        </DialogModalContent>
      </Dialog>

      {/* Transfer dialog */}
      <Dialog open={openKind === "transfer"} onOpenChange={(o) => !o && setOpenKind(null)}>
        <DialogModalContent>
          <DialogTitle className="text-[19px] font-semibold tracking-[-0.02em]">Transfer Membership</DialogTitle>
          <p className="mt-1 text-xs text-white/40">
            The active subscription transfers to the selected member. The old member's membership is cancelled.
          </p>
          <div className="mt-5 space-y-4">
            <div>
              <Label htmlFor="tf-sub">Subscription</Label>
              <select id="tf-sub" value={freezeSub} onChange={(e) => setFreezeSub(e.target.value)} className={SELECT_CLASS}>
                {activeSubs.map((s) => (
                  <option key={s.id} value={s.id}>
                    {formatDateIST(s.start)} → {formatDateIST(s.end)}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <Label htmlFor="tf-to">Transfer to</Label>
              <select id="tf-to" value={transferTo} onChange={(e) => setTransferTo(e.target.value)} className={SELECT_CLASS}>
                <option value="">Select member</option>
                {memberOptions
                  .filter((m) => m.id !== memberId)
                  .map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name} ({m.memberCode})
                    </option>
                  ))}
              </select>
            </div>
            <Button
              className="w-full"
              size="lg"
              disabled={pending || !transferTo}
              onClick={() =>
                run(
                  () => transferAction({ subscriptionId: freezeSub, toMemberId: transferTo }),
                  "Membership transferred ✓"
                )
              }
            >
              Transfer
            </Button>
          </div>
        </DialogModalContent>
      </Dialog>

      {/* Upgrade dialog */}
      <Dialog open={openKind === "upgrade"} onOpenChange={(o) => !o && setOpenKind(null)}>
        <DialogModalContent>
          <DialogTitle className="text-[19px] font-semibold tracking-[-0.02em]">Upgrade Plan</DialogTitle>
          <p className="mt-1 text-xs text-white/40">
            A pro-rata difference invoice will be created (remaining days × rate difference). The new plan starts today.
          </p>
          <div className="mt-5 space-y-4">
            <div>
              <Label htmlFor="up-plan">New plan</Label>
              <select id="up-plan" value={upgradePlan} onChange={(e) => setUpgradePlan(e.target.value)} className={SELECT_CLASS}>
                <option value="">Select plan</option>
                {plans.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} · {formatINR(Number(p.price))} · {p.durationDays}d
                  </option>
                ))}
              </select>
            </div>
            <div>
              <div className="flex items-center justify-between">
                <Label htmlFor="upgrade-discount">Discount (₹)</Label>
                {(() => {
                  const p = plans.find((x) => x.id === upgradePlan);
                  if (!p) return null;
                  const finalAmt = Math.max(0, Number(p.price) - (Number(upgradeDiscount) || 0));
                  return (
                    <span className="text-[11px] font-semibold text-emerald-400">
                      Final: ₹{finalAmt.toLocaleString("en-IN")}
                    </span>
                  );
                })()}
              </div>
              <Input
                id="upgrade-discount"
                type="number"
                min={0}
                placeholder="0 (e.g. 200)"
                value={upgradeDiscount}
                onChange={(e) => setUpgradeDiscount(e.target.value)}
                className="mt-1"
              />
            </div>
            <Button
              className="w-full"
              size="lg"
              disabled={pending || !upgradePlan}
              onClick={() =>
                run(
                  () => upgradeAction({ memberId, newPlanId: upgradePlan }),
                  "Upgrade done — difference invoice created in Billing ✓"
                )
              }
            >
              Upgrade
            </Button>
          </div>
        </DialogModalContent>
      </Dialog>
    </div>
  );
}
