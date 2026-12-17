import { NextResponse } from "next/server";
import { createHash } from "node:crypto";
import { and, asc, eq, sql } from "drizzle-orm";
import { z } from "zod";
import { getDb, withTenant } from "@/lib/db/client";
import { gyms, leads, members, membershipPlans, users } from "@/lib/db/schema";
import { todayIST } from "@/lib/os/membership";

export const runtime = "nodejs";

const joinSchema = z.object({
  name: z.string().min(2, "Enter your full name"),
  phone: z.string().regex(/^[6-9]\d{9}$/, "Enter a valid 10-digit mobile number"),
  email: z.string().email("Enter a valid email address"),
  dob: z.string().min(8, "Select date of birth"),
  gender: z.enum(["male", "female", "other"]),
  address: z.string().min(3, "Enter your address"),
  emergencyName: z.string().min(2, "Enter emergency contact name"),
  emergencyPhone: z.string().regex(/^[6-9]\d{9}$/, "Enter valid emergency phone"),
  emergencyRelation: z.string().optional(),
  bloodGroup: z.string().optional(),
  goal: z.string().min(2, "Select your fitness goal"),
  medicalNotes: z.string().optional(),
  timing: z.string().optional(),
  planId: z.string().min(1, "Select a membership plan"),
  planName: z.string().optional(),
  startDate: z.string().optional(),
  totalAmount: z.coerce.number().min(0),
  paidAmount: z.coerce.number().min(1, "Enter paid amount"),
  utr: z.string().trim().min(6, "Enter valid UTR / Transaction ID").max(40),
  paymentApp: z.string().optional(),
  proofDataUrl: z
    .string()
    .max(5_500_000)
    .optional(),
  qrSource: z.string().max(60).optional(),
  consent: z.boolean().refine((v) => v, "Consent is required"),
  website: z.string().max(0).optional(), // honeypot
});

async function uploadToCloudinaryIfConfigured(dataUrl: string): Promise<string | null> {
  const cloudName = process.env.CLOUDINARY_CLOUD_NAME?.trim();
  const apiKey = process.env.CLOUDINARY_API_KEY?.trim();
  const apiSecret = process.env.CLOUDINARY_API_SECRET?.trim();
  if (!cloudName || !apiKey || !apiSecret) return null;

  try {
    const timestamp = Math.floor(Date.now() / 1000);
    const folder = "freak-gym/join-proofs";
    const sigBase = `folder=${folder}&timestamp=${timestamp}${apiSecret}`;
    const signature = createHash("sha1").update(sigBase).digest("hex");
    const form = new FormData();
    form.set("file", dataUrl);
    form.set("api_key", apiKey);
    form.set("timestamp", String(timestamp));
    form.set("folder", folder);
    form.set("signature", signature);
    const res = await fetch(`https://api.cloudinary.com/v1_1/${cloudName}/image/upload`, {
      method: "POST",
      body: form,
      signal: AbortSignal.timeout(15000),
    });
    if (!res.ok) return null;
    const json = (await res.json().catch(() => ({}))) as { secure_url?: string };
    return json.secure_url ?? null;
  } catch {
    return null;
  }
}

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const parsed = joinSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { ok: false, error: parsed.error.issues[0]?.message ?? "Please check your application details." },
        { status: 400 }
      );
    }

    if (parsed.data.website) {
      return NextResponse.json({ ok: true, appNo: "APP-OK" });
    }

    const db = getDb();
    if (!db) {
      return NextResponse.json(
        { ok: false, error: "Service unavailable right now. Please contact gym reception." },
        { status: 503 }
      );
    }

    const [gym] = await db.select({ id: gyms.id }).from(gyms).orderBy(asc(gyms.createdAt)).limit(1);
    if (!gym) {
      return NextResponse.json({ ok: false, error: "Gym not configured yet." }, { status: 404 });
    }

    const d = parsed.data;
    const normEmail = d.email.trim().toLowerCase();

    // Check duplicate phone / email
    const [dupPhone] = await db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.phone, d.phone))
      .limit(1);
    if (dupPhone) {
      return NextResponse.json(
        { ok: false, error: "This phone number is already registered. Please Login to Dashboard or track your status." },
        { status: 409 }
      );
    }

    const [dupEmail] = await db
      .select({ id: users.id })
      .from(users)
      .where(sql`lower(${users.email}) = ${normEmail}`)
      .limit(1);
    if (dupEmail) {
      return NextResponse.json(
        { ok: false, error: "This email is already registered. Please Login to Dashboard." },
        { status: 409 }
      );
    }

    // Check duplicate UTR across pending/existing join requests
    const dupUtrRows = await db
      .select({ id: members.id })
      .from(members)
      .where(and(eq(members.gymId, gym.id), sql`${members.customFieldsJson}->>'utr' = ${d.utr}`))
      .limit(1);
    if (dupUtrRows.length > 0) {
      return NextResponse.json(
        { ok: false, error: "This UTR / Transaction ID has already been submitted." },
        { status: 409 }
      );
    }

    let proofUrl: string | null = null;
    if (d.proofDataUrl && /^data:image\/(png|jpeg|webp|avif);base64,/i.test(d.proofDataUrl)) {
      proofUrl = (await uploadToCloudinaryIfConfigured(d.proofDataUrl)) ?? d.proofDataUrl;
    }

    const year = todayIST().slice(0, 4);
    const rand = Math.floor(1000 + Math.random() * 9000);
    const appNo = `APP-${year}-${rand}`;

    const result = await withTenant(gym.id, async (tx) => {
      // Resolve plan name from DB if valid UUID
      let resolvedPlanName = d.planName ?? "Selected Plan";
      const uuidOk = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(d.planId);
      if (uuidOk) {
        const [p] = await tx
          .select({ name: membershipPlans.name })
          .from(membershipPlans)
          .where(and(eq(membershipPlans.id, d.planId), eq(membershipPlans.gymId, gym.id)))
          .limit(1);
        if (p) resolvedPlanName = p.name;
      }

      const [createdUser] = await tx
        .insert(users)
        .values({
          gymId: gym.id,
          name: d.name.trim(),
          phone: d.phone,
          email: normEmail,
          gender: d.gender,
          dob: d.dob,
          role: "member",
        })
        .returning({ id: users.id });

      const [createdMember] = await tx
        .insert(members)
        .values({
          gymId: gym.id,
          userId: createdUser.id,
          memberCode: appNo,
          status: "trial",
          joinedOn: d.startDate && /^\d{4}-\d{2}-\d{2}$/.test(d.startDate) ? d.startDate : todayIST(),
          source: "self-signup",
          emergencyContactJson: {
            name: d.emergencyName.trim(),
            phone: d.emergencyPhone,
            relation: d.emergencyRelation?.trim() || "Family",
          },
          medicalFlagsJson: {
            conditions: d.medicalNotes?.trim() || "",
          },
          customFieldsJson: {
            appNo,
            applicationStatus: "pending_approval",
            trainingType: d.goal,
            address: d.address.trim(),
            bloodGroup: d.bloodGroup ?? "",
            timing: d.timing ?? "",
            joinPlanId: d.planId,
            joinPlanName: resolvedPlanName,
            startDate: d.startDate || todayIST(),
            totalAmount: String(d.totalAmount),
            paidAmount: String(d.paidAmount),
            utr: d.utr,
            paymentApp: d.paymentApp ?? "UPI",
            proofUrl: proofUrl ?? "",
            qrSource: d.qrSource || "qr",
            submittedAt: new Date().toISOString(),
          },
          notes: `QR Join Request (${appNo}) · ${resolvedPlanName} · UTR: ${d.utr}`,
        })
        .returning({ id: members.id });

      // If lead with same phone exists, mark joined
      await tx
        .update(leads)
        .set({ stage: "joined" })
        .where(and(eq(leads.gymId, gym.id), eq(leads.phone, d.phone)));

      return { memberId: createdMember.id, appNo };
    });

    return NextResponse.json({ ok: true, ...result });
  } catch (err) {
    console.error("[public/join] failed", err);
    return NextResponse.json(
      { ok: false, error: "Could not submit your application. Please try again." },
      { status: 500 }
    );
  }
}
