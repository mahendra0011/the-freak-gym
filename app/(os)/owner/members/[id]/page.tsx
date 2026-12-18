import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  ArrowLeft,
  CalendarDays,
  Clock,
  CreditCard,
  Database,
  ExternalLink,
  FileText,
  Mail,
  MessageCircle,
  MessageSquareText,
  Phone,
  Receipt,
  ShieldAlert,
  ShoppingCart,
  UserRound,
  Wallet,
} from "lucide-react";
import { requirePermission } from "@/lib/auth/session";
import { isDbConfigured } from "@/lib/db/client";
import {
  getMember,
  getMemberAttendance,
  listMemberDocuments,
  listPlans,
} from "@/lib/os/members";
import { listMemberOptions } from "@/lib/os/attendance";
import { getCoaching } from "@/lib/os/coaching";
import { listCustomers, listSales } from "@/lib/os/store/pos";
import CoachingPanel from "@/components/os/members/CoachingPanel";
import { addDays, todayIST } from "@/lib/os/membership";
import { formatDateIST, formatINR } from "@/lib/os/format";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import MemberActions from "@/components/os/members/MemberActions";
import DeleteSubscriptionButton from "@/components/os/members/DeleteSubscriptionButton";
import MemberAccessCard from "@/components/os/members/MemberAccessCard";
import MemberDocForm from "@/components/os/members/MemberDocForm";
import DocVerifyButton from "@/components/os/members/DocVerifyButton";
import MemberNotesEditor from "@/components/os/members/MemberNotesEditor";
import DeleteMemberButton from "@/components/os/members/DeleteMemberButton";
import EditMemberModal from "@/components/os/members/EditMemberModal";
import MemberLoginPassword from "@/components/os/members/MemberLoginPassword";
import { decryptField } from "@/lib/os/field-crypto";

export const metadata: Metadata = { title: "Member Profile" };

const STATUS: Record<string, { label: string; className: string }> = {
  active: { label: "Active", className: "border-[#00e676]/25 bg-[#00e676]/10 text-[#7dffb8]" },
  expiring_soon: { label: "Expiring", className: "border-amber-400/25 bg-amber-400/10 text-amber-300" },
  expired: { label: "Expired", className: "border-[#ff4d4d]/25 bg-[#ff4d4d]/10 text-[#ff8a8a]" },
  frozen: { label: "Frozen", className: "border-[#0a8cff]/25 bg-[#0a8cff]/10 text-[#7cc4ff]" },
  trial: { label: "Trial", className: "border-purple-400/25 bg-purple-400/10 text-purple-300" },
};

function DbPending() {
  return (
    <div className="mx-auto flex max-w-3xl flex-col items-center justify-center rounded-xl border border-dashed border-white/[0.12] bg-white/[0.015] px-6 py-20 text-center">
      <Database className="h-7 w-7 text-white/25" />
      <p className="mt-3 font-display text-xl uppercase text-white/75">Database pending</p>
      <p className="mt-1.5 max-w-sm text-xs leading-relaxed text-white/35">
        DATABASE_URL is required for member profiles. After migration + seed, this page
        real data dikhayega.
      </p>
      <Link
        href="/owner/members"
        className="mt-5 rounded-lg border border-white/10 px-4 py-2 text-[11px] font-semibold text-white/60 transition hover:border-[#0a8cff]/40 hover:text-white"
      >
        Back to members
      </Link>
    </div>
  );
}

function Empty({ icon: Icon, title, hint }: { icon: typeof Clock; title: string; hint: string }) {
  return (
    <div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-white/[0.1] px-6 py-12 text-center">
      <Icon className="h-6 w-6 text-white/20" />
      <p className="mt-3 text-sm font-semibold text-white/55">{title}</p>
      <p className="mt-1 text-[11px] text-white/30">{hint}</p>
    </div>
  );
}

function Detail({
  icon: Icon,
  label,
  value,
}: {
  icon: typeof Clock;
  label: string;
  value: string;
}) {
  return (
    <div className="flex items-start gap-3 rounded-lg border border-white/[0.06] bg-white/[0.02] px-4 py-3">
      <Icon className="mt-0.5 h-4 w-4 shrink-0 text-[#0a8cff]" />
      <div className="min-w-0">
        <p className="text-[10px] font-semibold tracking-wide text-white/35 uppercase">
          {label}
        </p>
        <p className="mt-0.5 truncate text-[13px] text-white/80">{value}</p>
      </div>
    </div>
  );
}

export default async function MemberProfilePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const user = await requirePermission("members.view");
  const { id } = await params;

  if (!user.gymId || !isDbConfigured()) return <DbPending />;

  let member: Awaited<ReturnType<typeof getMember>> = null;
  let documents: Awaited<ReturnType<typeof listMemberDocuments>> = [];
  let visits: Awaited<ReturnType<typeof getMemberAttendance>> = [];
  let plans: Awaited<ReturnType<typeof listPlans>> = [];
  let memberOptions: Awaited<ReturnType<typeof listMemberOptions>> = [];
  let coaching: Awaited<ReturnType<typeof getCoaching>> | null = null;
  try {
    [member, documents, visits, plans, memberOptions, coaching] = await Promise.all([
      getMember(user.gymId, id),
      listMemberDocuments(user.gymId, id),
      getMemberAttendance(user.gymId, id),
      listPlans(user.gymId),
      listMemberOptions(user.gymId),
      getCoaching(user.gymId, id).catch(() => null),
    ]);
  } catch {
    return <DbPending />;
  }
  if (!member) notFound();

  // Store purchases linked to this member (optional data - never block were profile)
  let storeCustomer: Awaited<ReturnType<typeof listCustomers>>[number] | null = null;
  let storeSales: Awaited<ReturnType<typeof listSales>> = [];
  try {
    storeCustomer = (await listCustomers(user.gymId, { limit: 5000 })).find((c) => c.memberId === id) ?? null;
    if (storeCustomer) storeSales = await listSales(user.gymId, { customerId: storeCustomer.id, limit: 100 });
  } catch {
    /* store module optional */
  }

  const today = todayIST();
  const visited = new Set(
    visits.map(
      (v) =>
        new Intl.DateTimeFormat("en-CA", {
          timeZone: "Asia/Kolkata",
          year: "numeric",
          month: "2-digit",
          day: "2-digit",
        }).format(new Date(v.checkIn))
    )
  );
  const last35 = Array.from({ length: 35 }, (_, i) => addDays(today, -(34 - i)));

  const status = STATUS[member.status] ?? {
    label: member.status,
    className: "border-white/10 bg-white/[0.03] text-white/45",
  };
  const initials = member.name
    .split(" ")
    .map((p) => p[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();
  const emergency = (member.emergencyContactJson ?? {}) as Record<string, string | null>;
  const medical = (member.medicalFlagsJson ?? {}) as Record<string, string | null>;
  const custom = (member.customFieldsJson ?? {}) as Record<string, string>;
  const parqYes = Object.entries(custom)
    .filter(([k, v]) => k.startsWith("parq_") && v === "yes")
    .map(([k]) => k.replace("parq_", ""));
  const loginPassword = custom.appPasswordEnc ? decryptField(custom.appPasswordEnc) : null;
  const hiddenCustomKeys = ["trainingType", "training_type", "occupation", "address", "appPasswordEnc"];

  return (
    <div className="mx-auto max-w-5xl space-y-5">
      <Link
        href="/owner/members"
        className="inline-flex items-center gap-1 text-[11px] text-white/35 transition hover:text-white/70"
      >
        <ArrowLeft className="h-3 w-3" /> Members
      </Link>

      {/* Header */}
      <div className="flex flex-wrap items-center gap-4 rounded-xl border border-white/[0.07] bg-[#0a0e13] p-5">
        {member.photoUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={member.photoUrl}
            alt={member.name}
            className="h-14 w-14 shrink-0 rounded-full border border-[#0a8cff]/40 object-cover"
          />
        ) : (
          <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full border border-[#0a8cff]/30 bg-[#0a8cff]/10 font-display text-lg text-[#7cc4ff]">
            {initials}
          </span>
        )}
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="font-display text-2xl uppercase">{member.name}</h1>
            <span className={`rounded-md border px-2 py-0.5 text-[10px] font-semibold ${status.className}`}>
              {status.label}
            </span>
          </div>
          <p className="mt-0.5 text-[11px] text-white/35">
            {member.memberCode} · joined {formatDateIST(member.joinedOn)}
          </p>
          <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[12px] text-white/50">
            {member.phone && (
              <>
                <a href={`tel:${member.phone}`} className="inline-flex items-center gap-1.5 hover:text-white">
                  <Phone className="h-3 w-3 text-[#0a8cff]" /> +91 {member.phone}
                </a>
                <a
                  href={`https://wa.me/91${member.phone}?text=${encodeURIComponent(
                    `Hi ${member.name.split(" ")[0]}! Message from were FREAK GYM — your plan is ${member.subscriptions[0] ? `valid till ${formatDateIST(member.subscriptions[0].end)}` : "please call to confirm"}.`
                  )}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 text-[#7dffb8] hover:text-white"
                >
                  <MessageCircle className="h-3 w-3" /> WhatsApp
                </a>
                <a
                  href={`sms:+91${member.phone}`}
                  className="inline-flex items-center gap-1.5 hover:text-white"
                >
                  <MessageSquareText className="h-3 w-3 text-[#0a8cff]" /> SMS
                </a>
              </>
            )}
            {member.email && (
              <a href={`mailto:${member.email}`} className="inline-flex items-center gap-1.5 hover:text-white">
                <Mail className="h-3 w-3 text-[#0a8cff]" /> {member.email}
              </a>
            )}
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-2.5">
            <div className="rounded-lg border border-white/10 bg-white/[0.03] px-3 py-1.5">
              <p className="text-[10px] text-white/40">Current plan</p>
              <p className="text-[12px] font-semibold text-white">
                {member.subscriptions[0]?.planName ?? "No active plan"}
              </p>
            </div>
            <div className="rounded-lg border border-white/10 bg-white/[0.03] px-3 py-1.5">
              <p className="text-[10px] text-white/40">Expires</p>
              <p className="text-[12px] font-semibold text-white tabular-nums">
                {member.subscriptions[0]?.end ? formatDateIST(member.subscriptions[0].end) : "—"}
              </p>
            </div>
            <div className="rounded-lg border border-white/10 bg-white/[0.03] px-3 py-1.5">
              <p className="text-[10px] text-white/40">Due</p>
              <p
                className={`text-[12px] font-semibold tabular-nums ${
                  member.dueAmount > 0 ? "text-amber-300" : "text-emerald-400"
                }`}
              >
                {formatINR(member.dueAmount)}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <Link
                href={`/owner/members/${member.id}/card`}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#0a8cff]/35 bg-[#0a8cff]/10 px-3 text-[11px] font-semibold text-[#7cc4ff] transition hover:bg-[#0a8cff]/20"
              >
                <CreditCard className="h-3.5 w-3.5" /> Card
              </Link>
              <EditMemberModal
                member={{
                  id: member.id,
                  name: member.name,
                  phone: member.phone,
                  email: member.email,
                  gender: member.gender,
                  dob: member.dob,
                  source: member.source,
                  trainingType: custom.trainingType ?? custom.training_type ?? "General training",
                  occupation: custom.occupation ?? "",
                  address: custom.address ?? "",
                  emergencyName: emergency.name ?? "",
                  emergencyPhone: emergency.phone ?? "",
                  emergencyRelation: emergency.relation ?? "",
                  conditions: medical.conditions ?? "",
                  injuries: medical.injuries ?? "",
                }}
              />
            </div>
          </div>
        </div>

        <MemberActions
          memberId={member.id}
          status={member.status}
          subscriptions={member.subscriptions.map((s) => ({
            id: s.id,
            start: s.start,
            end: s.end,
            status: s.status,
          }))}
          plans={plans}
          memberOptions={memberOptions}
        />

        <div className="mt-4">
          <MemberAccessCard memberId={member.id} initialCard={member.cardNumber} hasPin={member.hasPin} />
        </div>
      </div>

      <Tabs defaultValue="overview">
        <TabsList className="flex w-full flex-wrap">
          <TabsTrigger value="overview">Overview</TabsTrigger>
          <TabsTrigger value="membership">Membership ({member.subscriptions.length})</TabsTrigger>
          <TabsTrigger value="attendance">Attendance</TabsTrigger>
          <TabsTrigger value="coaching">Diet &amp; Workout</TabsTrigger>
          <TabsTrigger value="documents">Documents ({documents.length})</TabsTrigger>
          <TabsTrigger value="store">Store ({storeSales.length})</TabsTrigger>
          <TabsTrigger value="timeline">Timeline</TabsTrigger>
        </TabsList>

        <TabsContent value="overview" className="mt-4 space-y-4">
          {loginPassword && <MemberLoginPassword password={loginPassword} />}
          <div className="grid gap-4 lg:grid-cols-3">
            <div className="grid gap-2.5 sm:grid-cols-2 lg:col-span-2">
              <Detail icon={UserRound} label="Gender" value={member.gender ?? "—"} />
              <Detail icon={CalendarDays} label="Date of birth" value={member.dob ? formatDateIST(member.dob) : "—"} />
              <Detail icon={UserRound} label="Training type" value={custom.trainingType ?? custom.training_type ?? "General training"} />
              <Detail icon={UserRound} label="Occupation" value={custom.occupation ?? "—"} />
              <Detail icon={UserRound} label="Address" value={custom.address ?? "—"} />
              <Detail icon={CalendarDays} label="Member since" value={formatDateIST(member.joinedOn)} />
              <Detail icon={Phone} label="Phone" value={member.phone ? `+91 ${member.phone}` : "—"} />
              <Detail icon={Mail} label="Email" value={member.email ?? "—"} />
              <Detail icon={CreditCard} label="Member ID" value={member.memberCode} />
              <Detail icon={UserRound} label="Lead source" value={member.source ? member.source : "Walk-in"} />
            </div>

            <div className="rounded-xl border border-white/[0.07] bg-[#0a0e13] p-5">
              <h2 className="font-accent text-[10px] font-bold tracking-[0.18em] text-[#0a8cff] uppercase">
                Batch
              </h2>
              <p className="mt-3 text-sm font-semibold text-white">
                {member.batchName ?? "Not assigned to a batch."}
              </p>
              <p className="mt-1 text-[11px] text-white/40">
                Assign or switch training batch from Members → Batches.
              </p>
            </div>
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            <div className="rounded-xl border border-white/[0.07] bg-[#0a0e13] p-5">
              <h2 className="font-accent text-[10px] font-bold tracking-[0.18em] text-[#0a8cff] uppercase">
                Emergency Contact
              </h2>
              <p className="mt-3 text-sm text-white/75">{emergency.name ?? "—"}</p>
              <p className="text-[12px] text-white/40">
                {emergency.phone ? `+91 ${emergency.phone}` : "No phone"}
                {emergency.relation ? ` · ${emergency.relation}` : ""}
              </p>
            </div>

            <div className="rounded-xl border border-white/[0.07] bg-[#0a0e13] p-5">
              <h2 className="flex items-center gap-1.5 font-accent text-[10px] font-bold tracking-[0.18em] text-amber-400 uppercase">
                <ShieldAlert className="h-3.5 w-3.5" /> Health Flags
              </h2>
              <p className="mt-3 text-[12px] text-white/60">
                Conditions: {medical.conditions ?? "None"}
              </p>
              <p className="mt-1 text-[12px] text-white/60">
                Injuries: {medical.injuries ?? "None"}
              </p>
              <p className="mt-1 text-[12px] text-white/60">
                PAR-Q flags: {parqYes.length ? parqYes.join(", ") : "All No"}
              </p>
            </div>
          </div>

          {Object.entries(custom).filter(([k]) => !k.startsWith("parq_") && !hiddenCustomKeys.includes(k))
            .length > 0 && (
            <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
              {Object.entries(custom)
                .filter(([k]) => !k.startsWith("parq_") && !hiddenCustomKeys.includes(k))
                .map(([k, v]) => (
                  <Detail key={k} icon={UserRound} label={k} value={v || "—"} />
                ))}
            </div>
          )}

          <MemberNotesEditor memberId={member.id} initialNotes={member.notes} />

          <div className="rounded-xl border border-os-danger/20 bg-os-danger/5 p-4">
            <h2 className="text-[11px] font-bold uppercase tracking-wider text-os-danger">Danger zone</h2>
            <p className="mb-3 mt-1 text-[11.5px] text-os-muted">
              Member to trash — data is never deleted; restore it anytime from the Members page.
            </p>
            <DeleteMemberButton memberId={member.id} memberName={member.name ?? "Member"} />
          </div>
        </TabsContent>

        <TabsContent value="membership" className="mt-4">
          {member.subscriptions.length === 0 ? (
            <Empty icon={CreditCard} title="No membership yet" hint="Assign a plan from Billing." />
          ) : (
            <ul className="space-y-2.5">
              {member.subscriptions.map((sub) => (
                <li
                  key={sub.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/[0.07] bg-[#0a0e13] px-5 py-4"
                >
                  <div>
                    <p className="text-[13px] font-semibold text-white">
                      {formatDateIST(sub.start)} → {formatDateIST(sub.end)}
                    </p>
                    <p className="mt-0.5 text-[10px] text-white/35 uppercase">{sub.status}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Link
                      href={`/owner/members/${member.id}/card`}
                      className="rounded-md border border-[#0a8cff]/30 bg-[#0a8cff]/10 px-2.5 py-1 text-[10px] font-semibold text-[#7cc4ff] transition hover:bg-[#0a8cff]/20"
                    >
                      Membership card
                    </Link>
                    <span className="rounded-md border border-white/10 px-2.5 py-1 text-[10px] text-white/45">
                      {sub.autoRenew ? "Auto-renew on" : "Manual renewal"}
                    </span>
                    <DeleteSubscriptionButton subscriptionId={sub.id} memberId={member.id} />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </TabsContent>

        <TabsContent value="attendance" className="mt-4 space-y-4">
          <div className="rounded-xl border border-white/[0.07] bg-[#0a0e13] p-5">
            <div className="flex items-center justify-between">
              <h3 className="font-accent text-[11px] font-bold tracking-[0.18em] text-white/60 uppercase">
                Last 35 days
              </h3>
              <span className="text-[11px] text-white/40 tabular-nums">
                Visited {last35.filter((d) => visited.has(d)).length} / 35 days
              </span>
            </div>
            <div className="mt-4 grid grid-cols-7 gap-1.5 sm:grid-cols-10 lg:grid-cols-12">
              {last35.map((d) => {
                const on = visited.has(d);
                const isToday = d === today;
                return (
                  <div
                    key={d}
                    title={`${formatDateIST(d)}${on ? " · visited" : ""}`}
                    className={`flex h-9 items-center justify-center rounded-lg border text-[10px] tabular-nums ${
                      on
                        ? "border-[#00e676]/35 bg-[#00e676]/15 font-bold text-[#7dffb8]"
                        : isToday
                          ? "border-[#0a8cff]/50 text-[#7cc4ff]"
                          : "border-white/[0.06] text-white/30"
                    }`}
                  >
                    {Number(d.slice(8))}
                  </div>
                );
              })}
            </div>
            <p className="mt-3 text-[10px] text-white/30">Green = was checked in. Today = blue outline.</p>
          </div>

          {visits.length === 0 ? (
            <Empty icon={CalendarDays} title="No visits yet" hint="History builds from gate-screen or manual check-ins." />
          ) : (
            <ul className="divide-y divide-white/[0.05] rounded-xl border border-white/[0.07] bg-[#0a0e13]">
              {visits.slice(0, 15).map((v, i) => (
                <li key={i} className="flex items-center justify-between px-5 py-2.5 text-[12px]">
                  <span className="text-white/70">{formatDateIST(v.date)}</span>
                  <span className="flex items-center gap-1.5 text-white/40 tabular-nums">
                    <Clock className="h-3 w-3 text-[#0a8cff]" />
                    {new Intl.DateTimeFormat("en-IN", { hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" }).format(new Date(v.checkIn))}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </TabsContent>

        <TabsContent value="coaching" className="mt-4">
          {coaching ? (
            <CoachingPanel memberId={member.id} coaching={coaching} />
          ) : (
            <Empty icon={FileText} title="Coaching data unavailable" hint="Diet/workout will appear here after member onboarding." />
          )}
        </TabsContent>

        <TabsContent value="documents" className="mt-4 space-y-4">
          <MemberDocForm memberId={member.id} />
          {documents.length === 0 ? (
            <Empty icon={FileText} title="No documents yet" hint="Add an ID proof / medical / agreement link above." />
          ) : (
            <ul className="divide-y divide-white/[0.05] overflow-hidden rounded-xl border border-white/[0.07] bg-[#0a0e13]">
              {documents.map((d) => (
                <li key={d.id} className="flex flex-wrap items-center gap-2 px-5 py-3 text-[12px]">
                  <FileText className="h-4 w-4 text-[#0a8cff]" />
                  <span className="font-medium text-white capitalize">{d.type}</span>
                  <span
                    className={`rounded border px-1.5 py-0.5 text-[9px] font-bold uppercase ${
                      d.verified
                        ? "border-[#00e676]/25 bg-[#00e676]/10 text-[#7dffb8]"
                        : "border-amber-400/25 bg-amber-400/10 text-amber-300"
                    }`}
                  >
                    {d.verified ? "Verified" : "Pending"}
                  </span>
                  <span className="ml-auto flex items-center gap-2">
                    <DocVerifyButton documentId={d.id} verified={d.verified} />
                    <a
                      href={d.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-[#7cc4ff] hover:text-white"
                    >
                      Open <ExternalLink className="h-3 w-3" />
                    </a>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </TabsContent>

        <TabsContent value="store" className="mt-4 space-y-4">
          {!storeCustomer ? (
            <div className="rounded-xl border border-white/[0.07] bg-[#0a0e13] p-5 text-[12px] text-white/40">
              This member has no store purchases yet. Create the first bill on the POS.
            </div>
          ) : (
            <>
              <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
                <Detail icon={Wallet} label="Store outstanding" value={formatINR(storeCustomer.outstanding)} />
                <Detail
                  icon={CreditCard}
                  label="Credit limit"
                  value={storeCustomer.creditLimit > 0 ? `${formatINR(storeCustomer.creditLimit)} · ${storeCustomer.creditDays}d` : "No credit"}
                />
                <Detail icon={ShoppingCart} label="Total spent" value={formatINR(storeCustomer.totalPurchases)} />
                <Detail icon={Receipt} label="Bills" value={String(storeCustomer.billCount)} />
              </div>
              <div className="rounded-xl border border-white/[0.07] bg-[#0a0e13] p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="font-accent text-[10px] font-bold tracking-[0.18em] text-[#0a8cff] uppercase">Store bills</h2>
                  <Link href={`/owner/store/customers/${storeCustomer.id}`} className="text-[11px] font-semibold text-[#0a8cff] hover:underline">
                    Customer ledger →
                  </Link>
                </div>
                {storeSales.length === 0 ? (
                  <p className="mt-3 text-[12px] text-white/40">any bill not.</p>
                ) : (
                  <div className="mt-3 overflow-x-auto">
                    <table className="w-full min-w-[520px] text-left text-[12px]">
                      <thead>
                        <tr className="border-b border-white/[0.07] text-[10px] tracking-[0.14em] text-white/30 uppercase">
                          <th className="py-2 font-semibold">Invoice</th>
                          <th className="py-2 font-semibold">Date</th>
                          <th className="py-2 text-right font-semibold">Total</th>
                          <th className="py-2 text-right font-semibold">Due</th>
                          <th className="py-2 font-semibold">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-white/[0.05]">
                        {storeSales.map((s) => (
                          <tr key={s.id}>
                            <td className="py-2">
                              <Link href={`/owner/store/sales/${s.id}`} className="font-medium text-white hover:text-[#7cc4ff]">
                                {s.invoiceNo}
                              </Link>
                            </td>
                            <td className="py-2 text-white/40">{formatDateIST(s.createdAt)}</td>
                            <td className="py-2 text-right tabular-nums text-white/70">{formatINR(s.total)}</td>
                            <td className="py-2 text-right tabular-nums text-[#ffb86b]">{s.due > 0.005 ? formatINR(s.due) : "—"}</td>
                            <td className="py-2 text-[11px] uppercase text-white/40">{s.status}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </>
          )}
        </TabsContent>

        <TabsContent value="timeline" className="mt-4">
          <ul className="space-y-3 border-l border-white/[0.08] pl-5">
            <li className="relative">
              <span className="absolute -left-[26px] top-1 h-2.5 w-2.5 rounded-full bg-[#0a8cff]" />
              <p className="text-[13px] text-white/75">Member joined</p>
              <p className="text-[10px] text-white/35">{formatDateIST(member.joinedOn)}</p>
            </li>
            {member.subscriptions.map((sub) => (
              <li key={sub.id} className="relative">
                <span className="absolute -left-[26px] top-1 h-2.5 w-2.5 rounded-full bg-[#00e676]" />
                <p className="text-[13px] text-white/75">Membership assigned</p>
                <p className="text-[10px] text-white/35">
                  {formatDateIST(sub.start)} → {formatDateIST(sub.end)}
                </p>
              </li>
            ))}
          </ul>
        </TabsContent>
      </Tabs>
    </div>
  );
}
