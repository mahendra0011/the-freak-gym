import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth/session";
import { isDbConfigured } from "@/lib/db/client";
import { getMemberIdByUserId } from "@/lib/os/members";
import { fetchGemini } from "@/lib/os/gemini";
import { geminiText, parseGeminiJson } from "@/lib/os/gemini";
import { recentThaliCorrections, type ThaliItem } from "@/lib/os/wellness";

export const runtime = "nodejs";

const MAX_IMAGE_CHARS = 5_000_000;
const UPSTREAM_TIMEOUT_MS = 40_000;
const RATE_LIMIT = new Map<string, { count: number; resetAt: number }>();
const RATE_LIMIT_PER_MIN = 12;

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

const SYSTEM_PROMPT = `You are an Indian thali photo scanner for a gym app. Identify each food item on the plate and estimate its portions.
Rules:
- Use Indian household portions: roti/chapati, katori (small bowl), glass, piece, slice.
- qty = number of those servings visible in the photo (0.25 to 10).
- kcal and protein are PER ONE SERVING (not multiplied by qty). Be realistic and slightly conservative with ghee/oil.
- Separately list breads, rice, dal, sabzi, paneer, curd, salad, chutney, sweets and drinks when visible.
- If the photo is not a meal or is too blurry, return {"items": [], "note": "why"}.
- NEVER invent more than 8 items.
- If the member's learned corrections are provided, follow their usual portion pattern for similar foods.
Return ONLY strict JSON: {"items":[{"name":"2 roti + dal","qty":1,"kcal":300,"protein":12}],"note":""}`;

function clampItems(raw: unknown): ThaliItem[] {
  const list = Array.isArray(raw) ? raw : [];
  return list
    .slice(0, 8)
    .map((r) => {
      const o = (r ?? {}) as Record<string, unknown>;
      const name = typeof o.name === "string" ? o.name.trim().slice(0, 80) : "";
      const qty = Math.max(0.25, Math.min(10, Number(o.qty) || 1));
      const kcal = Math.max(0, Math.min(3000, Math.round(Number(o.kcal) || 0)));
      const protein = Math.max(0, Math.min(300, Math.round((Number(o.protein) || 0) * 10) / 10));
      return { name, qty: Math.round(qty * 100) / 100, kcal, protein };
    })
    .filter((i) => i.name.length >= 2 && i.kcal > 0);
}

export async function POST(req: Request) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Please sign in" }, { status: 401 });
  if (!allowed(user.id)) return NextResponse.json({ error: "Too many scans. Wait a minute." }, { status: 429 });

  const declaredLen = Number(req.headers.get("content-length") ?? 0);
  if (declaredLen > MAX_IMAGE_CHARS + 262_144) {
    return NextResponse.json({ error: "Photo is too large (max ~3.5 MB)" }, { status: 413 });
  }

  let body: { image?: unknown; mimeType?: unknown; description?: unknown };
  try {
    body = (await req.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }

  const image = typeof body.image === "string" ? body.image : "";
  const description = typeof body.description === "string" ? body.description.trim().slice(0, 300) : "";
  const mimeType =
    typeof body.mimeType === "string" && /^image\/(jpeg|png|webp)$/.test(body.mimeType) ? body.mimeType : "image/jpeg";

  if (!image) return NextResponse.json({ error: "Add a photo of your thali first" }, { status: 400 });
  if (image.length > MAX_IMAGE_CHARS) return NextResponse.json({ error: "Photo is too large (max ~3.5 MB)" }, { status: 413 });
  if (!/^data:image\/(png|jpeg|webp);base64,/i.test(image)) {
    return NextResponse.json({ error: "Send a PNG, JPEG or WebP photo" }, { status: 400 });
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return NextResponse.json({ error: "AI is not configured. Add GEMINI_API_KEY." }, { status: 503 });

  // Personalised learning: pass the member's recent corrections as few-shot examples.
  let learnedBlock = "";
  try {
    if (user.gymId && isDbConfigured()) {
      const memberId = await getMemberIdByUserId(user.gymId, user.id);
      if (memberId) {
        const corrections = await recentThaliCorrections(user.gymId, memberId, 5);
        if (corrections.length > 0) {
          const lines = corrections.map((c) => {
            const pred = c.predicted.map((i) => `${i.name} x${i.qty} (${i.kcal} kcal)`).join(", ") || "nothing";
            const corr = c.corrected.map((i) => `${i.name} x${i.qty} (${i.kcal} kcal, ${i.protein} g protein)`).join(", ");
            return `- Earlier scan${c.description ? ` ("${c.description.slice(0, 80)}")` : ""}: AI guessed [${pred}] but the member corrected it to [${corr}].`;
          });
          learnedBlock = `\n\nLearned corrections from this member (match these portion habits when similar foods appear):\n${lines.join("\n")}`;
        }
      }
    }
  } catch {
    // learning is best effort - scanning still works without it
  }

  const base64 = image.split(",").pop() ?? "";
  const parts: Record<string, unknown>[] = [
    { text: SYSTEM_PROMPT + learnedBlock },
    { inlineData: { mimeType, data: base64 } },
  ];
  if (description) parts.push({ text: `Member note about this meal: "${description}"` });

  let res: Response;
  let model = "gemini-3.5-flash-lite";
  try {
    const out = await fetchGemini(
      apiKey,
      {
        contents: [{ role: "user", parts }],
        generationConfig: { temperature: 0.2, maxOutputTokens: 700, responseMimeType: "application/json" },
      },
      UPSTREAM_TIMEOUT_MS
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
    const detail = (await res.text()).slice(0, 200);
    console.error("[ai/thali] upstream", res.status, detail);
    return NextResponse.json({ error: "AI provider error. Please try again." }, { status: 502 });
  }

  const raw = geminiText(await res.json().catch(() => null));
  const parsed = parseGeminiJson<{ items?: unknown; note?: unknown }>(raw);
  const items = clampItems(parsed?.items);
  if (!parsed || items.length === 0) {
    const note = typeof parsed?.note === "string" && parsed.note.trim() ? parsed.note.trim().slice(0, 160) : "";
    return NextResponse.json(
      { error: note ? `No food detected: ${note}` : "No food detected. Try a clearer, top-down photo of the thali." },
      { status: 422 }
    );
  }

  return NextResponse.json({ items, model, learned: learnedBlock.length > 0 });
}
