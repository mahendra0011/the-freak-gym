import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth/session";
import { isDbConfigured } from "@/lib/db/client";
import { fetchGemini, geminiText } from "@/lib/os/gemini";
import { computeMemberBriefs } from "@/lib/os/ownerBrief";

export const runtime = "nodejs";

const RATE_LIMIT = new Map<string, { count: number; resetAt: number }>();
const RATE_LIMIT_PER_MIN = 10;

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

const ROLE_PROMPT = `You are a gym owner's operations copilot. You are given deterministic member signals computed from gym data.
For each member, write an 8-14 word "headline" a busy owner can scan and a 1-2 sentence "action" that is specific, warm and practical (call, WhatsApp, free PT session, diet check, injury follow-up).
Do not invent facts that are not in the signals. Never give medical diagnoses.
Return ONLY strict JSON: {"briefs":[{"memberId":"...","headline":"...","action":"..."}],"summary":"one sentence about the gym's biggest retention priority today"}`;

export async function POST(req: Request) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Please sign in" }, { status: 401 });
  if (!user.gymId) return NextResponse.json({ error: "No gym assigned" }, { status: 400 });
  if (user.role !== "owner" && user.role !== "staff") {
    return NextResponse.json({ error: "Only the gym owner can view member briefs" }, { status: 403 });
  }
  if (!isDbConfigured()) return NextResponse.json({ error: "Database is not configured" }, { status: 503 });
  if (!allowed(user.id)) return NextResponse.json({ error: "Too many requests. Wait a minute." }, { status: 429 });

  let briefs;
  try {
    briefs = await computeMemberBriefs(user.gymId, 10);
  } catch (err) {
    console.error("[ai/owner-brief] compute failed", (err as Error)?.message);
    return NextResponse.json({ error: "Could not load member signals" }, { status: 500 });
  }

  if (briefs.length === 0) {
    return NextResponse.json({ briefs: [], summary: "No members need attention right now. Retention looks healthy.", model: "rules" });
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return NextResponse.json({
      briefs: briefs.map((b) => ({ memberId: b.memberId, headline: b.signals[0] ?? "Follow up", action: b.suggestion })),
      summary: "AI polish is off (no GEMINI_API_KEY). Showing rule-based briefs.",
      model: "rules",
    });
  }

  const payload = briefs.map((b) => ({ memberId: b.memberId, name: b.name, signals: b.signals, suggestion: b.suggestion, priority: b.priority }));
  try {
    const { res, model } = await fetchGemini(
      apiKey,
      {
        systemInstruction: { parts: [{ text: ROLE_PROMPT }] },
        contents: [{ role: "user", parts: [{ text: JSON.stringify(payload) }] }],
        generationConfig: { temperature: 0.3, maxOutputTokens: 1400, responseMimeType: "application/json" },
      },
      25_000
    );
    if (!res.ok) {
      return NextResponse.json({
        briefs: briefs.map((b) => ({ memberId: b.memberId, headline: b.signals[0] ?? "Follow up", action: b.suggestion })),
        summary: "AI polish failed, showing rule-based briefs.",
        model: "rules",
      });
    }
    const raw = geminiText(await res.json().catch(() => null));
    let parsed: { briefs?: { memberId?: string; headline?: string; action?: string }[]; summary?: string } | null = null;
    try {
      const t = raw.replace(/^\s*```(?:json)?\s*/i, "").replace(/\s*```\s*$/i, "").trim();
      parsed = JSON.parse(t);
    } catch {
      const m = raw.match(/\{[\s\S]*\}/);
      if (m) {
        try {
          parsed = JSON.parse(m[0]);
        } catch {
          parsed = null;
        }
      }
    }
    const byId = new Map((parsed?.briefs ?? []).map((x) => [x.memberId, x]));
    const merged = briefs.map((b) => {
      const ai = byId.get(b.memberId);
      return {
        memberId: b.memberId,
        name: b.name,
        signals: b.signals,
        headline: ai?.headline?.trim().slice(0, 140) || b.signals[0] || "Follow up",
        action: ai?.action?.trim().slice(0, 320) || b.suggestion,
        priority: b.priority,
      };
    });
    return NextResponse.json({
      briefs: merged,
      summary: typeof parsed?.summary === "string" ? parsed.summary.slice(0, 300) : "",
      model,
    });
  } catch (err) {
    console.error("[ai/owner-brief] AI failed", (err as Error)?.message);
    return NextResponse.json({
      briefs: briefs.map((b) => ({ memberId: b.memberId, headline: b.signals[0] ?? "Follow up", action: b.suggestion })),
      summary: "AI is busy right now, showing rule-based briefs.",
      model: "rules",
    });
  }
}
