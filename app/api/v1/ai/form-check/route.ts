import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth/session";

export const runtime = "nodejs";

const MAX_IMAGE_CHARS = 6_000_000;
const MAX_EXERCISE_CHARS = 120;
const UPSTREAM_TIMEOUT_MS = 45_000;

const RATE_LIMIT = new Map<string, { count: number; resetAt: number }>();
const RATE_LIMIT_PER_MIN = 8;

function checkRateLimit(userId: string) {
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

const SYSTEM_PROMPT = `You are a certified strength coach reviewing exercise form from a single photo for a gym app.
Rules:
- Only comment on what is actually visible. If the angle/position is unclear, say so in "unclear".
- Focus on: body alignment, joint angles, balance, grip/bar path, breathing cues, and safety risks.
- Be conservative: never encourage going heavier through bad form. Suggest regressions when in doubt.
- No medical diagnosis. If pain/injury risk is visible, advise stopping and consulting a trainer/doctor.
- Return ONLY strict JSON, no markdown:
{"exercise":"Squat","visible":true,"score":7,"good":["..."],"fix":["..."],"unclear":"...","safety":"..."}`;

type FormCheck = {
  exercise: string;
  visible: boolean;
  score: number | null;
  good: string[];
  fix: string[];
  unclear: string | null;
  safety: string | null;
};

function clampCheck(raw: unknown): FormCheck | null {
  const o = (raw ?? {}) as Record<string, unknown>;
  const exercise = typeof o.exercise === "string" ? o.exercise.trim().slice(0, 80) : "";
  const visible = o.visible === true;
  const scoreRaw = Number(o.score);
  const score = Number.isFinite(scoreRaw) ? Math.max(1, Math.min(10, Math.round(scoreRaw))) : null;
  const list = (v: unknown) =>
    Array.isArray(v)
      ? v.filter((x): x is string => typeof x === "string").map((x) => x.trim().slice(0, 220)).filter(Boolean).slice(0, 6)
      : [];
  const good = list(o.good);
  const fix = list(o.fix);
  const unclear = typeof o.unclear === "string" && o.unclear.trim() ? o.unclear.trim().slice(0, 300) : null;
  const safety = typeof o.safety === "string" && o.safety.trim() ? o.safety.trim().slice(0, 300) : null;
  if (!exercise && good.length === 0 && fix.length === 0 && !unclear) return null;
  return { exercise, visible, score, good, fix, unclear, safety };
}

export async function POST(req: Request) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Please sign in" }, { status: 401 });
  if (!checkRateLimit(user.id)) {
    return NextResponse.json({ error: "Too many requests. Wait a minute." }, { status: 429 });
  }

  let body: { image?: unknown; images?: unknown; mimeType?: unknown; exercise?: unknown };
  try {
    body = (await req.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const exerciseName = typeof body.exercise === "string" ? body.exercise.trim() : "Unknown exercise";
  const mimeType =
    typeof body.mimeType === "string" && /^image\/(jpeg|png|webp|heic)$/.test(body.mimeType)
      ? body.mimeType
      : "image/jpeg";

  // Single photo OR video frames (images[1..4]) from the video form-check.
  const rawImages: string[] = [];
  if (typeof body.image === "string" && body.image) rawImages.push(body.image);
  if (Array.isArray(body.images)) {
    for (const item of body.images) {
      if (typeof item === "string" && item) rawImages.push(item);
    }
  }
  const images = rawImages.slice(0, 4).map((img) => (img.includes(",") ? img.split(",").pop() ?? "" : img));

  if (images.length === 0) return NextResponse.json({ error: "Send an exercise photo" }, { status: 400 });
  if (images.some((img) => img.length > MAX_IMAGE_CHARS)) {
    return NextResponse.json({ error: "Photo bahut badi hai (max ~4.5MB)" }, { status: 413 });
  }
  if (exerciseName.length > MAX_EXERCISE_CHARS) {
    return NextResponse.json({ error: "Exercise naam bahut lamba hai" }, { status: 413 });
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return NextResponse.json({ error: "AI form-check is not configured. Add GEMINI_API_KEY." }, { status: 503 });
  }

  const model = process.env.GEMINI_MODEL?.trim() || "gemini-flash-latest";
  const multiNote =
    images.length > 1
      ? " Multiple frames from one short video are provided IN SEQUENCE (start to end of the rep) — judge movement consistency across frames."
      : "";

  let res: Response;
  const doFetch = () =>
    fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: SYSTEM_PROMPT }] },
          contents: [
            {
              role: "user",
              parts: [
                { text: `Review the form in this photo for: ${exerciseName}.${multiNote}` },
                ...images.map((data) => ({ inlineData: { mimeType, data } })),
              ],
            },
          ],
          generationConfig: { temperature: 0.2, maxOutputTokens: 800, responseMimeType: "application/json" },
        }),
        signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
      }
    );

  try {
    res = await doFetch();
    if (!res.ok && (res.status === 503 || res.status === 429)) {
      await res.text().catch(() => {});
      await new Promise((r) => setTimeout(r, 1500));
      res = await doFetch();
    }
  } catch (err) {
    const timedOut = err instanceof Error && err.name === "TimeoutError";
    return NextResponse.json(
      { error: timedOut ? "AI took too long. Try again." : "Could not reach AI provider." },
      { status: 504 }
    );
  }

  if (!res.ok) {
    const detail = (await res.text()).slice(0, 300);
    console.error("[ai/form-check] upstream", res.status, detail);
    return NextResponse.json({ error: "AI provider error. Try again." }, { status: 502 });
  }

  const data = (await res.json()) as {
    candidates?: { content?: { parts?: { text?: string }[] } }[];
  };
  const rawText = data.candidates?.[0]?.content?.parts?.map((p) => p.text ?? "").join("").trim() ?? "";

  try {
    let jsonText = rawText.replace(/^```json\s*/i, "").replace(/```$/i, "").trim();
    if (!jsonText.startsWith("{")) {
      const m = jsonText.match(/\{[\s\S]*\}/);
      if (m) jsonText = m[0];
    }
    const parsed = JSON.parse(jsonText) as unknown;
    const check = clampCheck(parsed);
    if (!check) throw new Error("empty");
    return NextResponse.json({ check, model });
  } catch {
    return NextResponse.json(
      { error: "Form was not clear from the photo. Use a side angle showing the full body." },
      { status: 422 }
    );
  }
}
