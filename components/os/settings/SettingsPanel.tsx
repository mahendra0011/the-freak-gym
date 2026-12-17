"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import QRCode from "qrcode";
import { useForm, type Resolver } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Download, MapPin, Plus, QrCode, Settings2, Upload } from "lucide-react";
import { Dialog, DialogModalContent, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import PageHeader from "@/components/os/PageHeader";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { updateSettingsAction, createBranchAction } from "@/app/actions/settings";
import type { BranchRow, GymSettings } from "@/lib/os/settings";

const gymSchema = z.object({
  name: z.string().min(2, "Enter the gym name"),
  gstNo: z.string().optional(),
  address: z.string().optional(),
  upiId: z.string().max(120).optional(),
  upiQrUrl: z.string().max(500).optional(),
  logoUrl: z.string().max(500).optional(),
  phone: z.string().max(30).optional(),
  email: z.string().max(120).optional(),
  tagline: z.string().max(160).optional(),
  holidays: z.string().optional(),
  rules: z.string().optional(),
  customFields: z.string().optional(),
  autoBlockExpired: z.boolean().optional(),
  currency: z.string().regex(/^[A-Z]{3}$/).optional(),
  attendance: z.object({
    qr: z.boolean(),
    manual: z.boolean(),
    biometric: z.boolean(),
    geoFence: z.boolean(),
    card: z.boolean(),
    pin: z.boolean(),
    gateQr: z.boolean(),
  }),
  attendanceConfig: z.object({
    qr: z.object({
      expirySeconds: z
        .string()
        .refine((v) => Number.isInteger(Number(v)) && Number(v) >= 15 && Number(v) <= 300, "QR expiry must be 15-300 seconds"),
      oneTimeUse: z.boolean(),
    }),
    face: z.object({
      deviceSn: z.string().max(64),
      deviceName: z.string().max(64),
      duplicateMinutes: z
        .string()
        .refine((v) => Number.isInteger(Number(v)) && Number(v) >= 1 && Number(v) <= 1440, "Duplicate window must be 1-1440 minutes"),
      autoRemoveExpired: z.boolean(),
    }),
    card: z.object({
      readerType: z.string().max(64),
      allowCardReplace: z.boolean(),
    }),
    pin: z.object({
      pinLength: z.enum(["4", "5", "6"]),
      maxAttempts: z
        .string()
        .refine((v) => Number.isInteger(Number(v)) && Number(v) >= 3 && Number(v) <= 20, "Attempts must be 3-20"),
    }),
  }),
  geoLat: z
    .string()
    .optional()
    .refine((v) => !v || (Number.isFinite(Number(v)) && Math.abs(Number(v)) <= 90), "Latitude must be between -90 and 90"),
  geoLng: z
    .string()
    .optional()
    .refine((v) => !v || (Number.isFinite(Number(v)) && Math.abs(Number(v)) <= 180), "Longitude must be between -180 and 180"),
  geoRadiusM: z
    .string()
    .optional()
    .refine(
      (v) => !v || (Number.isInteger(Number(v)) && Number(v) >= 50 && Number(v) <= 5000),
      "Radius must be a whole number between 50 and 5000 metres"
    ),
});

const CURRENCY_CODES: string[] = (() => {
  try {
    const all = (Intl as unknown as { supportedValuesOf?: (k: string) => string[] }).supportedValuesOf?.("currency");
    if (Array.isArray(all) && all.length > 50) {
      const withInr = Array.from(new Set(["INR", ...all])).sort((a, b) => (a === "INR" ? -1 : b === "INR" ? 1 : a.localeCompare(b)));
      return withInr;
    }
  } catch {
    // fall through
  }
  return ["INR", "USD", "EUR", "GBP", "AED", "SGD", "AUD", "CAD", "JPY", "PKR", "BDT", "LKR", "NPR", "MYR", "THB", "ZAR", "SAR", "QAR", "KWD", "BHD"];
})();

const branchSchema = z.object({
  name: z.string().min(2, "Enter the branch name"),
  address: z.string().optional(),
  monSat: z.string().optional(),
  sun: z.string().optional(),
});

function hoursText(v: unknown): string {
  if (!v || typeof v !== "object") return "—";
  const o = v as Record<string, string | null>;
  const parts = [
    o.monSat ? `Mon–Sat ${o.monSat}` : null,
    o.sun ? `Sun ${o.sun}` : null,
  ].filter(Boolean);
  return parts.length ? parts.join(" · ") : "—";
}

export default function SettingsPanel({
  gym,
  branches,
  demo = false,
  envStatus = { sessionSecret: false, deviceSecret: false },
}: {
  gym: GymSettings;
  branches: BranchRow[];
  demo?: boolean;
  /** Server env presence (booleans only — key values never reach the client). */
  envStatus?: { sessionSecret: boolean; deviceSecret: boolean };
}) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [geoMsg, setGeoMsg] = useState<string | null>(null);
  const [branchOpen, setBranchOpen] = useState(false);
  const [qrSourceTag, setQrSourceTag] = useState("reception");
  const [joinQrDataUrl, setJoinQrDataUrl] = useState("");
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [uploadingQr, setUploadingQr] = useState(false);

  const handleImageUpload = async (
    e: React.ChangeEvent<HTMLInputElement>,
    field: "logoUrl" | "upiQrUrl"
  ) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (field === "logoUrl") setUploadingLogo(true);
    else setUploadingQr(true);
    setError(null);
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const fr = new FileReader();
        fr.onload = () => resolve(String(fr.result ?? ""));
        fr.onerror = () => reject(new Error("File read failed"));
        fr.readAsDataURL(file);
      });
      const res = await fetch("/api/v1/media/upload", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          dataUrl,
          kind: field === "logoUrl" ? "gym-logo" : "gym-upi-qr",
          folder: "freak-gym/branding",
        }),
      });
      const payload = (await res.json()) as { url?: string; message?: string };
      if (!res.ok || !payload.url) throw new Error(payload.message || "Upload failed");
      setValue(field, payload.url, { shouldDirty: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Upload failed");
    } finally {
      if (field === "logoUrl") setUploadingLogo(false);
      else setUploadingQr(false);
    }
  };

  useEffect(() => {
    const origin = typeof window !== "undefined" ? window.location.origin : "https://thefreakgym.in";
    const targetUrl = `${origin}/join?src=${encodeURIComponent(qrSourceTag)}`;
    QRCode.toDataURL(targetUrl, { width: 320, margin: 2 }).then(setJoinQrDataUrl).catch(() => {});
  }, [qrSourceTag]);

  const {
    register,
    handleSubmit,
    setValue,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<z.infer<typeof gymSchema>>({
    resolver: zodResolver(gymSchema) as unknown as Resolver<z.infer<typeof gymSchema>>,
    values: {
      name: gym.name,
      gstNo: gym.gstNo ?? "",
      address: gym.address ?? "",
      upiId: gym.upiId ?? "",
      upiQrUrl: gym.upiQrUrl ?? "",
      logoUrl: gym.logoUrl ?? "",
      phone: gym.phone ?? "",
      email: gym.email ?? "",
      tagline: gym.tagline ?? "",
      holidays: gym.holidays ?? "",
      rules: gym.rules ?? "",
      customFields: (gym.customDefs ?? []).join(", "),
      autoBlockExpired: gym.autoBlockExpired ?? false,
      currency: gym.currency ?? "INR",
      attendance: gym.attendance ?? {
        qr: true,
        manual: true,
        biometric: false,
        geoFence: true,
        card: false,
        pin: false,
        gateQr: true,
      },
      attendanceConfig: {
        qr: {
          expirySeconds: String(gym.attendanceConfig?.qr.expirySeconds ?? 30),
          oneTimeUse: gym.attendanceConfig?.qr.oneTimeUse ?? true,
        },
        face: {
          deviceSn: gym.attendanceConfig?.face.deviceSn ?? "",
          deviceName: gym.attendanceConfig?.face.deviceName ?? "Main Gate",
          duplicateMinutes: String(gym.attendanceConfig?.face.duplicateMinutes ?? 10),
          autoRemoveExpired: gym.attendanceConfig?.face.autoRemoveExpired ?? true,
        },
        card: {
          readerType: gym.attendanceConfig?.card.readerType ?? "USB (keyboard)",
          allowCardReplace: gym.attendanceConfig?.card.allowCardReplace ?? true,
        },
        pin: {
          pinLength: String(gym.attendanceConfig?.pin.pinLength ?? 4) as "4" | "5" | "6",
          maxAttempts: String(gym.attendanceConfig?.pin.maxAttempts ?? 5),
        },
      },
      geoLat: gym.geoLat != null ? String(gym.geoLat) : "",
      geoLng: gym.geoLng != null ? String(gym.geoLng) : "",
      geoRadiusM: String(gym.geoRadiusM ?? 250),
    },
  });

  const attWatch = watch("attendance");
  const logoPreview = watch("logoUrl");
  const upiQrPreview = watch("upiQrUrl");

  const {
    register: registerBranch,
    handleSubmit: handleBranch,
    reset: resetBranch,
    formState: { errors: bErrors, isSubmitting: bSubmitting },
  } = useForm<z.infer<typeof branchSchema>>({
    resolver: zodResolver(branchSchema) as unknown as Resolver<z.infer<typeof branchSchema>>,
    defaultValues: { name: "", address: "", monSat: "", sun: "" },
  });

  /** Fill lat/lng from this device — owner stands at the gym and taps once. */
  const detectLocation = () => {
    setGeoMsg(null);
    if (!("geolocation" in navigator)) {
      setGeoMsg("Location is not available on this device — type the coordinates manually.");
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setValue("geoLat", pos.coords.latitude.toFixed(6), { shouldValidate: true });
        setValue("geoLng", pos.coords.longitude.toFixed(6), { shouldValidate: true });
        setGeoMsg("Location captured from this device. Save profile to activate the geo-fence.");
      },
      () => setGeoMsg("Could not get your location — allow location permission, or type coordinates manually."),
      { enableHighAccuracy: true, timeout: 15000 }
    );
  };

  const submitGym = async (data: z.infer<typeof gymSchema>) => {
    setError(null);
    setSaved(false);
    const res = await updateSettingsAction({
      ...data,
      geoLat: data.geoLat ? Number(data.geoLat) : null,
      geoLng: data.geoLng ? Number(data.geoLng) : null,
      geoRadiusM: data.geoRadiusM ? Number(data.geoRadiusM) : 250,
      attendanceConfig: {
        qr: {
          expirySeconds: Number(data.attendanceConfig.qr.expirySeconds),
          oneTimeUse: data.attendanceConfig.qr.oneTimeUse,
        },
        face: {
          deviceSn: data.attendanceConfig.face.deviceSn,
          deviceName: data.attendanceConfig.face.deviceName,
          duplicateMinutes: Number(data.attendanceConfig.face.duplicateMinutes),
          autoRemoveExpired: data.attendanceConfig.face.autoRemoveExpired,
        },
        card: {
          readerType: data.attendanceConfig.card.readerType,
          allowCardReplace: data.attendanceConfig.card.allowCardReplace,
        },
        pin: {
          pinLength: Number(data.attendanceConfig.pin.pinLength),
          maxAttempts: Number(data.attendanceConfig.pin.maxAttempts),
        },
      },
    });
    if (res.ok) {
      setSaved(true);
      router.refresh();
    } else setError(res.error ?? "Settings could not be saved. Please try again");
  };

  const submitBranch = async (data: z.infer<typeof branchSchema>) => {
    setError(null);
    const res = await createBranchAction(data);
    if (res.ok) {
      setBranchOpen(false);
      resetBranch();
      router.refresh();
    } else setError(res.error ?? "Branch could not be saved. Please try again");
  };

  return (
    <>
      <PageHeader
        eyebrow="Setup"
        title="Settings"
        subtitle="Gym profile, GST, branches, timing, holidays and rules."
      />

      {error && (
        <p className="mt-4 rounded-lg border border-[#ff4d4d]/30 bg-[#ff4d4d]/10 px-3.5 py-2.5 text-xs text-[#ff8a8a]">{error}</p>
      )}
      {saved && (
        <p className="mt-4 rounded-lg border border-[#00e676]/25 bg-[#00e676]/10 px-3.5 py-2.5 text-xs text-[#7dffb8]">Settings saved ✓</p>
      )}

      <div className="mt-5 grid gap-4 lg:grid-cols-2">
        <form onSubmit={handleSubmit(submitGym)} className="rounded-xl border border-white/[0.07] bg-[#0a0e13] p-5">
          <h2 className="flex items-center gap-2 font-accent text-[11px] font-bold tracking-[0.18em] text-white/60 uppercase">
            <Settings2 className="h-4 w-4 text-[#0a8cff]" /> Gym profile
          </h2>
          <div className="mt-4 space-y-4">
            <div>
              <Label htmlFor="set-name">Gym name</Label>
              <Input id="set-name" {...register("name")} />
              {errors.name && <p className="mt-1 text-[11px] text-[#ff8a8a]">{errors.name.message}</p>}
            </div>
            <div>
              <Label htmlFor="set-gst">GST number</Label>
              <Input id="set-gst" placeholder="23ABCDE1234F1Z5" {...register("gstNo")} />
            </div>
            <div>
              <Label htmlFor="set-address">Address</Label>
              <Textarea id="set-address" rows={3} placeholder="3rd Floor, above Woodland Showroom, Sadar Main Road…" {...register("address")} />
            </div>
            <div>
              <Label htmlFor="set-upi">Gym UPI ID (for QR Join &amp; Payments)</Label>
              <Input id="set-upi" placeholder="yourgym@upi" {...register("upiId")} />
            </div>
            <div>
              <Label>Gym Payment UPI QR Image</Label>
              <div className="mt-1.5 flex items-center gap-3">
                {upiQrPreview ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={upiQrPreview} alt="UPI QR" className="h-14 w-14 rounded-xl border border-white/15 bg-white object-contain p-1" />
                ) : null}
                <label className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-xl border border-white/15 bg-white/[0.04] px-4 text-xs font-semibold text-white transition hover:border-[#0a8cff]/50">
                  <Upload className="h-4 w-4 text-[#0a8cff]" />
                  {uploadingQr ? "Uploading…" : upiQrPreview ? "Change UPI QR" : "Upload UPI QR"}
                  <input type="file" accept="image/*" onChange={(e) => void handleImageUpload(e, "upiQrUrl")} disabled={uploadingQr} className="hidden" />
                </label>
              </div>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <Label htmlFor="set-phone">Gym Contact Phone</Label>
                <Input id="set-phone" placeholder="+91 98765 43210" {...register("phone")} />
              </div>
              <div>
                <Label htmlFor="set-email">Gym Contact Email</Label>
                <Input id="set-email" placeholder="hello@yourgym.in" {...register("email")} />
              </div>
            </div>
            <div>
              <Label htmlFor="set-tagline">Gym Tagline</Label>
              <Input id="set-tagline" placeholder="Strength · Conditioning · Nutrition" {...register("tagline")} />
            </div>
            <div>
              <Label>Gym Logo (used in Member App &amp; PDFs)</Label>
              <div className="mt-1.5 flex items-center gap-3">
                {logoPreview ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={logoPreview} alt="Gym logo" className="h-12 w-12 rounded-xl border border-white/15 bg-white object-contain p-1" />
                ) : null}
                <label className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-xl border border-white/15 bg-white/[0.04] px-4 text-xs font-semibold text-white transition hover:border-[#0a8cff]/50">
                  <Upload className="h-4 w-4 text-[#0a8cff]" />
                  {uploadingLogo ? "Uploading…" : logoPreview ? "Change Logo" : "Upload Logo"}
                  <input type="file" accept="image/*" onChange={(e) => void handleImageUpload(e, "logoUrl")} disabled={uploadingLogo} className="hidden" />
                </label>
              </div>
            </div>
            <div>
              <Label htmlFor="set-holidays">Holidays (comma-separated dates)</Label>
              <Input id="set-holidays" placeholder="2026-12-25, 2027-01-01" {...register("holidays")} />
            </div>
            <div>
              <Label htmlFor="set-rules">Gym rules / terms</Label>
              <Textarea id="set-rules" rows={3} placeholder="Towels are compulsory. Training shoes required…" {...register("rules")} />
            </div>
            <div>
              <Label htmlFor="set-custom">Custom admission fields (comma-separated)</Label>
              <Input id="set-custom" placeholder="Blood group, Occupation, Referral name" {...register("customFields")} />
            </div>
            <div>
              <Label htmlFor="set-currency">Currency</Label>
              <select
                id="set-currency"
                {...register("currency")}
                className="flex h-10 w-full rounded-md border border-input bg-background px-3 text-sm text-foreground outline-none"
              >
                {(CURRENCY_CODES).map((code) => (
                  <option key={code} value={code}>
                    {code}
                    {code === "INR" ? " — Indian Rupee (₹)" : ""}
                  </option>
                ))}
              </select>
              <p className="mt-1 text-[10px] text-white/30">This currency code appears on invoices and reports. Amounts are recorded in INR (v1).</p>
            </div>
            <div className="rounded-lg border border-white/[0.07] px-3 py-2.5 text-[12px] text-white/45">
              Gym join code{" "}
              <span className="font-mono font-semibold text-white">
                {gym.id.replace(/-/g, "").slice(0, 8).toUpperCase()}
              </span>
              <span className="block text-[10px] text-white/30">
                Members enter this code in onboarding to join (put it on posters/QR).
              </span>
            </div>
            <label className="flex items-start gap-2.5 rounded-xl border border-os-line bg-os-inset/40 px-3.5 py-3 text-[12px] leading-relaxed text-os-secondary">
              <input
                type="checkbox"
                className="mt-0.5 h-4 w-4 shrink-0 cursor-pointer rounded border-os-line accent-[#0a8cff]"
                {...register("autoBlockExpired")}
              />
              <span>
                Auto-block entry on pending dues — members with dues are denied at the gate until they pay.
              </span>
            </label>
            <div className="rounded-xl border border-os-line bg-os-inset/40 px-3.5 py-3">
              <p className="flex items-center gap-1.5 text-[12px] font-semibold text-os-text">
                <Settings2 className="h-3.5 w-3.5 text-os-accent" /> Attendance methods
              </p>
              <p className="mt-1 text-[11px] leading-relaxed text-os-muted">
                Choose how members can check in at your gym. Changes apply immediately on
                the member app and gate screen.
              </p>
              <div className="mt-3 space-y-2">
                {/* QR */}
                <div className="rounded-lg border border-os-line bg-os-surface px-3 py-2.5">
                  <label className="flex items-start gap-2.5 text-[12px] leading-relaxed text-os-secondary">
                    <input type="checkbox" className="mt-0.5 h-4 w-4 shrink-0 cursor-pointer rounded border-os-line accent-[#0a8cff]" {...register("attendance.qr")} />
                    <span><span className="font-semibold text-os-text">QR scan check-in</span> — Member app dynamic QR scanned at the gate (camera or USB scanner).</span>
                  </label>
                  {attWatch?.qr && (
                    <div className="mt-3 space-y-2.5 pl-6">
                      {!envStatus.sessionSecret && (
                        <div className="rounded-lg border border-amber-400/40 bg-amber-400/10 px-3 py-2 text-[11px] leading-relaxed text-amber-200">
                          This method will not work yet. <b>Give credentials to your developer for making it functional.</b>
                          <div className="mt-0.5 font-mono">Required: SESSION_SECRET</div>
                        </div>
                      )}
                      <div className="grid grid-cols-2 gap-2.5">
                        <div>
                          <Label htmlFor="att-qrexpiry">QR expiry (seconds)</Label>
                          <Input id="att-qrexpiry" inputMode="numeric" placeholder="30" {...register("attendanceConfig.qr.expirySeconds")} />
                          <p className="mt-1 text-[10px] text-os-muted">15-300. Screenshots expire with the token.</p>
                        </div>
                      </div>
                      <label className="flex items-center gap-2 text-[12px] text-os-secondary">
                        <input type="checkbox" className="h-4 w-4 shrink-0 cursor-pointer rounded border-os-line accent-[#0a8cff]" {...register("attendanceConfig.qr.oneTimeUse")} />
                        One-time use only (block re-scan of the same QR)
                      </label>
                      {errors.attendanceConfig?.qr?.expirySeconds && <p className="text-[11px] text-[#ff8a8a]">{errors.attendanceConfig.qr.expirySeconds.message}</p>}
                    </div>
                  )}
                </div>

                {/* Manual */}
                <div className="rounded-lg border border-os-line bg-os-surface px-3 py-2.5">
                  <label className="flex items-start gap-2.5 text-[12px] leading-relaxed text-os-secondary">
                    <input type="checkbox" className="mt-0.5 h-4 w-4 shrink-0 cursor-pointer rounded border-os-line accent-[#0a8cff]" {...register("attendance.manual")} />
                    <span><span className="font-semibold text-os-text">Manual check-in</span> — Staff search by name/phone and check in from the gate screen or Attendance page.</span>
                  </label>
                  {attWatch?.manual && <p className="mt-2 pl-6 text-[11px] text-emerald-300">No developer credentials needed.</p>}
                </div>

                {/* Face / Fingerprint */}
                <div className="rounded-lg border border-os-line bg-os-surface px-3 py-2.5">
                  <label className="flex items-start gap-2.5 text-[12px] leading-relaxed text-os-secondary">
                    <input type="checkbox" className="mt-0.5 h-4 w-4 shrink-0 cursor-pointer rounded border-os-line accent-[#0a8cff]" {...register("attendance.biometric")} />
                    <span><span className="font-semibold text-os-text">Face / Fingerprint device</span> — ZKTeco/eSSL machine pushes attendance via the bridge API.</span>
                  </label>
                  {attWatch?.biometric && (
                    <div className="mt-3 space-y-2.5 pl-6">
                      {!envStatus.deviceSecret && (
                        <div className="rounded-lg border border-amber-400/40 bg-amber-400/10 px-3 py-2 text-[11px] leading-relaxed text-amber-200">
                          This method will not work yet. <b>Give credentials to your developer for making it functional.</b>
                          <div className="mt-0.5 font-mono">Required: DEVICE_SYNC_SECRET</div>
                        </div>
                      )}
                      <div className="grid grid-cols-2 gap-2.5">
                        <div>
                          <Label htmlFor="att-devsn">Device serial number</Label>
                          <Input id="att-devsn" placeholder="Leave empty to allow any device" {...register("attendanceConfig.face.deviceSn")} />
                          <p className="mt-1 text-[10px] text-os-muted">From the device menu (Device Info). Only this device may push.</p>
                        </div>
                        <div>
                          <Label htmlFor="att-devname">Device name</Label>
                          <Input id="att-devname" placeholder="Main Gate" {...register("attendanceConfig.face.deviceName")} />
                        </div>
                        <div>
                          <Label htmlFor="att-dup">Duplicate punch ignore (minutes)</Label>
                          <Input id="att-dup" inputMode="numeric" placeholder="10" {...register("attendanceConfig.face.duplicateMinutes")} />
                        </div>
                      </div>
                      <label className="flex items-center gap-2 text-[12px] text-os-secondary">
                        <input type="checkbox" className="h-4 w-4 shrink-0 cursor-pointer rounded border-os-line accent-[#0a8cff]" {...register("attendanceConfig.face.autoRemoveExpired")} />
                        Auto-remove expired members from device (bridge script)
                      </label>
                      {errors.attendanceConfig?.face?.duplicateMinutes && <p className="text-[11px] text-[#ff8a8a]">{errors.attendanceConfig.face.duplicateMinutes.message}</p>}
                    </div>
                  )}
                </div>

                {/* Geo-fence */}
                <div className="rounded-lg border border-os-line bg-os-surface px-3 py-2.5">
                  <label className="flex items-start gap-2.5 text-[12px] leading-relaxed text-os-secondary">
                    <input type="checkbox" className="mt-0.5 h-4 w-4 shrink-0 cursor-pointer rounded border-os-line accent-[#0a8cff]" {...register("attendance.geoFence")} />
                    <span><span className="font-semibold text-os-text">Geo-fence for QR</span> — Generate the member QR only inside the gym location radius below. Needs latitude/longitude saved.</span>
                  </label>
                </div>

                {/* RFID Card */}
                <div className="rounded-lg border border-os-line bg-os-surface px-3 py-2.5">
                  <label className="flex items-start gap-2.5 text-[12px] leading-relaxed text-os-secondary">
                    <input type="checkbox" className="mt-0.5 h-4 w-4 shrink-0 cursor-pointer rounded border-os-line accent-[#0a8cff]" {...register("attendance.card")} />
                    <span><span className="font-semibold text-os-text">RFID / NFC card</span> — Member taps card at the gate reader. Assign card numbers from each member profile.</span>
                  </label>
                  {attWatch?.card && (
                    <div className="mt-3 space-y-2.5 pl-6">
                      <p className="text-[11px] text-emerald-300">No developer credentials needed.</p>
                      <div>
                        <Label htmlFor="att-reader">Reader type</Label>
                        <select id="att-reader" className="flex h-10 w-full rounded-md border border-input bg-background px-3 text-sm text-foreground outline-none" {...register("attendanceConfig.card.readerType")}>
                          <option>USB (keyboard)</option>
                          <option>NFC phone</option>
                          <option>Serial / other</option>
                        </select>
                        <p className="mt-1 text-[10px] text-os-muted">USB readers type the card number like a keyboard — that is all this screen needs.</p>
                      </div>
                      <label className="flex items-center gap-2 text-[12px] text-os-secondary">
                        <input type="checkbox" className="h-4 w-4 shrink-0 cursor-pointer rounded border-os-line accent-[#0a8cff]" {...register("attendanceConfig.card.allowCardReplace")} />
                        Allow card replacement (lost card)
                      </label>
                    </div>
                  )}
                </div>

                {/* Gate QR self check-in */}
                <div className="rounded-lg border border-os-line bg-os-surface px-3 py-2.5">
                  <label className="flex items-start gap-2.5 text-[12px] leading-relaxed text-os-secondary">
                    <input type="checkbox" className="mt-0.5 h-4 w-4 shrink-0 cursor-pointer rounded border-os-line accent-[#0a8cff]" {...register("attendance.gateQr")} />
                    <span><span className="font-semibold text-os-text">Gate QR self check-in</span> — Members scan the rotating gate QR with their app, enter the PIN shown, and check in themselves. Works only inside the gym location below (forwards expire in ~1 minute).</span>
                  </label>
                  {attWatch?.gateQr && (
                    <div className="mt-2 pl-6">
                      {!envStatus.sessionSecret ? (
                        <div className="rounded-lg border border-amber-400/40 bg-amber-400/10 px-3 py-2 text-[11px] leading-relaxed text-amber-200">
                          This method will not work yet. <b>Give credentials to your developer for making it functional.</b>
                          <div className="mt-0.5 font-mono">Required: SESSION_SECRET</div>
                        </div>
                      ) : (
                        <p className="text-[11px] leading-relaxed text-os-muted">
                          Daily PIN + rotating QR appear on the gate screen (staff only). Needs the gym location saved below.
                        </p>
                      )}
                    </div>
                  )}
                </div>

                {/* PIN */}
                <div className="rounded-lg border border-os-line bg-os-surface px-3 py-2.5">
                  <label className="flex items-start gap-2.5 text-[12px] leading-relaxed text-os-secondary">
                    <input type="checkbox" className="mt-0.5 h-4 w-4 shrink-0 cursor-pointer rounded border-os-line accent-[#0a8cff]" {...register("attendance.pin")} />
                    <span><span className="font-semibold text-os-text">PIN / Membership ID</span> — Member enters ID + PIN at the gate keypad. Set member PINs from each profile.</span>
                  </label>
                  {attWatch?.pin && (
                    <div className="mt-3 space-y-2.5 pl-6">
                      <p className="text-[11px] text-emerald-300">No developer credentials needed.</p>
                      <div className="grid grid-cols-2 gap-2.5">
                        <div>
                          <Label htmlFor="att-pinlen">PIN length</Label>
                          <select id="att-pinlen" className="flex h-10 w-full rounded-md border border-input bg-background px-3 text-sm text-foreground outline-none" {...register("attendanceConfig.pin.pinLength")}>
                            <option value="4">4 digits</option>
                            <option value="5">5 digits</option>
                            <option value="6">6 digits</option>
                          </select>
                        </div>
                        <div>
                          <Label htmlFor="att-pinatt">Lock after wrong attempts</Label>
                          <Input id="att-pinatt" inputMode="numeric" placeholder="5" {...register("attendanceConfig.pin.maxAttempts")} />
                          <p className="mt-1 text-[10px] text-os-muted">Locks the PIN for 15 minutes.</p>
                        </div>
                      </div>
                      {errors.attendanceConfig?.pin?.maxAttempts && <p className="text-[11px] text-[#ff8a8a]">{errors.attendanceConfig.pin.maxAttempts.message}</p>}
                    </div>
                  )}
                </div>
              </div>
            </div>
            <div className="rounded-xl border border-os-line bg-os-inset/40 px-3.5 py-3">
              <p className="flex items-center gap-1.5 text-[12px] font-semibold text-os-text">
                <MapPin className="h-3.5 w-3.5 text-os-accent" /> Attendance location (geo-fence)
              </p>
              <p className="mt-1 text-[11px] leading-relaxed text-os-muted">
                The member check-in QR is only generated when the member&apos;s phone location
                is inside this radius — no more QR tokens minted from home. Leave latitude/
                longitude empty to keep the geo-fence off.
              </p>
              {gym.geoLat != null && gym.geoLng != null && (
                <p className="mt-1.5 text-[11px] text-os-muted">
                  Saved location:{" "}
                  <span className="font-mono text-os-text">
                    {gym.geoLat}, {gym.geoLng}
                  </span>{" "}
                  ·{" "}
                  <a
                    href={`https://maps.google.com/?q=${gym.geoLat},${gym.geoLng}`}
                    target="_blank"
                    rel="noreferrer"
                    className="font-medium text-os-accent hover:underline"
                  >
                    Open in Google Maps
                  </a>
                </p>
              )}
              <div className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                <div>
                  <Label htmlFor="set-geolat">Latitude</Label>
                  <Input id="set-geolat" inputMode="decimal" placeholder="23.169600" {...register("geoLat")} />
                </div>
                <div>
                  <Label htmlFor="set-geolng">Longitude</Label>
                  <Input id="set-geolng" inputMode="decimal" placeholder="79.943700" {...register("geoLng")} />
                </div>
                <div>
                  <Label htmlFor="set-georadius">Radius (metres)</Label>
                  <Input id="set-georadius" inputMode="numeric" placeholder="250" {...register("geoRadiusM")} />
                </div>
              </div>
              {errors.geoLat && <p className="mt-1 text-[11px] text-[#ff8a8a]">{errors.geoLat.message}</p>}
              {errors.geoLng && <p className="mt-1 text-[11px] text-[#ff8a8a]">{errors.geoLng.message}</p>}
              {errors.geoRadiusM && <p className="mt-1 text-[11px] text-[#ff8a8a]">{errors.geoRadiusM.message}</p>}
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <Button type="button" size="sm" variant="secondary" onClick={detectLocation}>
                  <MapPin className="h-3.5 w-3.5" /> Use my current location
                </Button>
                {geoMsg && <span className="text-[11px] text-os-muted">{geoMsg}</span>}
              </div>
              <p className="mt-2 text-[10px] text-os-muted">
                Best method: stand at the gym premises, tap "Use my current location", then
                Save profile. Members must allow location permission on their phones.
              </p>
            </div>
            <div className="grid grid-cols-2 gap-2.5 text-[12px]">
              <div className="rounded-xl border border-os-line bg-os-inset/40 px-3.5 py-2.5">
                <span className="text-[10px] tracking-wide text-os-muted uppercase">Timezone</span>
                <span className="mt-0.5 block font-semibold text-os-text">{gym.timezone}</span>
              </div>
              <div className="rounded-xl border border-os-line bg-os-inset/40 px-3.5 py-2.5">
                <span className="text-[10px] tracking-wide text-os-muted uppercase">Plan</span>
                <span className="mt-0.5 block font-semibold text-os-text capitalize">{gym.plan}</span>
              </div>
            </div>
            <div className="flex items-center justify-end gap-2 border-t border-os-line pt-4">
              <Button type="submit" disabled={isSubmitting} size="lg">
                {isSubmitting ? "Saving…" : "Save profile"}
              </Button>
            </div>
          </div>
        </form>

        <div className="rounded-xl border border-white/[0.07] bg-[#0a0e13] p-5">
          <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-2 font-accent text-[11px] font-bold tracking-[0.18em] text-white/60 uppercase">
              <MapPin className="h-4 w-4 text-[#0a8cff]" /> Branches ({branches.length})
            </h2>
            <Button size="sm" variant="secondary" onClick={() => setBranchOpen(true)}>
              <Plus className="h-3.5 w-3.5" /> Add branch
            </Button>
          </div>

          <ul className="mt-4 space-y-2.5">
            {branches.length === 0 ? (
              <li className="rounded-lg border border-dashed border-white/[0.1] px-4 py-8 text-center text-[12px] text-white/30">
                No branches yet. Add your first branch (Sadar).
              </li>
            ) : (
              branches.map((b) => (
                <li key={b.id} className="rounded-lg border border-white/[0.07] bg-white/[0.02] px-4 py-3">
                  <p className="text-[13px] font-semibold text-white">{b.name}</p>
                  <p className="mt-0.5 text-[11px] text-white/40">{b.address ?? "Address —"}</p>
                  <p className="mt-0.5 text-[11px] text-white/30">{hoursText(b.hoursJson)}</p>
                </li>
              ))
            )}
          </ul>

          <div className="mt-4 rounded-lg border border-white/[0.06] bg-white/[0.02] p-3.5 text-[11px] leading-relaxed text-white/35">
            Invoices use your gym name, branch address and GST settings. Brand colours
            and public site content are managed in Website. Currency defaults to INR;
            language options live in the member app.
          </div>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-os-line bg-os-inset/40 p-3.5">
            <div>
              <p className="text-[12px] font-semibold text-os-text">Backup (owner only)</p>
              <p className="mt-0.5 text-[10px] text-os-muted">Download the full data as JSON — members, plans, invoices, payments, expenses, leads.</p>
            </div>
            <a
              href="/api/v1/export"
              className="os-btn os-btn-secondary os-btn-sm"
            >
              Download backup (.json)
            </a>
          </div>

          <div className="mt-4 rounded-xl border border-[#0a8cff]/25 bg-[#0a8cff]/[0.04] p-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="flex items-center gap-1.5 text-[12px] font-semibold text-os-text">
                  <QrCode className="h-3.5 w-3.5 text-[#0a8cff]" /> Gym Onboarding QR (/join)
                </p>
                <p className="mt-0.5 text-[10px] text-os-muted">
                  Print &amp; paste at reception, posters or Instagram bio — lets visitors Join Membership or submit Enquiry without login.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <select
                  value={qrSourceTag}
                  onChange={(e) => setQrSourceTag(e.target.value)}
                  className="h-8 rounded-lg border border-white/10 bg-[#0d131c] px-2 text-xs text-white/80"
                >
                  <option value="reception">Reception Desk</option>
                  <option value="poster">Poster / Banner</option>
                  <option value="instagram">Instagram Bio</option>
                  <option value="card">Visiting Card</option>
                </select>
                {joinQrDataUrl && (
                  <a
                    href={joinQrDataUrl}
                    download={`the-freak-gym-join-qr-${qrSourceTag}.png`}
                    className="os-btn os-btn-primary os-btn-sm"
                  >
                    <Download className="h-3.5 w-3.5" /> Download QR
                  </a>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>

      {demo && <p className="mt-3 text-[10px] text-white/30">Demo data · connect DATABASE_URL to see real settings.</p>}

      <Dialog open={branchOpen} onOpenChange={setBranchOpen}>
        <DialogModalContent>
          <DialogTitle className="text-[19px] font-semibold tracking-[-0.02em]">New Branch</DialogTitle>
          <form onSubmit={handleBranch(submitBranch)} className="mt-5 space-y-4">
            <div>
              <Label htmlFor="br-name">Branch name</Label>
              <Input id="br-name" placeholder="Sadar Main" {...registerBranch("name")} />
              {bErrors.name && <p className="mt-1 text-[11px] text-[#ff8a8a]">{bErrors.name.message}</p>}
            </div>
            <div>
              <Label htmlFor="br-address">Address</Label>
              <Textarea id="br-address" rows={2} {...registerBranch("address")} />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <Label htmlFor="br-monsat">Mon–Sat hours</Label>
                <Input id="br-monsat" placeholder="6 AM – 10 PM" {...registerBranch("monSat")} />
              </div>
              <div>
                <Label htmlFor="br-sun">Sunday hours</Label>
                <Input id="br-sun" placeholder="9 AM – 12 PM" {...registerBranch("sun")} />
              </div>
            </div>
            <Button type="submit" disabled={bSubmitting} className="w-full" size="lg">
              {bSubmitting ? "Saving…" : "Save branch"}
            </Button>
          </form>
        </DialogModalContent>
      </Dialog>
    </>
  );
}
