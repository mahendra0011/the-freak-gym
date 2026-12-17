import Link from "next/link";
import { User, Phone, Mail, MapPin, LogOut, Shield, Edit, IndianRupee, CalendarClock, Layers } from "lucide-react";
import { requireUser } from "@/lib/auth/session";
import { logout } from "@/app/actions/auth";
import { isDbConfigured } from "@/lib/db/client";
import { getMemberIdByUserId, getMember } from "@/lib/os/members";
import { getGymSettings } from "@/lib/os/settings";
import { formatDateIST } from "@/lib/os/format";
import PreferencesPanel from "@/components/os/member/PreferencesPanel";
import ProfileEditPanel from "@/components/os/member/ProfileEditPanel";

const CARD =
  "rounded-xl border border-white/[0.07] bg-[#0a0e13] p-5 text-left";

export default async function ProfilePage() {
  const sessionUser = await requireUser();

  let memberName = sessionUser.name;
  let memberCode = "—";
  let joinedOn: string | null = null;
  let gymAddress: string | null = null;

  if (sessionUser.gymId && isDbConfigured()) {
    try {
      const [memberId, gym] = await Promise.all([
        getMemberIdByUserId(sessionUser.gymId, sessionUser.id),
        getGymSettings(sessionUser.gymId),
      ]);
      gymAddress = gym?.address ?? null;
      if (memberId) {
        const member = await getMember(sessionUser.gymId, memberId);
        if (member) {
          memberName = member.name;
          memberCode = member.memberCode;
          joinedOn = member.joinedOn;
        }
      }
    } catch {
      // fall back to session user below
    }
  }

  const user = {
    name: memberName,
    phone: sessionUser.phone ?? "",
    email: sessionUser.email ?? "",
    gender: sessionUser.gender ?? "",
    dob: sessionUser.dob ?? "",
    address: gymAddress ?? "—",
  };

  const units = (sessionUser.unitsJson ?? {}) as { weight?: string };
  const weightUnit: "kg" | "lb" = units.weight === "lb" ? "lb" : "kg";
  const language: "en" | "hi" | "hinglish" | "pa" | "mr" | "gu" | "ta" =
    sessionUser.language === "hi" ||
    sessionUser.language === "hinglish" ||
    sessionUser.language === "pa" ||
    sessionUser.language === "mr" ||
    sessionUser.language === "gu" ||
    sessionUser.language === "ta"
      ? sessionUser.language
      : "en";

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <h2 className="text-[19px] font-semibold tracking-[-0.02em] text-white">
        Profile
      </h2>

      <div className={CARD}>
        <div className="flex items-center gap-4 mb-5">
          <div className="h-14 w-14 rounded-full bg-[#0a8cff]/20 flex items-center justify-center text-[#0a8cff] font-bold text-2xl border border-[#0a8cff]/30">
            {user.name.split(" ").map((p) => p[0]).slice(0, 2).join("")}
          </div>
          <div>
            <h3 className="text-lg font-semibold text-white">{user.name}</h3>
            <p className="text-[11px] text-white/40">
              {memberCode !== "—" ? `${memberCode} · ` : ""}
              {joinedOn ? `Member since ${formatDateIST(joinedOn)}` : "Member"}
            </p>
          </div>
          <Link
            href="/member/membership"
            className="ml-auto inline-flex items-center gap-1.5 py-2 px-4 rounded-lg border border-[#0a8cff]/30 bg-[#0a8cff]/10 text-[#0a8cff] text-[11px] font-semibold transition hover:bg-[#0a8cff]/20"
          >
            <Edit className="h-3 w-3" /> View Membership
          </Link>
        </div>

        <div className="space-y-3">
          <div className="flex items-center gap-3 p-3 rounded-lg border border-white/[0.05] bg-white/[0.02]">
            <User className="h-4 w-4 text-white/40" />
            <div>
              <p className="text-[10px] font-bold text-white/30 uppercase tracking-wider">Name</p>
              <p className="text-white">{user.name}</p>
            </div>
          </div>
          <div className="flex items-center gap-3 p-3 rounded-lg border border-white/[0.05] bg-white/[0.02]">
            <Phone className="h-4 w-4 text-white/40" />
            <div>
              <p className="text-[10px] font-bold text-white/30 uppercase tracking-wider">Phone</p>
              <p className="text-white">{user.phone}</p>
            </div>
          </div>
          <div className="flex items-center gap-3 p-3 rounded-lg border border-white/[0.05] bg-white/[0.02]">
            <Mail className="h-4 w-4 text-white/40" />
            <div>
              <p className="text-[10px] font-bold text-white/30 uppercase tracking-wider">Email</p>
              <p className="text-white">{user.email}</p>
            </div>
          </div>
          <div className="flex items-center gap-3 p-3 rounded-lg border border-white/[0.05] bg-white/[0.02]">
            <MapPin className="h-4 w-4 text-white/40" />
            <div>
              <p className="text-[10px] font-bold text-white/30 uppercase tracking-wider">Gym address</p>
              <p className="text-white">{user.address}</p>
            </div>
          </div>
        </div>
      </div>

      <ProfileEditPanel
        initialName={user.name}
        initialPhone={user.phone}
        initialEmail={user.email}
      />

      <div className={CARD}>
        <h3 className="text-[12px] font-bold tracking-wider text-white/50 uppercase mb-4">
          Account
        </h3>
        <div className="space-y-2">
          <Link
            href="/member/membership"
            className="flex items-center gap-3 p-3 rounded-lg border border-white/[0.08] bg-white/[0.03] hover:bg-white/[0.06] transition"
          >
            <IndianRupee className="h-4 w-4 text-[#00e676]" />
            <span className="text-white">Membership & payments</span>
          </Link>
          <Link
            href="/member/attendance"
            className="flex items-center gap-3 p-3 rounded-lg border border-white/[0.08] bg-white/[0.03] hover:bg-white/[0.06] transition"
          >
            <CalendarClock className="h-4 w-4 text-[#7cc4ff]" />
            <span className="text-white">Attendance history</span>
          </Link>
          <Link
            href="/member/history"
            className="flex items-center gap-3 p-3 rounded-lg border border-white/[0.08] bg-white/[0.03] hover:bg-white/[0.06] transition"
          >
            <Layers className="h-4 w-4 text-[#7cc4ff]" />
            <span className="text-white">Payments & activity history</span>
          </Link>
          <Link
            href="#preferences"
            className="flex items-center gap-3 p-3 rounded-lg border border-white/[0.08] bg-white/[0.03] hover:bg-white/[0.06] transition"
          >
            <Shield className="h-4 w-4 text-[#7cc4ff]" />
            <span className="text-white">Preferences & privacy</span>
          </Link>
        </div>
      </div>

      <div id="preferences" className={CARD}>
        <h3 className="text-[12px] font-bold tracking-wider text-white/50 uppercase mb-4">
          Preferences & privacy
        </h3>
        <PreferencesPanel
          initialWeightUnit={weightUnit}
          initialLanguage={language}
        />
      </div>

      <div className={CARD}>
        <form action={logout} className="flex items-center gap-3 rounded-lg border border-[#ff4d4d]/20 bg-[#ff4d4d]/10 p-4">
          <LogOut className="h-4 w-4 text-[#ff8a8a]" />
          <div className="flex-1">
            <p className="font-medium text-white">Logout</p>
            <p className="text-[11px] text-[#ff8a8a]/70">End your session</p>
          </div>
          <button
            type="submit"
            className="rounded-lg border border-[#ff4d4d]/40 bg-[#ff4d4d]/15 px-3.5 py-2 text-[11px] font-semibold text-[#ff8a8a] transition hover:bg-[#ff4d4d]/25"
          >
            Logout
          </button>
        </form>
      </div>
    </div>
  );
}