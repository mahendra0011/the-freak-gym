"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, ClipboardCheck, ListTodo, LogIn, LogOut } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { formatTimeIST } from "@/lib/os/format";
import {
  completeTaskAction,
  createTaskAction,
  saveChecklistAction,
  staffSelfCheckInAction,
  staffSelfCheckOutAction,
} from "@/app/actions/ops";
import { CHECKLIST_ITEMS, type StaffAttendanceRow, type TaskRow } from "@/lib/os/ops-types";
import { cn } from "@/lib/utils";

const SELECT_CLASS =
  "flex h-10 w-full rounded-lg border border-input bg-secondary/60 px-3.5 py-2 text-sm text-foreground transition-colors focus:border-primary focus:bg-secondary focus-visible:outline-none";

export default function StaffOps({
  attendance,
  checklist,
  tasks,
  staffOptions,
  myStaffId,
}: {
  attendance: StaffAttendanceRow[];
  checklist: Record<string, boolean>;
  tasks: TaskRow[];
  staffOptions: { id: string; name: string }[];
  myStaffId: string | null;
}) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const [done, setDone] = useState<Record<string, boolean>>(checklist);
  const [taskTitle, setTaskTitle] = useState("");
  const [taskAssignee, setTaskAssignee] = useState("");
  const [taskDue, setTaskDue] = useState("");

  const mine = myStaffId ? attendance.find((a) => a.staffId === myStaffId) : null;

  const run = (fn: () => Promise<{ ok: boolean; error?: string }>, msg: string) => {
    setError(null);
    setNotice(null);
    startTransition(async () => {
      const res = await fn();
      if (res.ok) {
        setNotice(msg);
        router.refresh();
      } else setError(res.error ?? "Failed. Please try again");
    });
  };

  return (
    <div className="mt-5 space-y-4">
      {error && (
        <p className="rounded-lg border border-[#ff4d4d]/30 bg-[#ff4d4d]/10 px-3.5 py-2.5 text-xs text-[#ff8a8a]">{error}</p>
      )}
      {notice && (
        <p className="rounded-lg border border-[#00e676]/25 bg-[#00e676]/10 px-3.5 py-2.5 text-xs text-[#7dffb8]">{notice}</p>
      )}

      <div className="grid gap-4 lg:grid-cols-3">
        {/* Staff attendance */}
        <div className="rounded-xl border border-white/[0.07] bg-[#0a0e13] p-5">
          <h2 className="font-accent text-[11px] font-bold tracking-[0.18em] text-white/60 uppercase">
            Staff attendance — aaj
          </h2>
          {myStaffId && (
            <div className="mt-3 flex gap-2">
              <Button
                size="sm"
                className="flex-1 bg-[#00e676] text-[#031018] hover:bg-[#33ff9a]"
                disabled={pending || !!mine?.inAt}
                onClick={() => run(() => staffSelfCheckInAction(), "Check-in ho gaya ✓")}
              >
                <LogIn className="h-3.5 w-3.5" /> Check in
              </Button>
              <Button
                size="sm"
                variant="secondary"
                className="flex-1"
                disabled={pending || !mine?.inAt || !!mine?.outAt}
                onClick={() => run(() => staffSelfCheckOutAction(), "Check-out ho gaya ✓")}
              >
                <LogOut className="h-3.5 w-3.5" /> Check out
              </Button>
            </div>
          )}
          <ul className="mt-4 space-y-2">
            {attendance.length === 0 ? (
              <li className="text-[12px] text-white/30">Koi staff nahi mila.</li>
            ) : (
              attendance.map((a) => (
                <li key={a.staffId} className="flex items-center justify-between rounded-lg border border-white/[0.06] px-3 py-2 text-[12px]">
                  <span className="font-medium text-white">{a.name}</span>
                  <span className="tabular-nums text-white/40">
                    {a.inAt ? `${formatTimeIST(a.inAt)}${a.outAt ? ` → ${formatTimeIST(a.outAt)}` : " · in"}` : "Absent"}
                  </span>
                </li>
              ))
            )}
          </ul>
        </div>

        {/* Daily checklist */}
        <div className="rounded-xl border border-white/[0.07] bg-[#0a0e13] p-5">
          <h2 className="flex items-center gap-2 font-accent text-[11px] font-bold tracking-[0.18em] text-white/60 uppercase">
            <ClipboardCheck className="h-4 w-4 text-[#0a8cff]" /> Daily checklist
          </h2>
          <div className="mt-4 space-y-2.5">
            {CHECKLIST_ITEMS.map((item) => (
              <label key={item.key} className="flex cursor-pointer items-center gap-2.5 rounded-lg border border-white/[0.06] px-3 py-2.5 text-[12px] text-white/65 transition hover:border-white/[0.14]">
                <input
                  type="checkbox"
                  checked={!!done[item.key]}
                  onChange={(e) => setDone((d) => ({ ...d, [item.key]: e.target.checked }))}
                  className="h-4 w-4 accent-[#00e676]"
                />
                <span className={cn(done[item.key] && "text-white/35 line-through")}>{item.label}</span>
              </label>
            ))}
          </div>
          <Button
            className="mt-4 w-full"
            disabled={pending}
            onClick={() => run(() => saveChecklistAction(done), "Checklist save ho gayi ✓")}
          >
            Save checklist
          </Button>
        </div>

        {/* Tasks */}
        <div className="rounded-xl border border-white/[0.07] bg-[#0a0e13] p-5">
          <h2 className="flex items-center gap-2 font-accent text-[11px] font-bold tracking-[0.18em] text-white/60 uppercase">
            <ListTodo className="h-4 w-4 text-[#0a8cff]" /> Tasks
          </h2>
          <div className="mt-4 space-y-2">
            <Input value={taskTitle} onChange={(e) => setTaskTitle(e.target.value)} placeholder="Task title (e.g. Treadmill repair)" />
            <div className="grid grid-cols-2 gap-2">
              <select value={taskAssignee} onChange={(e) => setTaskAssignee(e.target.value)} className={SELECT_CLASS} aria-label="Assignee">
                <option value="">Unassigned</option>
                {staffOptions.map((s) => (
                  <option key={s.id} value={s.id}>{s.name}</option>
                ))}
              </select>
              <Input type="date" value={taskDue} onChange={(e) => setTaskDue(e.target.value)} aria-label="Due date" />
            </div>
            <Button
              variant="secondary"
              className="w-full"
              disabled={pending || taskTitle.trim().length < 2}
              onClick={() =>
                run(
                  () =>
                    createTaskAction({
                      title: taskTitle,
                      assigneeId: taskAssignee || undefined,
                      dueDate: taskDue || undefined,
                    }),
                  "Task assign ho gaya ✓"
                )
              }
            >
              Assign task
            </Button>
          </div>

          <ul className="mt-4 space-y-1.5">
            {tasks.length === 0 ? (
              <li className="text-[12px] text-white/30">Koi task nahi.</li>
            ) : (
              tasks.map((t) => (
                <li key={t.id} className="flex items-center gap-2 rounded-lg border border-white/[0.06] px-3 py-2 text-[12px]">
                  <span className={cn("min-w-0 flex-1 truncate", t.status === "done" ? "text-white/30 line-through" : "text-white/75")}>
                    {t.title}
                    {t.assigneeName && <span className="text-white/35"> · {t.assigneeName}</span>}
                  </span>
                  {t.status !== "done" ? (
                    <button
                      type="button"
                      disabled={pending}
                      onClick={() => run(() => completeTaskAction(t.id), "Task complete ✓")}
                      className="inline-flex shrink-0 items-center gap-1 rounded-md border border-[#00e676]/30 px-2 py-1 text-[10px] font-semibold text-[#7dffb8] transition hover:bg-[#00e676]/10"
                    >
                      <CheckCircle2 className="h-3 w-3" /> Done
                    </button>
                  ) : (
                    <span className="text-[10px] font-semibold text-[#00e676]">Done</span>
                  )}
                </li>
              ))
            )}
          </ul>
          <div className="sr-only"><Label htmlFor="task-title">Task title</Label></div>
        </div>
      </div>
    </div>
  );
}
