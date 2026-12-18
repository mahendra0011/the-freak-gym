"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import QRCode from "qrcode";
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Copy,
  Download,
  Dumbbell,
  Loader2,
  LogIn,
  MessageSquarePlus,
  QrCode,
  Search,
  Upload,
  UserPlus,
} from "lucide-react";

type JoinPlanOption = {
  id: string;
  name: string;
  durationMonths: number;
  price: number;
  joiningFee: number;
  gstPercent: number;
  features: string[];
};

const INPUT_CLASS =
  "flex h-10 w-full rounded-xl border border-white/12 bg-white/[0.04] px-3.5 text-sm text-white placeholder:text-white/35 focus:border-[#0a8cff] focus:outline-none";

export default function QrOnboardingClient({
  initialMode = "landing",
  qrSource = "qr",
  gymName,
  gymAddress,
  upiId,
  upiQrUrl = "",
  plans,
}: {
  initialMode?: "landing" | "join" | "enquiry";
  qrSource?: string;
  gymName: string;
  gymAddress: string;
  upiId: string;
  upiQrUrl?: string;
  plans: JoinPlanOption[];
}) {
  const [mode, setMode] = useState<"landing" | "join" | "enquiry">(initialMode);
  const [joinStep, setJoinStep] = useState<1 | 2 | 3 | 4>(1);

  // Enquiry state
  const [eqName, setEqName] = useState("");
  const [eqPhone, setEqPhone] = useState("");
  const [eqEmail, setEqEmail] = useState("");
  const [eqInterest, setEqInterest] = useState("Gym Membership");
  const [eqTiming, setEqTiming] = useState("Morning");
  const [eqHeard, setEqHeard] = useState("QR Scan / Walk-in");
  const [eqMsg, setEqMsg] = useState("");
  const [eqBusy, setEqBusy] = useState(false);
  const [eqDone, setEqDone] = useState(false);
  const [eqError, setEqError] = useState<string | null>(null);

  // Join application state
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [photoDataUrl, setPhotoDataUrl] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [verifyToken, setVerifyToken] = useState("");
  const [verifiedFor, setVerifiedFor] = useState("");
  const [otpSentFor, setOtpSentFor] = useState("");
  const [joinOtp, setJoinOtp] = useState("");
  const [joinOtpBusy, setJoinOtpBusy] = useState(false);
  const [joinOtpError, setJoinOtpError] = useState<string | null>(null);
  const [joinOtpChannels, setJoinOtpChannels] = useState<{ email: boolean; sms: boolean; whatsapp: boolean } | null>(null);
  const [joinDevCode, setJoinDevCode] = useState<string | null>(null);
  const [dob, setDob] = useState("");
  const [gender, setGender] = useState<"male" | "female" | "other">("male");
  const [address, setAddress] = useState("");
  const [emergencyName, setEmergencyName] = useState("");
  const [emergencyPhone, setEmergencyPhone] = useState("");
  const [emergencyRelation, setEmergencyRelation] = useState("Father");
  const [bloodGroup, setBloodGroup] = useState("");
  const [goal, setGoal] = useState("Weight Loss & Fitness");
  const [medicalNotes, setMedicalNotes] = useState("");
  const [timing, setTiming] = useState("Morning (6–10 AM)");
  const [consent, setConsent] = useState(false);

  const [selectedPlanId, setSelectedPlanId] = useState(plans[0]?.id ?? "");
  const [startDate, setStartDate] = useState(() => new Date().toISOString().slice(0, 10));

  const [utr, setUtr] = useState("");
  const [paymentApp, setPaymentApp] = useState("GPay");
  const [paidAmount, setPaidAmount] = useState("");
  const [splitPay, setSplitPay] = useState(false);
  const [paidAmount2, setPaidAmount2] = useState("");
  const [paymentApp2, setPaymentApp2] = useState("Cash");
  const [utr2, setUtr2] = useState("");
  const [paidAt, setPaidAt] = useState(() => new Date().toISOString().slice(0, 10));
  const [proofDataUrl, setProofDataUrl] = useState("");
  const [qrPngUrl, setQrPngUrl] = useState("");

  const [joinBusy, setJoinBusy] = useState(false);
  const [joinError, setJoinError] = useState<string | null>(null);
  const [appNo, setAppNo] = useState("");

  const activePlan = plans.find((p) => p.id === selectedPlanId) ?? plans[0];
  const baseAmt = (activePlan?.price ?? 0) + (activePlan?.joiningFee ?? 0);
  const gstAmt = Math.round(baseAmt * ((activePlan?.gstPercent ?? 0) / 100));
  const totalPayable = baseAmt + gstAmt;

  useEffect(() => {
    if (totalPayable > 0) {
      setPaidAmount(String(totalPayable));
    }
  }, [totalPayable]);

  const totalPaidNow = (Number(paidAmount) || 0) + (splitPay ? Number(paidAmount2) || 0 : 0);
  const remainingDue = Math.max(0, totalPayable - totalPaidNow);

  const upiUri = `upi://pay?pa=${encodeURIComponent(upiId)}&pn=${encodeURIComponent(gymName)}&am=${totalPayable}&cu=INR&tn=${encodeURIComponent(activePlan?.name || "Gym Membership")}`;

  useEffect(() => {
    if (joinStep !== 3) return;
    QRCode.toDataURL(upiUri, { width: 320, margin: 2 })
      .then(setQrPngUrl)
      .catch(() => {});
  }, [joinStep, upiUri]);

  // Draft autosave: keeps form data safe across refresh / tab close (password is never stored).
  const DRAFT_KEY = "freak-gym-join-draft-v1";
  useEffect(() => {
    try {
      const raw = localStorage.getItem(DRAFT_KEY);
      if (!raw) return;
      const d = JSON.parse(raw) as Record<string, string>;
      if (typeof d.name === "string") setName(d.name);
      if (typeof d.phone === "string") setPhone(d.phone);
      if (typeof d.email === "string") setEmail(d.email);
      if (typeof d.dob === "string") setDob(d.dob);
      if (d.gender === "male" || d.gender === "female" || d.gender === "other") setGender(d.gender);
      if (typeof d.address === "string") setAddress(d.address);
      if (typeof d.emergencyName === "string") setEmergencyName(d.emergencyName);
      if (typeof d.emergencyPhone === "string") setEmergencyPhone(d.emergencyPhone);
      if (typeof d.emergencyRelation === "string") setEmergencyRelation(d.emergencyRelation);
      if (typeof d.bloodGroup === "string") setBloodGroup(d.bloodGroup);
      if (typeof d.goal === "string") setGoal(d.goal);
      if (typeof d.medicalNotes === "string") setMedicalNotes(d.medicalNotes);
      if (typeof d.timing === "string") setTiming(d.timing);
      if (typeof d.selectedPlanId === "string" && d.selectedPlanId) setSelectedPlanId(d.selectedPlanId);
      if (typeof d.startDate === "string" && d.startDate) setStartDate(d.startDate);
      if (typeof d.utr === "string") setUtr(d.utr);
      if (typeof d.paymentApp === "string") setPaymentApp(d.paymentApp);
      if (typeof d.paidAmount === "string") setPaidAmount(d.paidAmount);
      if (typeof d.paidAt === "string") setPaidAt(d.paidAt);
    } catch {
      /* ignore corrupt draft */
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const t = setTimeout(() => {
      try {
        localStorage.setItem(
          DRAFT_KEY,
          JSON.stringify({
            name, phone, email, dob, gender, address, emergencyName, emergencyPhone, emergencyRelation, bloodGroup,
            goal, medicalNotes, timing, selectedPlanId, startDate, utr, paymentApp, paidAmount, paidAt,
          })
        );
      } catch {
        /* storage full / disabled */
      }
    }, 400);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [name, phone, email, dob, gender, address, emergencyName, emergencyPhone, emergencyRelation, bloodGroup, goal, medicalNotes, timing, selectedPlanId, startDate, utr, paymentApp, paidAmount, paidAt]);

  const submitEnquiry = async (e: React.FormEvent) => {
    e.preventDefault();
    setEqError(null);
    setEqBusy(true);
    try {
      const res = await fetch("/api/lead", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: eqName.trim(),
          phone: eqPhone.replace(/\D/g, "").slice(-10),
          email: eqEmail.trim(),
          goal: eqInterest,
          timing: eqTiming,
          heardFrom: eqHeard,
          qrSource,
          message: eqMsg.trim(),
        }),
      });
      const json = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string; errors?: Record<string, string[]> };
      if (!res.ok || !json.ok) {
        const firstFieldError = json.errors ? Object.values(json.errors).flat()[0] : undefined;
        setEqError(json.error ?? firstFieldError ?? "Please check your name & 10-digit phone.");
      } else {
        setEqDone(true);
      }
    } catch {
      setEqError("Network error. Please try again.");
    } finally {
      setEqBusy(false);
    }
  };

  const handleProofUpload = (file: File) => {
    if (file.size > 4 * 1024 * 1024) {
      setJoinError("File must be under 4 MB.");
      return;
    }
    if (!file.type.startsWith("image/") && file.type !== "application/pdf") {
      setJoinError("Only an image (JPG/PNG) or PDF can be uploaded.");
      return;
    }
    setJoinError(null);
    const reader = new FileReader();
    reader.onload = () => setProofDataUrl(String(reader.result));
    reader.readAsDataURL(file);
  };

  const cleanPhone = phone.replace(/\D/g, "").slice(-10);
  const cleanEmail = email.trim().toLowerCase();
  const contactKey = `${cleanPhone}|${cleanEmail}`;
  const passwordRulesOk = password.length >= 8 && /[A-Z]/.test(password) && /\d/.test(password);

  const sendJoinOtp = async () => {
    setJoinOtpError(null);
    setJoinOtpBusy(true);
    try {
      const res = await fetch("/api/public/join/otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phone: cleanPhone, email: cleanEmail }),
      });
      const json = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
        channels?: { email: boolean; sms: boolean; whatsapp: boolean };
        devCode?: string;
      };
      if (!res.ok || !json.ok) {
        setJoinOtpError(json.error ?? "Could not send the OTP. Please try again.");
        return;
      }
      setOtpSentFor(contactKey);
      setJoinOtp("");
      setJoinOtpChannels(json.channels ?? null);
      setJoinDevCode(json.devCode ?? null);
    } catch {
      setJoinOtpError("Network error. Please try again.");
    } finally {
      setJoinOtpBusy(false);
    }
  };

  const verifyJoinOtp = async () => {
    setJoinOtpError(null);
    setJoinOtpBusy(true);
    try {
      const res = await fetch("/api/public/join/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phone: cleanPhone, code: joinOtp }),
      });
      const json = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string; verifyToken?: string };
      if (!res.ok || !json.ok || !json.verifyToken) {
        setJoinOtpError(json.error ?? "Incorrect OTP. Please try again.");
        return;
      }
      setVerifyToken(json.verifyToken);
      setVerifiedFor(contactKey);
      setJoinError(null);
      setJoinStep(2);
    } catch {
      setJoinOtpError("Network error. Please try again.");
    } finally {
      setJoinOtpBusy(false);
    }
  };

  const handleDetailsContinue = async () => {
    setJoinError(null);
    setJoinOtpError(null);
    if (
      !name.trim() ||
      !/^[6-9]\d{9}$/.test(cleanPhone) ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail) ||
      !dob ||
      !address.trim() ||
      !emergencyName.trim() ||
      !/^[6-9]\d{9}$/.test(emergencyPhone.replace(/\D/g, "").slice(-10)) ||
      !consent
    ) {
      setJoinError("Please fill all required (*) fields and accept consent.");
      return;
    }
    if (!passwordRulesOk) {
      setJoinError("Password must be at least 8 characters with one capital letter and one number.");
      return;
    }
    if (password !== confirmPassword) {
      setJoinError("Passwords do not match.");
      return;
    }
    if (verifyToken && verifiedFor === contactKey) {
      setJoinStep(2);
      return;
    }
    if (otpSentFor !== contactKey) {
      await sendJoinOtp();
      return;
    }
    // OTP was already sent to these contacts and is shown in the inline panel.
  };

  const submitJoinApplication = async (e: React.FormEvent) => {
    e.preventDefault();
    setJoinError(null);
    if (!verifyToken || verifiedFor !== contactKey) {
      setJoinError("Please verify your phone number with the OTP first.");
      setJoinStep(1);
      return;
    }
    setJoinBusy(true);
    try {
      const res = await fetch("/api/public/join", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          phone: cleanPhone,
          email: cleanEmail,
          password,
          verifyToken,
          dob,
          gender,
          address,
          emergencyName,
          emergencyPhone: emergencyPhone.replace(/\D/g, "").slice(-10),
          emergencyRelation,
          bloodGroup,
          goal,
          medicalNotes,
          timing,
          planId: activePlan?.id ?? "custom",
          planName: activePlan?.name ?? "Membership Plan",
          startDate,
          totalAmount: totalPayable,
          paidAmount: totalPaidNow,
          paidAt,
          utr: splitPay && utr2.trim() ? `${utr} | ${utr2.trim()}` : utr,
          paymentApp: [
            paymentApp,
            splitPay && (Number(paidAmount2) || 0) > 0 ? `+ ${paymentApp2} (₹${Number(paidAmount2)})` : null,
            remainingDue > 0 ? `Remaining ₹${remainingDue} Pay Later` : null,
          ]
            .filter(Boolean)
            .join(" · "),
          proofDataUrl: proofDataUrl || undefined,
          qrSource,
          consent,
        }),
      });
      const json = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string; appNo?: string };
      if (!res.ok || !json.ok) {
        setJoinError(json.error ?? "Submission failed. Please check all fields.");
      } else {
        try {
          localStorage.removeItem("freak-gym-join-draft-v1");
        } catch {
          /* ignore */
        }
        setAppNo(json.appNo ?? "APP-SUBMITTED");
        setJoinStep(4);
      }
    } catch {
      setJoinError("Network error. Please try again.");
    } finally {
      setJoinBusy(false);
    }
  };

  return (
    <main className="min-h-dvh bg-[#05070a] px-4 py-8 text-white">
      <div className="mx-auto max-w-3xl space-y-6">
        {/* Top Brand Bar */}
        <header className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/10 bg-[#0a0e13] px-5 py-4">
          <Link href="/" className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#0a8cff] font-display text-xl text-white">
              <Dumbbell className="h-5 w-5" />
            </span>
            <div>
              <h1 className="font-display text-lg tracking-wide text-white uppercase">{gymName}</h1>
              <p className="text-[11px] text-white/45">{gymAddress}</p>
            </div>
          </Link>
          <div className="flex w-full items-center gap-2 sm:w-auto">
            <Link
              href="/join/status"
              className="inline-flex h-9 flex-1 items-center justify-center gap-1.5 rounded-xl border border-white/12 bg-white/[0.04] px-3 text-xs font-medium text-white/80 hover:text-white sm:flex-none"
            >
              <Search className="h-3.5 w-3.5" /> Track Status
            </Link>
            <Link
              href="/auth"
              className="inline-flex h-9 flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#0a8cff] px-3.5 text-xs font-semibold text-white hover:bg-[#0a8cff]/90 sm:flex-none"
            >
              <LogIn className="h-3.5 w-3.5" /> Login
            </Link>
          </div>
        </header>

        {/* Mode Switcher */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <button
            type="button"
            onClick={() => setMode("join")}
            className={`flex items-center justify-between rounded-2xl border p-4 text-left transition ${
              mode === "join" || mode === "landing"
                ? "border-[#0a8cff] bg-[#0a8cff]/12"
                : "border-white/10 bg-[#0a0e13] hover:border-white/25"
            }`}
          >
            <div>
              <p className="text-sm font-bold text-white">Join Membership</p>
              <p className="mt-0.5 text-[11px] text-white/55">Select plan, pay UPI QR &amp; upload receipt</p>
            </div>
            <UserPlus className="h-5 w-5 shrink-0 text-[#7cc4ff]" />
          </button>
          <button
            type="button"
            onClick={() => setMode("enquiry")}
            className={`flex items-center justify-between rounded-2xl border p-4 text-left transition ${
              mode === "enquiry"
                ? "border-[#0a8cff] bg-[#0a8cff]/12"
                : "border-white/10 bg-[#0a0e13] hover:border-white/25"
            }`}
          >
            <div>
              <p className="text-sm font-bold text-white">Quick Enquiry</p>
              <p className="mt-0.5 text-[11px] text-white/55">30-sec callback / free trial visit</p>
            </div>
            <MessageSquarePlus className="h-5 w-5 shrink-0 text-[#00e676]" />
          </button>
        </div>

        {/* ENQUIRY FLOW */}
        {mode === "enquiry" && (
          <section className="rounded-2xl border border-white/10 bg-[#0a0e13] p-6">
            {eqDone ? (
              <div className="py-8 text-center">
                <CheckCircle2 className="mx-auto h-12 w-12 text-[#00e676]" />
                <h2 className="mt-3 text-xl font-bold text-white">Enquiry Submitted!</h2>
                <p className="mt-1.5 text-sm text-white/60">
                  Our team will contact you shortly. You can also join directly with Join Membership!
                </p>
                <div className="mt-5 flex justify-center gap-3">
                  <button
                    type="button"
                    onClick={() => setMode("join")}
                    className="rounded-xl bg-[#0a8cff] px-5 py-2.5 text-xs font-semibold text-white"
                  >
                    Join Membership Now
                  </button>
                  <button
                    type="button"
                    onClick={() => { setEqDone(false); setEqName(""); setEqPhone(""); setEqMsg(""); }}
                    className="rounded-xl border border-white/15 px-4 py-2.5 text-xs text-white/75"
                  >
                    Submit another
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={submitEnquiry} className="space-y-4">
                <div>
                  <h2 className="text-lg font-bold text-white">Gym Enquiry Form</h2>
                  <p className="text-xs text-white/50">Short form — no login required.</p>
                </div>
                <div className="grid gap-3.5 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs text-white/70">Full name *</label>
                    <input className={INPUT_CLASS} required placeholder="Your full name" value={eqName} onChange={(e) => setEqName(e.target.value)} />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs text-white/70">Phone *</label>
                    <input className={INPUT_CLASS} required maxLength={10} inputMode="numeric" pattern="[6-9][0-9]{9}" title="10-digit Indian mobile number (starts with 6-9)" placeholder="9876543210" value={eqPhone} onChange={(e) => setEqPhone(e.target.value)} />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs text-white/70">Email (optional)</label>
                    <input className={INPUT_CLASS} type="email" placeholder="you@example.com" value={eqEmail} onChange={(e) => setEqEmail(e.target.value)} />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs text-white/70">Interested in *</label>
                    <select className={INPUT_CLASS} value={eqInterest} onChange={(e) => setEqInterest(e.target.value)}>
                      <option value="Gym Membership">Gym Membership</option>
                      <option value="Personal Training">Personal Training</option>
                      <option value="Weight Loss Program">Weight Loss Program</option>
                      <option value="Muscle Gain / Strength">Muscle Gain / Strength</option>
                      <option value="1-Day Trial">1-Day Trial</option>
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block text-xs text-white/70">Preferred timing</label>
                    <select className={INPUT_CLASS} value={eqTiming} onChange={(e) => setEqTiming(e.target.value)}>
                      <option value="Morning">Morning (6 AM – 11 AM)</option>
                      <option value="Evening">Evening (4 PM – 10 PM)</option>
                      <option value="Afternoon">Afternoon</option>
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block text-xs text-white/70">How did you hear about us?</label>
                    <select className={INPUT_CLASS} value={eqHeard} onChange={(e) => setEqHeard(e.target.value)}>
                      <option value="QR Scan / Walk-in">QR Scan / Walk-in</option>
                      <option value="Instagram">Instagram</option>
                      <option value="Friend / Referral">Friend / Referral</option>
                      <option value="Google">Google Maps</option>
                    </select>
                  </div>
                  <div className="sm:col-span-2 flex flex-wrap items-center gap-3 rounded-xl border border-white/10 bg-white/[0.02] p-3">
                    {photoDataUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={photoDataUrl} alt="Member photo" className="h-12 w-12 rounded-full border border-white/20 object-cover" />
                    ) : null}
                    <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-white/15 bg-white/[0.05] px-3 py-1.5 text-xs font-semibold text-white hover:border-[#0a8cff]/50">
                      <Upload className="h-3.5 w-3.5 text-[#7cc4ff]" />
                      {photoDataUrl ? "Change Photo" : "Upload / Camera Selfie"}
                      <input
                        type="file"
                        accept="image/*"
                        capture="user"
                        className="hidden"
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          if (!f) return;
                          const r = new FileReader();
                          r.onload = () => setPhotoDataUrl(String(r.result ?? ""));
                          r.readAsDataURL(f);
                        }}
                      />
                    </label>
                    <span className="text-[11px] text-white/45">Optional — gallery upload ya camera selfie</span>
                  </div>
                  <div>
                    <label className="mb-1 block text-xs text-white/70">Message (optional)</label>
                    <textarea
                      rows={2}
                      className="w-full rounded-xl border border-white/12 bg-white/[0.04] p-3 text-sm text-white placeholder:text-white/35 focus:border-[#0a8cff] focus:outline-none"
                      placeholder="Any questions or fitness goals…"
                      value={eqMsg}
                      onChange={(e) => setEqMsg(e.target.value)}
                    />
                  </div>
                </div>
                {eqError && <p className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">{eqError}</p>}
                <button
                  type="submit"
                  disabled={eqBusy}
                  className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#00e676] text-sm font-bold text-[#031018] disabled:opacity-50"
                >
                  {eqBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                  Submit Enquiry
                </button>
              </form>
            )}
          </section>
        )}

        {/* JOIN MEMBERSHIP FLOW */}
        {(mode === "join" || mode === "landing") && (
          <section className="rounded-2xl border border-white/10 bg-[#0a0e13] p-6">
            {/* Step Progress */}
            <div className="mb-5 flex items-center justify-between border-b border-white/10 pb-3 text-xs">
              <span className={joinStep === 1 ? "font-bold text-[#7cc4ff]" : "text-white/45"}>1. Personal Details</span>
              <span className={joinStep === 2 ? "font-bold text-[#7cc4ff]" : "text-white/45"}>2. Select Plan</span>
              <span className={joinStep === 3 ? "font-bold text-[#7cc4ff]" : "text-white/45"}>3. UPI Payment &amp; Proof</span>
              <span className={joinStep === 4 ? "font-bold text-[#00e676]" : "text-white/45"}>4. Done</span>
            </div>

            {joinStep === 1 && (
              <div className="space-y-4">
                <h2 className="text-base font-bold text-white">Step 1: Personal, Emergency &amp; Health Details</h2>
                <div className="grid gap-3.5 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs text-white/70">Full name *</label>
                    <input className={INPUT_CLASS} value={name} onChange={(e) => setName(e.target.value)} placeholder="Member full name" />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs text-white/70">Phone (unique) *</label>
                    <input className={INPUT_CLASS} maxLength={10} inputMode="numeric" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="9876543210" />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs text-white/70">Email *</label>
                    <input className={INPUT_CLASS} type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="member@gmail.com" />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs text-white/70">Create password *</label>
                    <input
                      className={INPUT_CLASS}
                      type={showPassword ? "text" : "password"}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Min 8 chars, 1 capital, 1 number"
                      autoComplete="new-password"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs text-white/70">Confirm password *</label>
                    <input
                      className={INPUT_CLASS}
                      type={showPassword ? "text" : "password"}
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Re-enter password"
                      autoComplete="new-password"
                    />
                  </div>
                  <label className="flex items-center gap-2 text-[11px] text-white/55">
                    <input type="checkbox" checked={showPassword} onChange={(e) => setShowPassword(e.target.checked)} className="h-3.5 w-3.5 accent-[#0a8cff]" />
                    Show password
                  </label>
                  <div>
                    <label className="mb-1 block text-xs text-white/70">Date of birth *</label>
                    <input className={INPUT_CLASS} type="date" value={dob} onChange={(e) => setDob(e.target.value)} />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs text-white/70">Gender *</label>
                    <select className={INPUT_CLASS} value={gender} onChange={(e) => setGender(e.target.value as "male" | "female" | "other")}>
                      <option value="male">Male</option>
                      <option value="female">Female</option>
                      <option value="other">Other</option>
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block text-xs text-white/70">Blood group (optional)</label>
                    <select className={INPUT_CLASS} value={bloodGroup} onChange={(e) => setBloodGroup(e.target.value)}>
                      <option value="">Select</option>
                      {["A+", "A-", "B+", "B-", "O+", "O-", "AB+", "AB-"].map((bg) => (
                        <option key={bg} value={bg}>{bg}</option>
                      ))}
                    </select>
                  </div>
                  <div className="sm:col-span-2">
                    <label className="mb-1 block text-xs text-white/70">Address *</label>
                    <input className={INPUT_CLASS} value={address} onChange={(e) => setAddress(e.target.value)} placeholder="Area, City" />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs text-white/70">Emergency contact name *</label>
                    <input className={INPUT_CLASS} value={emergencyName} onChange={(e) => setEmergencyName(e.target.value)} placeholder="Contact person" />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs text-white/70">Emergency contact phone *</label>
                    <input className={INPUT_CLASS} maxLength={10} inputMode="numeric" value={emergencyPhone} onChange={(e) => setEmergencyPhone(e.target.value)} placeholder="9876543210" />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs text-white/70">Relation</label>
                    <input className={INPUT_CLASS} value={emergencyRelation} onChange={(e) => setEmergencyRelation(e.target.value)} placeholder="Father / Spouse" />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs text-white/70">Fitness goal *</label>
                    <select className={INPUT_CLASS} value={goal} onChange={(e) => setGoal(e.target.value)}>
                      <option value="Weight Loss & Fitness">Weight Loss &amp; Fitness</option>
                      <option value="Muscle Gain & Strength">Muscle Gain &amp; Strength</option>
                      <option value="General Training">General Training</option>
                      <option value="Personal Training">Personal Training</option>
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block text-xs text-white/70">Preferred timing</label>
                    <input className={INPUT_CLASS} value={timing} onChange={(e) => setTiming(e.target.value)} />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs text-white/70">Medical / injuries (if any)</label>
                    <input className={INPUT_CLASS} value={medicalNotes} onChange={(e) => setMedicalNotes(e.target.value)} placeholder="Optional" />
                  </div>
                </div>
                <label className="flex items-start gap-2.5 rounded-xl border border-white/10 bg-white/[0.02] p-3 text-xs text-white/65">
                  <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} className="mt-0.5 h-4 w-4 accent-[#0a8cff]" />
                  <span>I declare I am physically fit to train and agree to {gymName} terms &amp; health disclaimer.</span>
                </label>
                {otpSentFor === contactKey && verifiedFor !== contactKey && (
                  <div className="space-y-3 rounded-xl border border-[#0a8cff]/35 bg-[#0a8cff]/10 p-4">
                    <div>
                      <p className="text-sm font-bold text-white">Verify your phone number</p>
                      <p className="mt-1 text-[11.5px] text-white/60">
                        We sent a 6-digit OTP to your phone and email
                        {joinOtpChannels
                          ? ` (${[
                              joinOtpChannels.whatsapp ? "WhatsApp" : null,
                              joinOtpChannels.sms ? "SMS" : null,
                              joinOtpChannels.email ? "Email" : null,
                            ]
                              .filter(Boolean)
                              .join(", ") || "configured channels"})`
                          : ""}
                        . Enter it below to continue.
                      </p>
                    </div>
                    <div className="flex gap-2">
                      <input
                        className={INPUT_CLASS}
                        inputMode="numeric"
                        maxLength={6}
                        placeholder="6-digit OTP"
                        value={joinOtp}
                        onChange={(e) => setJoinOtp(e.target.value.replace(/\D/g, "").slice(0, 6))}
                      />
                      <button
                        type="button"
                        disabled={joinOtpBusy || joinOtp.length !== 6}
                        onClick={verifyJoinOtp}
                        className="inline-flex h-10 shrink-0 items-center justify-center gap-1.5 rounded-xl bg-[#00e676] px-4 text-xs font-bold text-[#031018] disabled:opacity-50"
                      >
                        {joinOtpBusy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
                        Verify &amp; Continue
                      </button>
                    </div>
                    {joinDevCode && (
                      <p className="text-[11px] text-white/45">
                        Dev mode · OTP: <span className="font-semibold text-[#00e676]">{joinDevCode}</span>
                      </p>
                    )}
                    {joinOtpError && (
                      <p className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">{joinOtpError}</p>
                    )}
                    <button
                      type="button"
                      disabled={joinOtpBusy}
                      onClick={sendJoinOtp}
                      className="text-[11px] font-semibold text-[#7cc4ff] hover:underline disabled:opacity-50"
                    >
                      Resend OTP
                    </button>
                  </div>
                )}
                {joinError && <p className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">{joinError}</p>}
                {!(otpSentFor === contactKey && verifiedFor !== contactKey) && (
                  <button
                    type="button"
                    disabled={joinOtpBusy}
                    onClick={handleDetailsContinue}
                    className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#0a8cff] text-sm font-bold text-white disabled:opacity-50"
                  >
                    {joinOtpBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                    Save, Verify &amp; Select Plan <ArrowRight className="h-4 w-4" />
                  </button>
                )}
              </div>
            )}

            {joinStep === 2 && (
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="text-base font-bold text-white">Step 2: Choose Membership Plan</h2>
                  <button type="button" onClick={() => setJoinStep(1)} className="inline-flex items-center gap-1 text-xs text-white/60 hover:text-white">
                    <ArrowLeft className="h-3.5 w-3.5" /> Back
                  </button>
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  {plans.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => {
                        setSelectedPlanId(p.id);
                        const b = p.price + p.joiningFee;
                        setPaidAmount(String(b + Math.round(b * (p.gstPercent / 100))));
                      }}
                      className={`rounded-xl border p-4 text-left transition ${
                        selectedPlanId === p.id
                          ? "border-[#0a8cff] bg-[#0a8cff]/15"
                          : "border-white/10 bg-white/[0.02] hover:border-white/25"
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <p className="text-sm font-bold text-white">{p.name}</p>
                        <span className="text-xs font-semibold text-[#7cc4ff]">{p.durationMonths} mo</span>
                      </div>
                      <p className="mt-1 text-lg font-bold text-white tabular-nums">₹{p.price.toLocaleString("en-IN")}</p>
                      {p.joiningFee > 0 && <p className="text-[11px] text-white/50">+ ₹{p.joiningFee} admission fee</p>}
                    </button>
                  ))}
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs text-white/70">Start date</label>
                    <input className={INPUT_CLASS} type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} />
                  </div>
                  <div className="rounded-xl border border-white/10 bg-white/[0.03] px-4 py-2.5">
                    <p className="text-[11px] text-white/50">Total payable (incl. fees &amp; GST)</p>
                    <p className="text-xl font-bold text-[#00e676] tabular-nums">₹{totalPayable.toLocaleString("en-IN")}</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setJoinStep(3)}
                  className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#0a8cff] text-sm font-bold text-white"
                >
                  Continue to UPI Payment <ArrowRight className="h-4 w-4" />
                </button>
              </div>
            )}

            {joinStep === 3 && (
              <form onSubmit={submitJoinApplication} className="space-y-5">
                <div className="flex items-center justify-between">
                  <h2 className="text-base font-bold text-white">Step 3: UPI Payment &amp; Receipt Upload</h2>
                  <button type="button" onClick={() => setJoinStep(2)} className="inline-flex items-center gap-1 text-xs text-white/60 hover:text-white">
                    <ArrowLeft className="h-3.5 w-3.5" /> Change Plan
                  </button>
                </div>

                <div className="grid gap-4 rounded-xl border border-[#0a8cff]/30 bg-[#0a8cff]/8 p-4 sm:grid-cols-[200px_1fr]">
                  <div className="flex flex-col items-center justify-center rounded-xl bg-white p-2.5">
                    {upiQrUrl || qrPngUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={upiQrUrl || qrPngUrl} alt="Gym UPI QR" className="h-44 w-44 object-contain" />
                    ) : (
                      <QrCode className="h-24 w-24 text-slate-800" />
                    )}
                  </div>
                  <div className="space-y-2.5 text-xs">
                    <p className="text-[11px] uppercase tracking-wider text-[#7cc4ff] font-semibold">Pay ₹{totalPayable.toLocaleString("en-IN")} via UPI</p>
                    <p className="text-2xl font-bold text-white tabular-nums">₹{totalPayable.toLocaleString("en-IN")}</p>
                    <div className="flex items-center gap-2">
                      <code className="rounded bg-black/40 px-2.5 py-1 text-xs text-white">{upiId}</code>
                      <button
                        type="button"
                        onClick={() => navigator.clipboard?.writeText(upiId)}
                        className="inline-flex items-center gap-1 rounded-lg border border-white/15 px-2.5 py-1 text-[11px] text-white/80 hover:text-white"
                      >
                        <Copy className="h-3 w-3" /> Copy UPI
                      </button>
                    </div>
                    <div className="flex flex-wrap gap-2 pt-1">
                      {(upiQrUrl || qrPngUrl) && (
                        <a
                          href={upiQrUrl || qrPngUrl}
                          download={`${gymName.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-upi-qr.jpg`}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-white/20 bg-white/[0.06] px-3 py-1.5 text-xs font-semibold text-white"
                        >
                          <Download className="h-3.5 w-3.5" /> Download QR
                        </a>
                      )}
                      <a
                        href={upiUri}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-[#00e676] px-3 py-1.5 text-xs font-bold text-[#031018]"
                      >
                        Pay with UPI App
                      </a>
                    </div>
                    <p className="text-[11px] text-white/55">1. Scan/download QR → 2. Pay amount → 3. Upload screenshot &amp; UTR below.</p>
                  </div>
                </div>

                <div className="grid gap-3.5 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs text-white/70">UTR / Transaction ID *</label>
                    <input className={INPUT_CLASS} required placeholder="12-digit UTR number" value={utr} onChange={(e) => setUtr(e.target.value)} />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs text-white/70">Amount paid (₹) *</label>
                    <input className={INPUT_CLASS} type="number" required value={paidAmount} onChange={(e) => setPaidAmount(e.target.value)} />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs text-white/70">Payment date *</label>
                    <input className={INPUT_CLASS} type="date" required value={paidAt} max={new Date().toISOString().slice(0, 10)} onChange={(e) => setPaidAt(e.target.value)} />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs text-white/70">Payment App</label>
                    <select className={INPUT_CLASS} value={paymentApp} onChange={(e) => setPaymentApp(e.target.value)}>
                      <option value="GPay">Google Pay</option>
                      <option value="PhonePe">PhonePe</option>
                      <option value="Paytm">Paytm</option>
                      <option value="BHIM / Bank UPI">BHIM / Bank UPI</option>
                      <option value="Cash">Cash (at Gym Counter)</option>
                    </select>
                  </div>
                  <div className="sm:col-span-2 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2 text-xs">
                    <div>
                      <span className="text-white/60">Total Paid: </span>
                      <strong className="text-emerald-400">₹{totalPaidNow.toLocaleString("en-IN")}</strong>
                      {remainingDue > 0 && (
                        <span className="ml-3 text-amber-300">
                          Remaining Due: <strong>₹{remainingDue.toLocaleString("en-IN")}</strong>
                        </span>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => setSplitPay((v) => !v)}
                      className="text-[11px] font-semibold text-[#7cc4ff] hover:underline"
                    >
                      {splitPay ? "− Remove 2nd Payment" : "+ Add 2nd Payment (Split / Cash)"}
                    </button>
                  </div>
                  {splitPay && (
                    <div className="sm:col-span-2 grid gap-3 rounded-xl border border-white/10 bg-white/[0.02] p-3 sm:grid-cols-3">
                      <div>
                        <label className="mb-1 block text-xs text-white/70">2nd Amount (₹)</label>
                        <input
                          className={INPUT_CLASS}
                          type="number"
                          min={0}
                          value={paidAmount2}
                          onChange={(e) => setPaidAmount2(e.target.value)}
                          placeholder={String(remainingDue || 0)}
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-xs text-white/70">2nd Payment Mode</label>
                        <select className={INPUT_CLASS} value={paymentApp2} onChange={(e) => setPaymentApp2(e.target.value)}>
                          <option value="Cash">Cash</option>
                          <option value="GPay">Google Pay</option>
                          <option value="PhonePe">PhonePe</option>
                          <option value="Paytm">Paytm</option>
                          <option value="BHIM / Bank UPI">BHIM / Bank UPI</option>
                        </select>
                      </div>
                      <div>
                        <label className="mb-1 block text-xs text-white/70">2nd UTR (if UPI)</label>
                        <input
                          className={INPUT_CLASS}
                          value={utr2}
                          onChange={(e) => setUtr2(e.target.value)}
                          placeholder="Optional for Cash"
                        />
                      </div>
                    </div>
                  )}
                  <div>
                    <label className="mb-1 block text-xs text-white/70">Upload Receipt / Screenshot *</label>
                    <label className="flex h-10 cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-[#0a8cff]/50 bg-[#0a8cff]/10 px-3 text-xs font-semibold text-[#7cc4ff]">
                      <Upload className="h-3.5 w-3.5" />
                      {proofDataUrl
                        ? proofDataUrl.startsWith("data:application/pdf")
                          ? "PDF attached ✓"
                          : "Screenshot attached ✓"
                        : "Upload Screenshot / PDF (JPG/PNG/PDF)"}
                      <input
                        type="file"
                        accept="image/*,application/pdf"
                        className="hidden"
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          if (f) handleProofUpload(f);
                        }}
                      />
                    </label>
                  </div>
                </div>

                {joinError && <p className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">{joinError}</p>}

                <button
                  type="submit"
                  disabled={joinBusy}
                  className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#00e676] text-sm font-bold text-[#031018] disabled:opacity-50"
                >
                  {joinBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                  Submit Application for Approval
                </button>
              </form>
            )}

            {joinStep === 4 && (
              <div className="py-8 text-center space-y-3">
                <CheckCircle2 className="mx-auto h-12 w-12 text-[#00e676]" />
                <h2 className="text-xl font-bold text-white">Application Submitted!</h2>
                <p className="text-sm text-white/65">
                  Application ID: <strong className="font-mono text-[#7cc4ff]">{appNo}</strong>
                </p>
                <p className="mx-auto max-w-md text-xs text-white/55">
                  Your application and payment proof have been submitted. After admin verification &amp; approval,
                  your login password will be sent on the channel(s) chosen by the gym (WhatsApp, SMS or Email).
                </p>
                <div className="pt-3 flex flex-wrap justify-center gap-3">
                  <Link
                    href={`/join/status?q=${encodeURIComponent(appNo)}`}
                    className="rounded-xl bg-[#0a8cff] px-5 py-2.5 text-xs font-bold text-white"
                  >
                    Track Application Status
                  </Link>
                  <Link href="/" className="rounded-xl border border-white/15 px-4 py-2.5 text-xs text-white/75">
                    Back to Website
                  </Link>
                </div>
              </div>
            )}
          </section>
        )}
      </div>
    </main>
  );
}
