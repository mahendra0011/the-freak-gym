"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useForm, type Resolver } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { CalendarPlus, Clock, Plus, Users } from "lucide-react";
import { Dialog, DialogModalContent, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import PageHeader from "@/components/os/PageHeader";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { formatDateIST } from "@/lib/os/format";
import { todayIST } from "@/lib/os/membership";
import { bookClassAction, completePtSessionAction, createClassAction, createPtPackAction } from "@/app/actions/classes";
import type { ClassRow, PtPackRow } from "@/lib/os/classes";
import type { MemberOption } from "@/lib/os/attendance";
import { cn } from "@/lib/utils";

const SELECT_CLASS =
  "flex h-10 w-full rounded-lg border border-input bg-secondary/60 px-3.5 py-2 text-sm text-foreground transition-colors focus:border-primary focus:bg-secondary focus-visible:outline-none";

const classSchema = z.object({
  title: z.string().min(2, "Enter a name"),
  days: z.string().min(1, "Enter days"),
  time: z.string().min(1, "Enter time"),
  capacity: z.coerce.number().int().min(1).max(200),
  room: z.string().optional(),
  level: z.string().optional(),
});

export default function ClassesBoard({
  classes,
  ptPacks,
  memberOptions,
  demo = false,
  trainerOptions = [],
}: {
  classes: ClassRow[];
  ptPacks: PtPackRow[];
  memberOptions: MemberOption[];
  demo?: boolean;
  trainerOptions?: { id: string; name: string }[];
}) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [openKind, setOpenKind] = useState<"class" | "book" | "pt" | null>(null);
  const [bookingClass, setBookingClass] = useState<ClassRow | null>(null);
  const [pending, startTransition] = useTransition();

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<z.infer<typeof classSchema>>({
    resolver: zodResolver(classSchema) as unknown as Resolver<z.infer<typeof classSchema>>,
    defaultValues: { title: "", days: "Mon,Wed,Fri", time: "18:00", capacity: 20, room: "", level: "all" },
  });

  const [bookMember, setBookMember] = useState("");
  const [bookDate, setBookDate] = useState(todayIST());
  const [ptMember, setPtMember] = useState("");
  const [ptSessions, setPtSessions] = useState("10");
  const [ptExpiry, setPtExpiry] = useState("");
  const [ptTrainer, setPtTrainer] = useState("");

  const submitClass = async (data: z.infer<typeof classSchema>) => {
    setError(null);
    const res = await createClassAction(data);
    if (res.ok) {
      setOpenKind(null);
      reset();
      router.refresh();
    } else setError(res.error ?? "Class could not be saved");
  };

  const doBook = () => {
    if (!bookingClass || !bookMember) {
      setError("Select a member");
      return;
    }
    setError(null);
    setNotice(null);
    startTransition(async () => {
      const res = await bookClassAction({ classId: bookingClass.id, memberId: bookMember, date: bookDate });
      if (res.ok) {
        setNotice(`Booking ${res.status === "waitlist" ? "added to waitlist" : "confirmed"}`);
        setOpenKind(null);
        router.refresh();
      } else setError(res.error ?? "Booking failed");
    });
  };

  const doPt = () => {
    if (!ptMember) {
      setError("Select a member");
      return;
    }
    setError(null);
    startTransition(async () => {
      const res = await createPtPackAction({
        memberId: ptMember,
        sessionsTotal: Number(ptSessions),
        expiry: ptExpiry || undefined,
        trainerId: ptTrainer || null,
      });
      if (res.ok) {
        setOpenKind(null);
        router.refresh();
      } else setError(res.error ?? "PT pack could not be saved");
    });
  };

  return (
    <>
      <PageHeader
        eyebrow="Schedule"
        title="Classes / PT"
        subtitle="Batch-wise classes, booking/waitlist and PT packs."
        actions={
          <div className="flex gap-2">
            <Button variant="secondary" onClick={() => setOpenKind("pt")}>
              <Users className="h-4 w-4" /> PT pack
            </Button>
            <Button onClick={() => setOpenKind("class")}>
              <Plus className="h-4 w-4" /> Add class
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

      <div className="relative mt-5 overflow-hidden rounded-2xl border border-white/[0.08] bg-[#0a0e13]">
        <img
          src="/images/generated/group-class-banner.jpg"
          alt="Group training studio"
          className="h-32 w-full object-cover opacity-50 sm:h-40"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-[#05070a] via-[#05070a]/75 to-transparent" />
        <div className="absolute inset-0 flex flex-col justify-center px-5">
          <p className="text-[10px] font-bold tracking-[0.18em] text-[#7cc4ff] uppercase">
            Studio &amp; PT Floor
          </p>
          <p className="mt-1 text-base font-semibold text-white sm:text-lg">
            Group Batches &amp; Personal Training
          </p>
          <p className="mt-0.5 text-[11px] text-white/60">
            Manage HIIT, Yoga, Zumba schedules and active 1-on-1 PT session packs.
          </p>
        </div>
      </div>

      <div className="mt-5 grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        {classes.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-white/[0.12] bg-white/[0.015] px-6 py-14 text-center md:col-span-2 xl:col-span-3">
            <CalendarPlus className="h-6 w-6 text-white/20" />
            <p className="mt-3 text-sm font-semibold text-white/55">No classes yet</p>
            <p className="mt-1 text-[11px] text-white/30">Yoga, Zumba, HIIT — add your first class.</p>
          </div>
        ) : (
          classes.map((c) => {
            const full = c.bookedToday >= c.capacity;
            return (
              <div key={c.id} className="rounded-xl border border-white/[0.07] bg-[#0a0e13] p-5">
                <div className="flex items-start justify-between gap-2">
                  <h2 className="text-[19px] font-semibold tracking-[-0.02em]">{c.title}</h2>
                  <span className={cn("rounded-md border px-2 py-0.5 text-[10px] font-semibold", full ? "border-amber-400/25 bg-amber-400/10 text-amber-300" : "border-[#00e676]/25 bg-[#00e676]/10 text-[#7dffb8]")}>
                    {c.bookedToday}/{c.capacity} today
                  </span>
                </div>
                <div className="mt-2.5 flex items-center gap-2.5">
                  {c.trainerName && c.trainerName.toLowerCase().includes("anshul") ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src="/images/founder-portrait.webp"
                      alt={c.trainerName}
                      className="h-7 w-7 shrink-0 rounded-full border border-[#0a8cff]/40 object-cover"
                    />
                  ) : (
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-[#0a8cff]/30 bg-[#0a8cff]/10 text-[10px] font-bold text-[#7cc4ff]">
                      {(c.trainerName ?? "T").split(" ").map((p) => p[0]).slice(0, 2).join("").toUpperCase()}
                    </span>
                  )}
                  <p className="truncate text-[12px] text-white/55">
                    {c.trainerName ?? "No trainer assigned"} · {c.room ?? "Room —"}
                  </p>
                </div>
                <p className="mt-2 flex items-center gap-1.5 text-[12px] text-white/55">
                  <Clock className="h-3.5 w-3.5 text-[#0a8cff]" /> {c.days} · {c.time} · {c.level}
                </p>
                <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-white/[0.06]">
                  <div
                    className={cn("h-full rounded-full", full ? "bg-amber-400" : "bg-[#0a8cff]")}
                    style={{ width: `${Math.min(100, Math.round((c.bookedToday / Math.max(1, c.capacity)) * 100))}%` }}
                  />
                </div>
                <Button
                  variant="secondary"
                  size="sm"
                  className="mt-4 w-full"
                  onClick={() => {
                    setBookingClass(c);
                    setOpenKind("book");
                    setError(null);
                  }}
                >
                  Book member
                </Button>
              </div>
            );
          })
        )}
      </div>

      <div className="mt-5 overflow-hidden rounded-xl border border-white/[0.07] bg-[#0a0e13]">
        <div className="border-b border-white/[0.07] px-5 py-4">
          <h2 className="font-accent text-[11px] font-bold tracking-[0.18em] text-white/60 uppercase">
            PT packs — balance
          </h2>
        </div>
        {ptPacks.length === 0 ? (
          <p className="px-5 py-8 text-center text-[12px] text-white/30">No PT packs yet. Create one from "PT packs".</p>
        ) : (
          <ul className="divide-y divide-white/[0.05]">
            {ptPacks.map((p) => (
              <li key={p.id} className="flex flex-wrap items-center gap-2.5 px-5 py-3 text-[13px]">
                {p.trainerName && p.trainerName.toLowerCase().includes("anshul") ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src="/images/founder-portrait.webp"
                    alt={p.trainerName}
                    className="h-7 w-7 shrink-0 rounded-full border border-[#0a8cff]/40 object-cover"
                  />
                ) : (
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-white/10 bg-white/[0.04] text-[10px] font-bold text-white/60">
                    {(p.trainerName ?? "PT").split(" ").map((x) => x[0]).slice(0, 2).join("").toUpperCase()}
                  </span>
                )}
                <span className="font-medium text-white">{p.memberName}</span>
                <span className="text-white/40">{p.trainerName ?? "Trainer —"}</span>
                <span className="ml-auto rounded-md border border-white/10 px-2 py-0.5 text-[11px] text-white/55 tabular-nums">
                  {p.used}/{p.total} used · {p.balance} left
                </span>
                <span className="text-[11px] text-white/35 tabular-nums">{p.expiry ? formatDateIST(p.expiry) : "No expiry"}</span>
                <Button
                  size="sm"
                  variant="secondary"
                  disabled={pending || p.balance <= 0}
                  onClick={() => {
                    setError(null);
                    startTransition(async () => {
                      const res = await completePtSessionAction(p.id);
                      if (res.ok) router.refresh();
                      else setError(res.error ?? "Session could not be completed");
                    });
                  }}
                >
                  Session done
                </Button>
              </li>
            ))}
          </ul>
        )}
      </div>

      {demo && <p className="mt-3 text-[10px] text-white/30">Demo data · connect DATABASE_URL to see real classes.</p>}

      {/* Add class */}
      <Dialog open={openKind === "class"} onOpenChange={(o) => !o && setOpenKind(null)}>
        <DialogModalContent>
          <DialogTitle className="text-[19px] font-semibold tracking-[-0.02em]">New Class</DialogTitle>
          <form onSubmit={handleSubmit(submitClass)} className="mt-5 space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <Label htmlFor="cl-title">Title</Label>
                <Input id="cl-title" placeholder="HIIT Blast" {...register("title")} />
                {errors.title && <p className="mt-1 text-[11px] text-[#ff8a8a]">{errors.title.message}</p>}
              </div>
              <div>
                <Label htmlFor="cl-days">Days</Label>
                <Input id="cl-days" placeholder="Mon,Wed,Fri" {...register("days")} />
              </div>
              <div>
                <Label htmlFor="cl-time">Time</Label>
                <Input id="cl-time" placeholder="18:00" {...register("time")} />
              </div>
              <div>
                <Label htmlFor="cl-cap">Capacity</Label>
                <Input id="cl-cap" type="number" min={1} {...register("capacity", { valueAsNumber: true })} />
              </div>
              <div>
                <Label htmlFor="cl-room">Room</Label>
                <Input id="cl-room" placeholder="Studio A" {...register("room")} />
              </div>
              <div className="sm:col-span-2">
                <Label htmlFor="cl-level">Level</Label>
                <select id="cl-level" className={SELECT_CLASS} {...register("level")}>
                  <option value="all">All levels</option>
                  <option value="beginner">Beginner</option>
                  <option value="intermediate">Intermediate</option>
                </select>
              </div>
            </div>
            <Button type="submit" disabled={isSubmitting} className="w-full" size="lg">
              {isSubmitting ? "Saving…" : "Save class"}
            </Button>
          </form>
        </DialogModalContent>
      </Dialog>

      {/* Book */}
      <Dialog open={openKind === "book"} onOpenChange={(o) => !o && setOpenKind(null)}>
        <DialogModalContent>
          <DialogTitle className="text-[19px] font-semibold tracking-[-0.02em]">Book Member</DialogTitle>
          <p className="mt-1 text-xs text-white/40">{bookingClass?.title} · auto-waitlist when full.</p>
          <div className="mt-5 space-y-4">
            <div>
              <Label htmlFor="bk-member">Member</Label>
              <select id="bk-member" value={bookMember} onChange={(e) => setBookMember(e.target.value)} className={SELECT_CLASS}>
                <option value="">Select member</option>
                {memberOptions.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name} ({m.memberCode})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <Label htmlFor="bk-date">Date</Label>
              <Input id="bk-date" type="date" value={bookDate} onChange={(e) => setBookDate(e.target.value)} />
            </div>
            <Button onClick={doBook} disabled={pending} className="w-full" size="lg">
              {pending ? "Booking…" : "Book class"}
            </Button>
          </div>
        </DialogModalContent>
      </Dialog>

      {/* PT pack */}
      <Dialog open={openKind === "pt"} onOpenChange={(o) => !o && setOpenKind(null)}>
        <DialogModalContent>
          <DialogTitle className="text-[19px] font-semibold tracking-[-0.02em]">New PT Pack</DialogTitle>
          <div className="mt-5 space-y-4">
            <div>
              <Label htmlFor="pt-member">Member</Label>
              <select id="pt-member" value={ptMember} onChange={(e) => setPtMember(e.target.value)} className={SELECT_CLASS}>
                <option value="">Select member</option>
                {memberOptions.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name} ({m.memberCode})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <Label htmlFor="pt-trainer">Trainer (optional)</Label>
              <select id="pt-trainer" value={ptTrainer} onChange={(e) => setPtTrainer(e.target.value)} className={SELECT_CLASS}>
                <option value="">Unassigned</option>
                {trainerOptions.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <Label htmlFor="pt-sessions">Sessions</Label>
                <select id="pt-sessions" value={ptSessions} onChange={(e) => setPtSessions(e.target.value)} className={SELECT_CLASS}>
                  {[5, 10, 12, 20, 24, 30].map((n) => (
                    <option key={n} value={n}>{n} sessions</option>
                  ))}
                </select>
              </div>
              <div>
                <Label htmlFor="pt-expiry">Expiry (optional)</Label>
                <Input id="pt-expiry" type="date" value={ptExpiry} onChange={(e) => setPtExpiry(e.target.value)} />
              </div>
            </div>
            <Button onClick={doPt} disabled={pending} className="w-full" size="lg">
              {pending ? "Saving…" : "Create PT pack"}
            </Button>
          </div>
        </DialogModalContent>
      </Dialog>
    </>
  );
}
