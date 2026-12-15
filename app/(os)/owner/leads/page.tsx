import type { Metadata } from "next";
import { requirePermission } from "@/lib/auth/session";
import { isDbConfigured } from "@/lib/db/client";
import { listLeads, type LeadRow } from "@/lib/os/leads";
import LeadBoard from "@/components/os/leads/LeadBoard";

export const metadata: Metadata = { title: "Leads" };

const DEMO: LeadRow[] = [
  {
    id: "demo-lead-1",
    name: "Sagar Tiwari",
    phone: "9876500011",
    source: "Instagram",
    interest: "3 months plan",
    temperature: "hot",
    stage: "negotiation",
    followUpDate: "2026-12-13",
    notes: null,
    createdAt: "2026-12-10T10:00:00.000Z",
  },
  {
    id: "demo-lead-2",
    name: "Kritika Jain",
    phone: "9123400011",
    source: "Walk-in",
    interest: "Fat loss + PT",
    temperature: "warm",
    stage: "trial_booked",
    followUpDate: "2026-12-14",
    notes: null,
    createdAt: "2026-12-11T08:30:00.000Z",
  },
  {
    id: "demo-lead-3",
    name: "Imran Qureshi",
    phone: "9988700011",
    source: "Referral",
    interest: "Monthly",
    temperature: "hot",
    stage: "contacted",
    followUpDate: "2026-12-12",
    notes: null,
    createdAt: "2026-12-12T05:15:00.000Z",
  },
  {
    id: "demo-lead-4",
    name: "Pooja Namdev",
    phone: "9090100011",
    source: "Google",
    interest: "Zumba classes",
    temperature: "cold",
    stage: "new",
    followUpDate: null,
    notes: null,
    createdAt: "2026-12-13T03:40:00.000Z",
  },
  {
    id: "demo-lead-5",
    name: "Devansh Patel",
    phone: "9812300011",
    source: "Instagram",
    interest: "Yearly plan",
    temperature: "warm",
    stage: "trial_done",
    followUpDate: "2026-12-15",
    notes: null,
    createdAt: "2026-12-09T09:00:00.000Z",
  },
  {
    id: "demo-lead-6",
    name: "Ankit Soni",
    phone: "9700100011",
    source: "Walk-in",
    interest: "Day pass",
    temperature: "cold",
    stage: "lost",
    followUpDate: null,
    notes: null,
    createdAt: "2026-12-08T07:10:00.000Z",
  },
];

export default async function LeadsPage() {
  const user = await requirePermission("crm.manage");

  let leads = DEMO;
  let demo = true;

  if (user.gymId && isDbConfigured()) {
    demo = false;
    leads = [];
    try {
      leads = await listLeads(user.gymId);
    } catch {
      // DB unreachable → demo pipeline
    }
  }

  return (
    <div className="mx-auto max-w-7xl">
      <LeadBoard leads={leads} demo={demo} />
    </div>
  );
}
