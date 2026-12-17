import type { Metadata } from "next";
import { requirePermission } from "@/lib/auth/session";
import { isDbConfigured } from "@/lib/db/client";
import { getGymSettings, listBranches, type BranchRow, type GymSettings } from "@/lib/os/settings";
import SettingsPanel from "@/components/os/settings/SettingsPanel";

export const metadata: Metadata = { title: "Settings" };

const DEMO_GYM: GymSettings = {
  id: "demo-gym",
  name: "THE FREAK GYM",
  gstNo: null,
  address: "3rd Floor, above Woodland Showroom, Sadar Main Road, Cantt, Jabalpur",
  timezone: "Asia/Kolkata",
  plan: "internal",
  holidays: "",
  rules: "",
  customDefs: [],
  autoBlockExpired: false,
  currency: "INR",
  upiId: "",
  upiQrUrl: "",
  logoUrl: "",
  phone: "",
  email: "",
  tagline: "",
  geoLat: null,
  geoLng: null,
  geoRadiusM: 250,
  attendance: { qr: false, manual: true, biometric: false, geoFence: true, card: false, pin: false, gateQr: false },
  attendanceConfig: {
    qr: { expirySeconds: 30, oneTimeUse: true },
    face: { deviceSn: "", deviceName: "Main Gate", duplicateMinutes: 10, autoRemoveExpired: true },
    card: { readerType: "USB (keyboard)", allowCardReplace: true },
    pin: { pinLength: 4, maxAttempts: 5 },
  },
};

const DEMO_BRANCHES: BranchRow[] = [
  {
    id: "demo-br-1",
    name: "Sadar Main",
    address: "Sadar Main Road, Jabalpur",
    hoursJson: { monSat: "6 AM – 10 PM", sun: "9 AM – 12 PM" },
  },
];

export default async function SettingsPage() {
  const user = await requirePermission("settings.manage");

  let gym = DEMO_GYM;
  let branches = DEMO_BRANCHES;
  let demo = true;

  if (user.gymId && isDbConfigured()) {
    demo = false;
    branches = [];
    try {
      const [g, b] = await Promise.all([getGymSettings(user.gymId), listBranches(user.gymId)]);
      if (g) gym = g;
      branches = b;
    } catch {
      // keep the live empty state; a DB error must never show demo rows
    }
  }

  return (
    <div className="mx-auto max-w-7xl">
      <SettingsPanel
        gym={gym}
        branches={branches}
        demo={demo}
        envStatus={{
          sessionSecret: Boolean(process.env.SESSION_SECRET),
          deviceSecret: Boolean(process.env.DEVICE_SYNC_SECRET),
        }}
      />
    </div>
  );
}
