import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth/session";
import { isDbConfigured } from "@/lib/db/client";
import { getMemberIdByUserId } from "@/lib/os/members";
import { fetchGemini, geminiText, parseGeminiJson } from "@/lib/os/gemini";
import { uploadDataUrlIfConfigured } from "@/lib/os/cloudinary";
import { saveBodyScan } from "@/lib/os/wellness";

export const runtime = "nodejs";

const MAX_IMAGE_CHARS = 5_000_000;
const RATE_LIMIT = new Map<string, { count: number; resetAt: number }>();
const RATE_LIMIT_PER_MIN = 8;

function allowed(userId: string) {
  const now = Date.now();
  const entry = RATE_LIMIT.get(userId);
  if (!entry || now > entry.resetAt) {
    RATE_LIMIT.set(userId, { count: 1, resetAt: now + 60_000 });
    return true;
  }
  if (entry.count >= RATE_LIMIT_PER_MIN) return false;
  entry.count += 1;
  return true;
}

export const BODY_SCAN_DISCLAIMER =
  "This is a rough visual estimate from a photo, not a medical measurement. It can be off by several percent depending on lighting, pose and clothing. Use it only to track direction over time. For accurate numbers use a DEXA scan or calipers with a trained professional.";

const SYSTEM_PROMPT = `You are a body-composition coach looking at progress photos for a gym member.
Estimate the member's body-fat percentage as a RANGE (never a single number) using visible cues only: waist definition, abdominal outline, muscle separation at shoulders/arms, and overall silhouette.
- Be conservative and realistic. Typical healthy ranges: men 10-22%, women 18-30%.
- If only one photo is given, widen the range by 3 percentage points. With front and side, use 2-3 points.
- Do NOT comment on attractiveness, weight, race or identity. Do NOT diagnose anything.
- Give 3-5 short observations of what is visible (posture, symmetry, areas showing muscle definition), and 2-3 practical training/nutrition focus points.
- If the photo does not show a person's torso/full body, or is too dark/blurry, return {"ok":false,"reason":"why"}.
Return ONLY strict JSON:
{"ok":true,"bfLow":15,"bfHigh":19,"confidence":"low|medium","summary":"one sentence","observations":["..."],"focus":["..."],"posture":"short note"}`;

type ScanResult = {
  bfLow: number;
  bfHigh: number;
  confidence: "low" | "medium";
  summary: string;
  observations: string[];
  focus: string[];
  posture: string;
  disclaimer: string;
};

function cleanImage(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const v = value.trim();
  if (!/^data:image\/(png|jpeg|webp);base64,/i.test(v)) return null;
  if (v.length > MAX_IMAGE_CHARS) return null;
  return v;
}

function safeNum(v: unknown, lo: number, hi: number, fallback: number): number {
  const n = Number(v);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(lo, Math.min(hi, Math.round(n * 10) / 10));
}

export async function POST(req: Request) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Please sign in" }, { status: 401 });
  if (!allowed(user.id)) return NextResponse.json({ error: "Too many scans. Wait a minute." }, { status: 429 });

  const declaredLen = Number(req.headers.get("content-length") ?? 0);
  if (declaredLen > MAX_IMAGE_CHARS * 2 + 300_000) {
    return NextResponse.json({ error: "Photos are too large (max ~4 MB each)" }, { status: 413 });
  }

  let body: { front?: unknown; side?: unknown; save?: unknown };
  try {
    body = (await req.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }

  const front = cleanImage(body.front);
  const side = cleanImage(body.side);
  if (!front && !side) {
    return NextResponse.json({ error: "Add a front photo (side photo is optional)" }, { status: 400 });
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return NextResponse.json({ error: "AI is not configured. Add GEMINI_API_KEY." }, { status: 503 });

  const parts: Record<string, unknown>[] = [{ text: SYSTEM_PROMPT }];
  if (front) parts.push({ text: "Front photo:" }, { inlineData: { mimeType: front.slice(5, front.indexOf(";")), data: front.split(",").pop() ?? "" } });
  if (side) parts.push({ text: "Side photo:" }, { inlineData: { mimeType: side.slice(5, side.indexOf(";")), data: side.split(",").pop() ?? "" } });

  let res: Response;
  let model = "gemini-3.5-flash-lite";
  try {
    const out = await fetchGemini(
      apiKey,
      {
        contents: [{ role: "user", parts }],
        generationConfig: { temperature: 0.2, maxOutputTokens: 700, responseMimeType: "application/json" },
      },
      25_000
    );
    res = out.res;
    model = out.model;
  } catch (err) {
    const timedOut = err instanceof Error && err.name === "TimeoutError";
    return NextResponse.json(
      { error: timedOut ? "AI took too long. Please try again." : "Could not reach the AI provider." },
      { status: 504 }
    );
  }

  if (!res.ok) {
    console.error("[ai/body-scan] upstream", res.status, (await res.text().catch(() => "")).slice(0, 200));
    return NextResponse.json({ error: "AI provider error. Please try again." }, { status: 502 });
  }

  const raw = geminiText(await res.json().catch(() => null));
  const parsed = parseGeminiJson<{
    ok?: unknown;
    reason?: unknown;
    bfLow?: unknown;
    bfHigh?: unknown;
    confidence?: unknown;
    summary?: unknown;
    observations?: unknown;
    focus?: unknown;
    posture?: unknown;
  }>(raw);

  if (!parsed || parsed.ok === false) {
    const reason = typeof parsed?.reason === "string" && parsed.reason.trim() ? parsed.reason.trim().slice(0, 160) : "";
    return NextResponse.json(
      { error: reason ? `Could not estimate: ${reason}` : "Could not read the photo. Use a clear, well-lit front photo from waist up or full body." },
      { status: 422 }
    );
  }

  let bfLow = safeNum(parsed.bfLow, 3, 60, 15);
  let bfHigh = safeNum(parsed.bfHigh, 3, 65, bfLow + 4);
  if (bfHigh < bfLow) [bfLow, bfHigh] = [bfHigh, bfLow];
  if (bfHigh - bfLow < 1.5) bfHigh = Math.min(65, Math.round((bfLow + 2) * 10) / 10);
  const confidence = parsed.confidence === "medium" && front && side ? "medium" : "low";
  const summary = typeof parsed.summary === "string" ? parsed.summary.slice(0, 400) : "";
  const observations = Array.isArray(parsed.observations) ? parsed.observations.filter((x): x is string => typeof x === "string").slice(0, 5).map((x) => x.slice(0, 160)) : [];
  const focus = Array.isArray(parsed.focus) ? parsed.focus.filter((x): x is string => typeof x === "string").slice(0, 3).map((x) => x.slice(0, 160)) : [];
  const posture = typeof parsed.posture === "string" ? parsed.posture.slice(0, 160) : "";

  const result: ScanResult = {
    bfLow,
    bfHigh,
    confidence,
    summary,
    observations,
    focus,
    posture,
    disclaimer: BODY_SCAN_DISCLAIMER,
  };

  let saved: { id: string; date: string } | null = null;
  if (user.gymId && isDbConfigured()) {
    try {
      const memberId = await getMemberIdByUserId(user.gymId, user.id);
      if (memberId) {
        // Uploading to Cloudinary is optional - scans still save without it.
        let frontUrl: string | null = null;
        let sideUrl: string | null = null;
        if (body.save !== false) {
          if (front) frontUrl = await uploadDataUrlIfConfigured(front, "freak-gym/body-scans").catch(() => null);
          if (side) sideUrl = await uploadDataUrlIfConfigured(side, "freak-gym/body-scans").catch(() => null);
          const row = await saveBodyScan(user.gymId, memberId, {
            frontUrl,
            sideUrl,
            bfLow,
            bfHigh,
            confidence,
            summary,
            details: { observations, focus, posture, model },
          });
          saved = { id: row.id, date: row.date };
        }
      }
    } catch (err) {
      console.error("[ai/body-scan] save failed", (err as Error)?.message);
    }
  }

  return NextResponse.json({ result, saved, model });
}
