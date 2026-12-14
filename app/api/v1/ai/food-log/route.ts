import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth/session";

export const runtime = "nodejs";

const MAX_IMAGE_CHARS = 6_000_000; // ~4.5 MB binary
const MAX_TRANSCRIPT = 600;
const UPSTREAM_TIMEOUT_MS = 45_000;

const RATE_LIMIT = new Map<string, { count: number; resetAt: number }>();
const RATE_LIMIT_PER_MIN = 12;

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

const SYSTEM_PROMPT = `You are an Indian food recognition and portion estimator for a gym app.
Given a meal photo or a short spoken/text description, return the foods and a realistic estimate.
Rules:
- Use Indian household portions (katori, roti, glass, piece). qty = number of those servings.
- Estimate calories (kcal) and protein (g) conservatively for each item.
- If the image is unclear or not food, return {"items": []}.
- Never invent more than 8 items.
- Return ONLY strict JSON, no markdown: {"items":[{"name":"2 roti + dal","qty":1,"kcal":300,"protein":12}]}`;

type Item = { name: string; qty: number; kcal: number; protein: number };

function clampItems(raw: unknown): Item[] {
  const list = Array.isArray(raw) ? raw : [];
  return list
    .slice(0, 8)
    .map((r) => {
      const o = (r ?? {}) as Record<string, unknown>;
      const name = typeof o.name === "string" ? o.name.trim().slice(0, 120) : "";
      const qty = Math.max(0.25, Math.min(10, Number(o.qty) || 1));
      const kcal = Math.max(0, Math.min(3000, Math.round(Number(o.kcal) || 0)));
      const protein = Math.max(0, Math.min(300, Math.round((Number(o.protein) || 0) * 10) / 10));
      return { name, qty, kcal, protein };
    })
    .filter((i) => i.name.length >= 2 && i.kcal > 0);
}

export async function POST(req: Request) {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Please sign in" }, { status: 401 });
  }
  if (!checkRateLimit(user.id)) {
    return NextResponse.json({ error: "Too many requests. Wait a minute." }, { status: 429 });
  }

  let body: { image?: unknown; mimeType?: unknown; transcript?: unknown };
  try {
    body = (await req.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const image = typeof body.image === "string" ? body.image : "";
  const transcript = typeof body.transcript === "string" ? body.transcript.trim() : "";
  const mimeType =
    typeof body.mimeType === "string" && /^image\/(jpeg|png|webp|heic)$/.test(body.mimeType)
      ? body.mimeType
      : "image/jpeg";

  if (!image && !transcript) {
    return NextResponse.json({ error: "Photo ya description bhejo" }, { status: 400 });
  }
  if (image.length > MAX_IMAGE_CHARS) {
    return NextResponse.json({ error: "Photo bahut badi hai (max ~4.5MB)" }, { status: 413 });
  }
  if (transcript.length > MAX_TRANSCRIPT) {
    return NextResponse.json({ error: "Description bahut lambi hai" }, { status: 413 });
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return NextResponse.json(
      { error: "AI food log is not configured. Add GEMINI_API_KEY." },
      { status: 503 }
    );
  }

  const model = process.env.GEMINI_MODEL?.trim() || "gemini-flash-latest";
  const parts: Record<string, unknown>[] = [{ text: SYSTEM_PROMPT }];
  if (image) {
    const base64 = image.includes(",") ? image.split(",").pop() ?? "" : image;
    parts.push({ inlineData: { mimeType, data: base64 } });
  }
  if (transcript) {
    parts.push({ text: `Meal description: "${transcript}"` });
  }

  let res: Response;
  try {
    res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
        body: JSON.stringify({
          contents: [{ role: "user", parts }],
          generationConfig: {
            temperature: 0.2,
            maxOutputTokens: 700,
            responseMimeType: "application/json",
          },
        }),
        signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
      }
    );
  } catch (err) {
    const timedOut = err instanceof Error && err.name === "TimeoutError";
    return NextResponse.json(
      { error: timedOut ? "AI took too long. Try again." : "Could not reach AI provider." },
      { status: 504 }
    );
  }

  if (!res.ok) {
    const detail = (await res.text()).slice(0, 300);
    console.error("[ai/food-log] upstream", res.status, detail);
    return NextResponse.json({ error: "AI provider error. Try again." }, { status: 502 });
  }

  const data = (await res.json()) as {
    candidates?: { content?: { parts?: { text?: string }[] } }[];
  };
  const raw = data.candidates?.[0]?.content?.parts?.map((p) => p.text ?? "").join("").trim() ?? "";

  let items: Item[] = [];
  try {
    const jsonText = raw.replace(/^```json\s*/i, "").replace(/```$/i, "").trim();
    const parsed = JSON.parse(jsonText) as { items?: unknown };
    items = clampItems(parsed.items);
  } catch {
    return NextResponse.json(
      { error: "Meal samajh nahi aaya. Photo clear karke ya short description likh ke try karo." },
      { status: 422 }
    );
  }

  if (items.length === 0) {
    return NextResponse.json(
      { error: "Koi food detect nahi hua. Clear photo ya description try karo." },
      { status: 422 }
    );
  }

  return NextResponse.json({ items, model });
}
