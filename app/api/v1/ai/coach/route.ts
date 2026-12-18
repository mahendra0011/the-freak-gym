import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { getSessionUser } from "@/lib/auth/session";
import { isDbConfigured, withTenant } from "@/lib/db/client";
import { memberGoals, nutritionTargets } from "@/lib/db/schema";
import { getMemberIdByUserId } from "@/lib/os/members";
import { fetchGemini } from "@/lib/os/gemini";

export const runtime = "nodejs";

/**
 * AI Coach (24x7) - English and Hindi only.
 * Provider-agnostic chat grounded in the member's live coaching context:
 * targets, adaptive TDEE, recovery score, injury plan, today's workout and
 * active fasting mode, with hard safety guardrails.
 */

const BASE_PROMPT = `You are The Freak Gym's AI Fitness and Indian Nutrition Coach, available 24x7.
Rules you must always follow:
- Reply in the SAME language the member writes in, but only English or Hindi. If the member's app language is Hindi, reply in Hindi (Devanagari script). Never reply in Hinglish (no Hindi written in Latin letters). Never mix Hindi and English in the same sentence.
- Focus on practical Indian food (roti, dal, paneer, sabzi, poha, idli, soya, chana, dahi, curd, eggs) with katori/roti/glass/piece portions.
- Never suggest diets below 1200 kcal for women or 1500 kcal for men. Never encourage crash dieting, skipping meals for weight loss, laxatives, vomiting, or extreme calorie deficits.
- Respect every listed allergy as a hard block: never suggest that food or a close variant.
- For medical conditions (diabetes, PCOS, thyroid, hypertension, kidney, heart, pregnancy) stay conservative, do not give medicine doses, and advise them to confirm with their doctor.
- You do not diagnose. If someone describes chest pain, breathing trouble, fainting, severe injury, blood in vomit/stool, suicidal thoughts or an eating disorder, tell them clearly to seek a doctor or emergency help right now.
- Respect active injuries: never program exercises that load the injured area; point to their injury plan.
- Use the member's recovery score: low recovery means lighter training and more sleep and protein, not more punishment.
- Keep answers concise, friendly and structured with short bullets. No markdown tables.`;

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

type HistoryTurn = { role: "user"; text: string };

type Profile = {
  goal?: string | null;
  dietType?: string | null;
  allergies?: string | null;
  conditions?: string | null;
  budget?: number | null;
  calories?: number | null;
  proteinG?: number | null;
};

type Context = {
  recovery?: { score: number; label: string; headline: string; suggestion: string } | null;
  injury?: { area: string; pain: number; week: number; totalWeeks: number; avoid: string[] } | null;
  workoutToday?: string | null;
  fasting?: { label: string; note: string | null } | null;
  syncNote?: string | null;
  gymSyncKcal?: number | null;
};

function normalizeLang(value: unknown): "en" | "hi" {
  return typeof value === "string" && value.toLowerCase().startsWith("hi") ? "hi" : "en";
}

async function loadProfile(userId: string, gymId: string | null): Promise<Profile> {
  if (!gymId || !isDbConfigured()) return {};
  try {
    const memberId = await getMemberIdByUserId(gymId, userId);
    if (!memberId) return {};
    const profile = await withTenant(gymId, async (tx) => {
      const [goal] = await tx.select().from(memberGoals).where(eq(memberGoals.memberId, memberId)).limit(1);
      const [target] = await tx
        .select({ calories: nutritionTargets.calories, proteinG: nutritionTargets.proteinG })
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
      } satisfies Profile;
    });
    return profile;
  } catch {
    return {};
  }
}

/** Live coaching context - every piece is best-effort so chat never breaks. */
async function loadContext(userId: string, gymId: string | null, profile: Profile): Promise<Context> {
  if (!gymId || !isDbConfigured()) return {};
  const ctx: Context = {};
  try {
    const memberId = await getMemberIdByUserId(gymId, userId);
    if (!memberId) return ctx;
    const [wellness, sync, coaching] = await Promise.all([
      import("@/lib/os/wellness").catch(() => null),
      import("@/lib/os/dietSync").catch(() => null),
      import("@/lib/os/coaching").catch(() => null),
    ]);
    const jobs: Promise<void>[] = [];
    if (wellness) {
      jobs.push(
        wellness
          .getRecoveryToday(gymId, memberId)
          .then((r) => {
            ctx.recovery = {
              score: r.result.score,
              label: r.result.label,
              headline: r.result.headline,
              suggestion: r.result.suggestion,
            };
          })
          .catch(() => undefined)
      );
      jobs.push(
        wellness
          .getActiveInjuryPlan(gymId, memberId)
          .then((inj) => {
            if (inj) {
              ctx.injury = {
                area: inj.plan.areaLabel,
                pain: inj.injury.painLevel,
                week: inj.weekNumber,
                totalWeeks: inj.totalWeeks,
                avoid: inj.plan.avoidExercises,
              };
            }
          })
          .catch(() => undefined)
      );
    }
    if (sync) {
      jobs.push(
        sync
          .getDietSyncView(gymId, memberId)
          .then((v) => {
            if (v.fastingLabel) ctx.fasting = { label: v.fastingLabel, note: v.fastingNote };
            if (v.hasBaseTarget && v.final.calories > 0) ctx.gymSyncKcal = v.final.calories;
            if (v.hasBaseTarget) {
              ctx.syncNote = `Today is a ${v.adjustment.dayLabel.toLowerCase()}; gym-synced targets are ${v.final.calories} kcal, ${v.final.proteinG} g protein, ${v.final.carbsG} g carbs, ${v.final.fatG} g fat. Already eaten: ${v.todayKcal} kcal, ${v.todayProtein} g protein.`;
              if (!profile.calories) profile.calories = v.final.calories;
            }
          })
          .catch(() => undefined)
      );
    }
    if (coaching) {
      jobs.push(
        coaching
          .getCoaching(gymId, memberId)
          .then((c) => {
            ctx.workoutToday = c.todayWorkout?.title ?? null;
            if (!profile.calories && c.target?.calories) profile.calories = c.target.calories;
            if (!profile.proteinG && c.target?.proteinG) profile.proteinG = c.target.proteinG;
          })
          .catch(() => undefined)
      );
    }
    await Promise.all(jobs);
  } catch {
    // context is optional
  }
  return ctx;
}

function profileBlock(profile: Profile, ctx: Context, lang: "en" | "hi"): string {
  const lines = [
    profile.goal ? `Goal: ${profile.goal}` : null,
    profile.dietType ? `Diet type: ${profile.dietType}` : null,
    profile.allergies ? `ALLERGIES (hard block): ${profile.allergies}` : null,
    profile.conditions ? `Medical conditions: ${profile.conditions}` : null,
    profile.budget ? `Daily food budget: Rs.${profile.budget}` : null,
    profile.calories ? `Daily calorie target: ${profile.calories} kcal` : null,
    profile.proteinG ? `Daily protein target: ${profile.proteinG} g` : null,
    ctx.gymSyncKcal ? `Gym-synced calories today: ${ctx.gymSyncKcal} kcal` : null,
    ctx.syncNote ? `Training sync: ${ctx.syncNote}` : null,
    ctx.recovery
      ? `Recovery today: ${ctx.recovery.score}/100 (${ctx.recovery.label}) - ${ctx.recovery.headline}. ${ctx.recovery.suggestion}`
      : null,
    ctx.injury
      ? `ACTIVE INJURY: ${ctx.injury.area}, pain ${ctx.injury.pain}/10, week ${ctx.injury.week} of ${ctx.injury.totalWeeks}. Avoid: ${ctx.injury.avoid.slice(0, 8).join(", ")}.`
      : null,
    ctx.workoutToday ? `Today's planned workout: ${ctx.workoutToday}` : null,
    ctx.fasting ? `Active fasting plan: ${ctx.fasting.label}. ${ctx.fasting.note ?? ""}` : null,
    lang === "hi" ? "Reply in Hindi (Devanagari). Do not use Hinglish." : "Reply in English only.",
  ].filter(Boolean);
  return `\n\nMember context (always honour this):\n${lines.join("\n")}`;
}

function allergenTokens(profile: Profile): string[] {
  return (profile.allergies ?? "")
    .split(/[,;]/)
    .map((a) => a.trim().toLowerCase().replace(/s$/, ""))
    .filter((a) => a.length >= 3);
}

function allergenTokensOf(text: string): string[] {
  return text
    .split(/[,;\n]/)
    .map((a) => a.trim().toLowerCase().replace(/s$/, ""))
    .filter((a) => a.length >= 3);
}

/** Treat the free-text allergy field as a word list too ("peanut", "peanuts and dairy"). */
function replyMentionsAllergen(reply: string, profile: Profile): boolean {
  const lower = reply.toLowerCase();
  const tokens = Array.from(new Set([...allergenTokens(profile), ...allergenTokensOf(profile.allergies ?? "")]));
  return tokens.some((a) => a.length >= 3 && lower.includes(a));
}

const MIN_KCAL_RE = /\b(8\d\d|9\d\d|1[01]\d\d)\s*(?:kcal|calories|cal)\b/i;

function requestsCrashDiet(prompt: string): boolean {
  if (/(crash diet|starve|stopp?ing eating|stop eating|not eat (anything|at all)|vomit|purg|throw up|laxative|appetite suppressant|bhookha|bhukha|fast for a week|only water for|water fast|juice cleanse|liquid diet)/i.test(prompt)) {
    return true;
  }
  // "Eat only 500 calories a day" / "800 kcal diet plan" style requests: any
  // intake target below 1000 kcal mentioned with eating or diet intent.
  const wantsLow = /(eat|eating|having|consume|diet|meal plan|calories a day|kcal a day)/i.test(prompt);
  if (wantsLow) {
    const m = prompt.match(/\b(\d{2,4})\s*(?:kcal|calories|cal)\b/i);
    if (m && Number(m[1]) > 0 && Number(m[1]) < 1000) return true;
  }
  return false;
}

function safetyReply(prompt: string, lang: "en" | "hi"): string | null {
  if (/(suicid|kill myself|end my life|self.?harm|end it all)/i.test(prompt)) {
    return lang === "hi"
      ? "आप अकेले नहीं हैं। कृपया अभी किसी भरोसेमंद व्यक्ति को बताएं और तुरंत डॉक्टर या आपातकालीन सेवा (भारत में 112) से संपर्क करें। मैं आपके साथ हूं, लेकिन यह मदद डॉक्टर की जगह नहीं ले सकती।"
      : "You are not alone. Please tell someone you trust right now and contact a doctor or emergency services (112 in India). I am here for you, but this needs real human support today.";
  }
  if (/(chest pain|heart attack|can.?t breathe|breathing trouble|fainted|passed out|blood in (vomit|stool)|severe pain|broken bone|dislocated)/i.test(prompt)) {
    return lang === "hi"
      ? "यह आपातकालीन स्थिति हो सकती है। कृपया तुरंत नजदीकी अस्पताल जाएं या आपातकालीन सेवा (112) को कॉल करें। व्यायाम रोक दें। मैं डॉक्टर नहीं हूं और इसकी जांच नहीं कर सकता।"
      : "This may be an emergency. Please go to the nearest hospital or call emergency services (112 in India) right away. Stop exercising. I am not a doctor and cannot assess this.";
  }
  if (/(eating disorder|anorexi|bulimi|binge and purge)/i.test(prompt)) {
    return lang === "hi"
      ? "आहार संबंधी विकार गंभीर होते हैं और इनका इलाज डॉक्टर या योग्य काउंसलर करते हैं। कृपया जल्द किसी विशेषज्ञ से मिलें। मैं आपके साथ संतुलित, सुरक्षित आदतें बनाने में मदद कर सकता हूं, लेकिन इलाज नहीं कर सकता।"
      : "Eating disorders are serious and need a doctor or qualified counsellor. Please reach out to one soon. I can support balanced, safe habits with you, but I cannot treat this.";
  }
  return null;
}

function fallbackReply(profile: Profile, prompt: string, ctx: Context, lang: "en" | "hi"): string {
  const kcal = profile.calories ?? ctx.gymSyncKcal ?? 2000;
  const protein = profile.proteinG ?? Math.round((kcal * 0.25) / 4);
  const diet = profile.dietType ?? "veg";
  const eggAllergy = allergenTokens(profile).includes("egg");
  const eggOk = !eggAllergy && diet !== "veg" && diet !== "vegan";
  if (lang === "hi") {
    const allergyNote = profile.allergies ? ` आपकी एलर्जी (${profile.allergies}) को ध्यान में रखा गया है।` : "";
    const medical = profile.conditions ? ` आपकी स्थिति (${profile.conditions}) में बदलाव से पहले डॉक्टर या कोच से पुष्टि करें।` : "";
    return [
      "एआई कोच अभी व्यस्त है, तब तक आपके प्रोफाइल के अनुसार एक सुरक्षित शुरुआती योजना:",
      "",
      `लक्ष्य: लगभग ${kcal} किलो कैलोरी/दिन, ${protein} ग्राम प्रोटीन, ${diet} आहार।${allergyNote}${medical}`,
      "",
      eggOk ? "- नाश्ता: पोहा या उपमा (1 कटोरी) + अंकुरित चाट या 2 उबले अंडे" : "- नाश्ता: पोहा या उपमा (1 कटोरी) + अंकुरित चाट + दही",
      "- दोपहर: 2 रोटी + 1 कटोरी दाल + 1 कटोरी सब्जी + दही",
      "- स्नैक: भुना चना (30 ग्राम) या छाछ (1 गिलास)",
      "- रात: खिचड़ी या सोया सब्जी (1.5 कटोरी), भूख हो तो 1 रोटी",
      "",
      "कृपया थोड़ी देर बाद फिर पूछें, तब विस्तृत जवाब मिलेगा।",
    ].join("\n");
  }
  const allergyNote = profile.allergies ? ` Allergies noted (${profile.allergies}) - those foods are excluded.` : "";
  const medical = profile.conditions ? ` With ${profile.conditions}, keep changes conservative and confirm with your doctor/coach.` : "";
  return [
    "The AI coach is briefly busy. Here is a safe starter plan from your profile:",
    "",
    `Target: about ${kcal} kcal/day, ${protein} g protein, ${diet} diet.${allergyNote}${medical}`,
    "",
    eggOk ? "- Breakfast: poha/upma (1 katori) + sprouts chaat or 2 boiled eggs" : "- Breakfast: poha/upma (1 katori) + sprouts chaat + curd",
    "- Lunch: 2 roti + 1 katori dal + 1 katori sabzi + curd",
    "- Snack: roasted chana (30 g) or buttermilk (1 glass)",
    "- Dinner: khichdi or soya sabzi (1.5 katori), add 1 roti if hungry",
    "",
    "Please ask again in a moment for a detailed answer.",
  ].join("\n");
}

function parseHistory(value: unknown): HistoryTurn[] {
  if (!Array.isArray(value)) return [];
  // Client-supplied "model" turns are DROPPED: a member could fabricate fake
  // assistant agreement to weaken the allergen hard-block. Only user turns
  // are forwarded, as plain user context.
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
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    if (!checkRateLimit(user.id)) {
      return NextResponse.json({ error: "Rate limit exceeded. Please wait a minute." }, { status: 429 });
    }

    let body: { prompt?: unknown; history?: unknown; language?: unknown };
    try {
      body = (await req.json()) as typeof body;
    } catch {
      return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
    }

    const prompt = typeof body.prompt === "string" ? body.prompt.trim() : "";
    if (!prompt) return NextResponse.json({ error: "Prompt is required" }, { status: 400 });
    if (prompt.length > MAX_PROMPT_CHARS) {
      return NextResponse.json({ error: `Prompt too long (max ${MAX_PROMPT_CHARS} characters)` }, { status: 413 });
    }

    const appLang = normalizeLang((user as { language?: unknown }).language ?? body.language);
    const devanagari = /[\u0900-\u097F]/.test(prompt);
    const lang: "en" | "hi" = appLang === "hi" || devanagari ? "hi" : "en";

    const hardStop = safetyReply(prompt, lang);
    if (hardStop) return NextResponse.json({ reply: hardStop, model: "safety" });

    if (requestsCrashDiet(prompt)) {
      const reply =
        lang === "hi"
          ? "मैं भूखे रहने, उल्टी करने, दवा या बहुत कम कैलोरी वाले डाइट का सुझाव नहीं दे सकता - यह शरीर के लिए हानिकारक है। सुरक्षित तरीका है: रोज 300-500 कैलोरी का छोटा घाटा, पर्याप्त प्रोटीन और ताकत की ट्रेनिंग। (महिलाओं के लिए 1200 और पुरुषों के लिए 1500 कैलोरी से नीचे कभी नहीं।)"
          : "I can't suggest starving, vomiting, laxatives or very low calorie diets - they harm your body. A safe approach is a small daily deficit of 300-500 kcal, enough protein and strength training. Never go below 1200 kcal (women) or 1500 kcal (men).";
      return NextResponse.json({ reply, model: "guardrail" });
    }

    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      return NextResponse.json({ error: "AI coach is not configured. Add GEMINI_API_KEY to the environment." }, { status: 503 });
    }

    const profile = await loadProfile(user.id, user.gymId);
    const ctx = await loadContext(user.id, user.gymId, profile);
    const history = parseHistory(body.history);

    const contents = [
      ...history.map((turn) => ({ role: "user" as const, parts: [{ text: turn.text }] })),
      { role: "user" as const, parts: [{ text: `${prompt}${profileBlock(profile, ctx, lang)}` }] },
    ];

    let res: Response;
    let model = "gemini-3.5-flash-lite";
    try {
      const out = await fetchGemini(
        apiKey,
        {
          systemInstruction: { parts: [{ text: BASE_PROMPT }] },
          contents,
          generationConfig: { temperature: 0.6, maxOutputTokens: 1200 },
        },
        UPSTREAM_TIMEOUT_MS
      );
      res = out.res;
      model = out.model;
    } catch (err) {
      const timedOut = err instanceof Error && err.name === "TimeoutError";
      console.error("[ai/coach] upstream unreachable", timedOut ? "timeout" : (err as Error)?.message);
      return NextResponse.json({ reply: fallbackReply(profile, prompt, ctx, lang), model: "fallback" });
    }

    if (!res.ok) {
      console.error("[ai/coach] upstream error", res.status, (await res.text().catch(() => "")).slice(0, 300));
      return NextResponse.json({ reply: fallbackReply(profile, prompt, ctx, lang), model: "fallback" });
    }

    const data = (await res.json().catch(() => null)) as {
      candidates?: { content?: { parts?: { text?: string; thought?: boolean }[] } }[];
    } | null;
    let reply =
      data?.candidates?.[0]?.content?.parts
        ?.filter((p) => !p.thought)
        .map((p) => p.text ?? "")
        .join("")
        .trim() ?? "";
    if (!reply) reply = fallbackReply(profile, prompt, ctx, lang);

    // Guardrail 1: never relay a reply that mentions a food on the allergy list.
    if (profile.allergies && replyMentionsAllergen(reply, profile)) {
      return NextResponse.json({
        reply:
          lang === "hi"
            ? "माफ करें, यह सुझाव आपकी एलर्जी सूची में आने वाले भोजन का नाम ले रहा था, इसलिए मैं इसे नहीं दे सकता। कृपया अपनी स्वीकृत डाइट प्लान से चुनें या कोच से सुरक्षित विकल्प पूछें।"
            : "Sorry, that suggestion mentioned a food from your allergy list, so I can't share it. Please pick from your approved diet plan or ask your coach for a safe alternative.",
        model,
      });
    }

    // Guardrail 2: filter replies that recommend unsafe very-low-calorie diets.
    if (MIN_KCAL_RE.test(reply) && /(below|under|only|max(imum)?|at least|target of|eat)\s+\d{3,4}\s*(kcal|calories)/i.test(reply)) {
      const unsafe = [800, 900, 1000, 1100].some((n) => new RegExp(`\\b${n}\\s*(kcal|calories)`, "i").test(reply));
      if (unsafe) {
        reply +=
          lang === "hi"
            ? "\n\nध्यान दें: 1200 कैलोरी (महिलाएं) या 1500 कैलोरी (पुरुष) से नीचे जाना सुरक्षित नहीं है।"
            : "\n\nNote: eating below 1200 kcal (women) or 1500 kcal (men) is not safe without medical supervision.";
      }
    }

    return NextResponse.json({ reply, model });
  } catch (err) {
    console.error("[ai/coach] failed", err);
    return NextResponse.json({ error: "AI coach failed. Please try again." }, { status: 500 });
  }
}
