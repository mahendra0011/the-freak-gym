import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth/session";
import { fetchGemini } from "@/lib/os/gemini";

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

/** Keyword fallback estimator for text descriptions when Gemini is unavailable. */
const KEYWORD_FOODS: { re: RegExp; name: string; kcal: number; protein: number }[] = [
  { re: /roti|chapati/, name: "Roti", kcal: 105, protein: 3 },
  { re: /dal|lentil/, name: "Dal (1 katori)", kcal: 180, protein: 9 },
  { re: /chaas|buttermilk|lassi/, name: "Chaas (1 glass)", kcal: 60, protein: 3 },
  { re: /paneer/, name: "Paneer (100g)", kcal: 260, protein: 18 },
  { re: /chicken/, name: "Chicken (120g)", kcal: 230, protein: 24 },
  { re: /egg|anda/, name: "Egg (1 pc)", kcal: 78, protein: 6.5 },
  { re: /banana|kela/, name: "Banana", kcal: 105, protein: 1 },
  { re: /rice|chawal/, name: "Cooked rice (1 katori)", kcal: 195, protein: 3 },
  { re: /poha/, name: "Poha (1 katori)", kcal: 260, protein: 6 },
  { re: /idli/, name: "Idli (1 pc)", kcal: 65, protein: 2 },
  { re: /dosa/, name: "Dosa", kcal: 180, protein: 4 },
  { re: /curd|dahi|yogurt/, name: "Curd (1 katori)", kcal: 95, protein: 5 },
  { re: /milk|doodh/, name: "Milk (1 glass)", kcal: 120, protein: 6 },
  { re: /soya/, name: "Soya sabzi (100g)", kcal: 180, protein: 20 },
  { re: /chana|sprouts/, name: "Chana/sprouts (1 katori)", kcal: 150, protein: 9 },
  { re: /whey|protein shake/, name: "Whey protein (1 scoop)", kcal: 120, protein: 24 },
  { re: /paratha/, name: "Paratha", kcal: 340, protein: 7 },
  { re: /sabzi|vegetable/, name: "Sabzi (1 katori)", kcal: 120, protein: 4 },
];

function keywordEstimate(transcript: string): Item[] {
  const text = transcript.toLowerCase();
  const items: Item[] = [];
  for (const f of KEYWORD_FOODS) {
    const m = text.match(new RegExp(`(\\d+)\\s*(?:x\\s*)?[^.,;]*?(?:${f.re.source})`));
    if (m) {
      const qty = Math.max(1, Math.min(10, parseInt(m[1], 10) || 1));
      items.push({ name: f.name, qty, kcal: f.kcal, protein: f.protein });
    } else if (f.re.test(text)) {
      items.push({ name: f.name, qty: 1, kcal: f.kcal, protein: f.protein });
    }
  }
  return items.slice(0, 8);
}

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

  // Reject oversized bodies BEFORE parsing (image max ~4.5MB + overhead).
  const declaredLen = Number(req.headers.get("content-length") ?? 0);
  if (declaredLen > MAX_IMAGE_CHARS + 262_144) {
    return NextResponse.json({ error: "Request too large" }, { status: 413 });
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
    return NextResponse.json({ error: "Send a photo or a description" }, { status: 400 });
  }
  if (image.length > MAX_IMAGE_CHARS) {
    return NextResponse.json({ error: "Photo is too large (max ~4.5MB)" }, { status: 413 });
  }
  if (transcript.length > MAX_TRANSCRIPT) {
    return NextResponse.json({ error: "Description is too long" }, { status: 413 });
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return NextResponse.json(
      { error: "AI food log is not configured. Add GEMINI_API_KEY." },
      { status: 503 }
    );
  }

  // Personalised learning: feed the member's recent thali corrections back as
  // few-shot examples so portions get closer to how they actually eat.
  let learnedBlock = "";
  if (image && user.gymId) {
    try {
      const { isDbConfigured } = await import("@/lib/db/client");
      const { getMemberIdByUserId } = await import("@/lib/os/members");
      const { recentThaliCorrections } = await import("@/lib/os/wellness");
      if (isDbConfigured()) {
        const memberId = await getMemberIdByUserId(user.gymId, user.id);
        if (memberId) {
          const corrections = await recentThaliCorrections(user.gymId, memberId, 5);
          if (corrections.length > 0) {
            const lines = corrections.map((c) => {
              const pred = c.predicted.map((i) => `${i.name} x${i.qty} (${i.kcal} kcal)`).join(", ") || "nothing";
              const corr = c.corrected.map((i) => `${i.name} x${i.qty} (${i.kcal} kcal, ${i.protein} g protein)`).join(", ");
              return `- AI guessed [${pred}] but the member corrected it to [${corr}].`;
            });
            learnedBlock = `\n\nLearned corrections from this member (match these portion habits when similar foods appear; if a correction says the member's usual portion is smaller, use the smaller amount):\n${lines.join("\n")}`;
          }
        }
      }
    } catch {
      // learning is best effort
    }
  }

  const parts: Record<string, unknown>[] = [{ text: SYSTEM_PROMPT + learnedBlock }];
  if (image) {
    const base64 = image.includes(",") ? image.split(",").pop() ?? "" : image;
    parts.push({ inlineData: { mimeType, data: base64 } });
  }
  if (transcript) {
    parts.push({ text: `Meal description: "${transcript}"` });
  }

  let res: Response;
  let model = "gemini-3.5-flash-lite";
  try {
    const out = await fetchGemini(apiKey, {
      contents: [{ role: "user", parts }],
      generationConfig: {
        temperature: 0.2,
        maxOutputTokens: 700,
        responseMimeType: "application/json",
      },
    }, UPSTREAM_TIMEOUT_MS);
    res = out.res;
    model = out.model;
  } catch (err) {
    const timedOut = err instanceof Error && err.name === "TimeoutError";
    if (!image && transcript) {
      const fb = keywordEstimate(transcript);
      if (fb.length) return NextResponse.json({ items: fb, model: "fallback" });
    }
    return NextResponse.json(
      { error: timedOut ? "AI took too long. Try again." : "Could not reach AI provider." },
      { status: 504 }
    );
  }

  if (!res.ok) {
    const detail = (await res.text()).slice(0, 300);
    console.error("[ai/food-log] upstream", res.status, detail);
    if (!image && transcript) {
      const fb = keywordEstimate(transcript);
      if (fb.length) return NextResponse.json({ items: fb, model: "fallback" });
    }
    return NextResponse.json({ error: "AI provider error. Try again." }, { status: 502 });
  }

  const data = (await res.json()) as {
    candidates?: { content?: { parts?: { text?: string }[] } }[];
  };
  const raw = data.candidates?.[0]?.content?.parts?.map((p) => p.text ?? "").join("").trim() ?? "";

  let items: Item[] = [];
  try {
    let jsonText = raw.replace(/^```json\s*/i, "").replace(/```$/i, "").trim();
    if (!jsonText.startsWith("{")) {
      const m = jsonText.match(/\{[\s\S]*\}/);
      if (m) jsonText = m[0];
    }
    const parsed = JSON.parse(jsonText) as { items?: unknown };
    items = clampItems(parsed.items);
  } catch {
    console.error("[ai/food-log] unparseable response:", raw.slice(0, 300));
    if (!image && transcript) {
      const fb = keywordEstimate(transcript);
      if (fb.length) return NextResponse.json({ items: fb, model: "fallback" });
    }
    return NextResponse.json(
      { error: "Could not understand the meal. Try a clearer photo or a short description." },
      { status: 422 }
    );
  }

  if (items.length === 0) {
    return NextResponse.json(
      { error: "No food detected. Try a clear photo or description." },
      { status: 422 }
    );
  }

  // Best-effort raw AI artifact in Mongo (flexible payload; Postgres food
  // logs remain authoritative once the member confirms them).
  if (user.gymId) {
    const { saveAiArtifact } = await import("@/lib/os/mongo");
    void saveAiArtifact({
      kind: "food-log",
      gymId: user.gymId,
      memberId: user.id,
      payload: { items, model, hasImage: Boolean(image), transcriptLength: transcript.length },
    });
  }

  return NextResponse.json({ items, model });
}
