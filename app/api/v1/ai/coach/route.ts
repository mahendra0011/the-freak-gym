import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { getSessionUser } from "@/lib/auth/session";
import { isDbConfigured, withTenant } from "@/lib/db/client";
import { memberGoals, nutritionTargets } from "@/lib/db/schema";
import { getMemberIdByUserId } from "@/lib/os/members";
import { fetchGemini } from "@/lib/os/gemini";

export const runtime = "nodejs";

const BASE_PROMPT = `You are FitForge / The Freak Gym's AI Fitness & Indian Nutrition Coach.
- Focus on practical Indian food (roti, dal, paneer, sabzi, poha, idli, soya, chana, dahi) with katori/roti/glass portions.
- Never generate diets below 1200 kcal (women) or 1500 kcal (men).
- Respect every listed allergy as a hard block: never suggest that food or a close variant.
- For medical conditions (diabetes, PCOS, thyroid, hypertension, kidney, pregnancy) stay conservative and advise a doctor.
- Do not give medical diagnoses.
- Keep answers concise, structured, and actionable.`;

const MAX_PROMPT_CHARS = 2000;
const MAX_HISTORY = 12;
const UPSTREAM_TIMEOUT_MS = 45_000;

const RATE_LIMIT = new Map<string, { count: number; resetAt: number }>();
const RATE_LIMIT_PER_MIN = 20;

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

type HistoryTurn = { role: "user" | "model"; text: string };

type Profile = {
  goal?: string | null;
  dietType?: string | null;
  allergies?: string | null;
  conditions?: string | null;
  budget?: number | null;
  calories?: number | null;
  proteinG?: number | null;
};

async function loadProfile(userId: string, gymId: string | null): Promise<Profile> {
  if (!gymId || !isDbConfigured()) return {};
  try {
    const memberId = await getMemberIdByUserId(gymId, userId);
    if (!memberId) return {};
    return await withTenant(gymId, async (tx) => {
      const [goal] = await tx
        .select()
        .from(memberGoals)
        .where(eq(memberGoals.memberId, memberId))
        .limit(1);
      const [target] = await tx
        .select({
          calories: nutritionTargets.calories,
          proteinG: nutritionTargets.proteinG,
        })
        .from(nutritionTargets)
        .where(eq(nutritionTargets.memberId, memberId))
        .limit(1);
      return {
        goal: goal?.goal ?? null,
        dietType: goal?.dietType ?? null,
        allergies: goal?.allergies ?? null,
        conditions: goal?.conditions ?? null,
        budget: goal?.budget ?? null,
        calories: target?.calories ?? null,
        proteinG: target?.proteinG ?? null,
      };
    });
  } catch {
    return {};
  }
}

function profileBlock(profile: Profile): string {
  const lines = [
    profile.goal ? `Goal: ${profile.goal}` : null,
    profile.dietType ? `Diet type: ${profile.dietType}` : null,
    profile.allergies ? `ALLERGIES (hard block): ${profile.allergies}` : null,
    profile.conditions ? `Medical conditions: ${profile.conditions}` : null,
    profile.budget ? `Daily food budget: ₹${profile.budget}` : null,
    profile.calories ? `Daily calorie target: ${profile.calories} kcal` : null,
    profile.proteinG ? `Daily protein target: ${profile.proteinG} g` : null,
  ].filter(Boolean);
  return lines.length
    ? `\n\nMember profile (always honour this):\n${lines.join("\n")}`
    : "";
}

/** Deterministic fallback when Gemini is unavailable (503/timeout) — never a dead error. */
function allergenTokens(profile: Profile): string[] {
  return (profile.allergies ?? "")
    .split(/[,;]/)
    .map((a) => a.trim().toLowerCase().replace(/s$/, ""))
    .filter((a) => a.length >= 3);
}

function replyMentionsAllergen(reply: string, profile: Profile): boolean {
  const lower = reply.toLowerCase();
  return allergenTokens(profile).some((a) => lower.includes(a));
}

function fallbackReply(profile: Profile, prompt: string): string {
  const kcal = profile.calories ?? 2000;
  const protein = profile.proteinG ?? Math.round((kcal * 0.25) / 4);
  const diet = profile.dietType ?? "veg";
  const allergyNote = profile.allergies ? ` Allergies noted (${profile.allergies}) — those foods are excluded.` : "";
  const medical = profile.conditions
    ? ` With ${profile.conditions}, keep it conservative and confirm changes with your doctor/coach.`
    : "";
  const eggAllergy = allergenTokens(profile).includes("egg");
  const eggOk = !eggAllergy && diet !== "veg" && diet !== "vegan";
  return [
    `AI coach is briefly busy — here is a safe starter plan from your profile:`,
    ``,
    `Target: ~${kcal} kcal/day · ~${protein} g protein · ${diet} diet.${allergyNote}${medical}`,
    ``,
    `Sample day (Indian, katori-based):`,
    eggOk
      ? `• Breakfast: poha/upma (1 katori) + sprouts chaat or 2 boiled eggs`
      : `• Breakfast: poha/upma (1 katori) + sprouts chaat + curd`,
    `• Lunch: 2 roti + 1 katori dal + 1 katori sabzi + curd`,
    `• Snack: roasted chana (30g) or buttermilk (1 glass)`,
    `• Dinner: khichdi/soya sabzi (1.5 katori) + roti if hungry`,
    ``,
    `Your question: "${prompt.slice(0, 120)}" — the AI coach will give a detailed answer in a moment; try again shortly.`,
  ].join("\n");
}

function parseHistory(value: unknown): HistoryTurn[] {
  if (!Array.isArray(value)) return [];
  // Client-supplied "model" turns are DROPPED: a member can fabricate fake
  // assistant agreement ("you said eggs are fine") to weaken the allergen
  // hard-block. Only user turns are forwarded, as plain user context.
  return value
    .flatMap((turn): HistoryTurn[] => {
      if (!turn || typeof turn !== "object") return [];
      const role = (turn as { role?: unknown }).role;
      const text = (turn as { text?: unknown }).text;
      if (role !== "user" || typeof text !== "string") return [];
      const clean = text.trim().slice(0, 1000);
      return clean ? [{ role: "user" as const, text: clean }] : [];
    })
    .slice(-MAX_HISTORY);
}

export async function POST(req: Request) {
  try {
    const user = await getSessionUser();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    if (!checkRateLimit(user.id)) {
      return NextResponse.json(
        { error: "Rate limit exceeded. Please wait a minute." },
        { status: 429 }
      );
    }

    let body: { prompt?: unknown; history?: unknown };
    try {
      body = (await req.json()) as { prompt?: unknown; history?: unknown };
    } catch {
      return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
    }

    const prompt = typeof body.prompt === "string" ? body.prompt.trim() : "";
    if (!prompt) {
      return NextResponse.json({ error: "Prompt is required" }, { status: 400 });
    }
    if (prompt.length > MAX_PROMPT_CHARS) {
      return NextResponse.json(
        { error: `Prompt too long (max ${MAX_PROMPT_CHARS} characters)` },
        { status: 413 }
      );
    }

    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      return NextResponse.json(
        { error: "AI coach is not configured. Add GEMINI_API_KEY to the environment." },
        { status: 503 }
      );
    }

    const profile = await loadProfile(user.id, user.gymId);
    const history = parseHistory(body.history);

    const contents = [
      ...history.map((turn) => ({
        role: turn.role,
        parts: [{ text: turn.text }],
      })),
      {
        role: "user" as const,
        parts: [{ text: `${prompt}${profileBlock(profile)}` }],
      },
    ];

    let res: Response;
    let model = "gemini-flash-latest";
    try {
      const out = await fetchGemini(apiKey, {
        systemInstruction: { parts: [{ text: BASE_PROMPT }] },
        contents,
        generationConfig: {
          temperature: 0.6,
          maxOutputTokens: 1024,
        },
      }, UPSTREAM_TIMEOUT_MS);
      res = out.res;
      model = out.model;
    } catch (err) {
      const timedOut = err instanceof Error && err.name === "TimeoutError";
      console.error("[ai/coach] upstream unreachable", timedOut ? "timeout" : (err as Error)?.message);
      return NextResponse.json({ reply: fallbackReply(profile, prompt), model: "fallback" });
    }

    if (!res.ok) {
      const detail = (await res.text()).slice(0, 300);
      console.error("[ai/coach] upstream error", res.status, detail);
      return NextResponse.json({ reply: fallbackReply(profile, prompt), model: "fallback" });
    }

    const data = (await res.json()) as {
      candidates?: { content?: { parts?: { text?: string }[] } }[];
    };
    const reply =
      data.candidates?.[0]?.content?.parts?.map((p) => p.text ?? "").join("").trim() ||
      "Sorry, could not generate a response right now.";

    // Deterministic allergen guardrail (prompt-only rules are not enough):
    // never relay a reply that mentions a food on the member's allergy list.
    if (replyMentionsAllergen(reply, profile)) {
      return NextResponse.json({
        reply:
          "I can't suggest that — it mentions a food from your allergy list. Please pick from your approved diet plan, or ask your coach for a safe alternative.",
        model,
      });
    }

    return NextResponse.json({ reply, model });
  } catch (err) {
    console.error("[ai/coach] failed", err);
    return NextResponse.json({ error: "AI coach failed. Please try again." }, { status: 500 });
  }
}
