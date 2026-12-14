import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth/session";
import { isDbConfigured } from "@/lib/db/client";
import { getReports } from "@/lib/os/reports";
import { listChurnRisk, getRetentionStats } from "@/lib/os/insights";
import { listDues } from "@/lib/os/billing";
import { formatINR } from "@/lib/os/format";

export const runtime = "nodejs";

const TIMEOUT_MS = 45_000;
const MAX_PROMPT = 1200;
const LIMIT = new Map<string, { count: number; resetAt: number }>();

function allowed(userId: string) {
  const now = Date.now();
  const e = LIMIT.get(userId);
  if (!e || now > e.resetAt) {
    LIMIT.set(userId, { count: 1, resetAt: now + 60_000 });
    return true;
  }
  if (e.count >= 15) return false;
  e.count += 1;
  return true;
}

export async function POST(req: Request) {
  try {
    const user = await getSessionUser();
    if (!user || user.role === "member") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    if (!allowed(user.id)) {
      return NextResponse.json({ error: "Rate limit exceeded. Wait a minute." }, { status: 429 });
    }

    let body: { prompt?: unknown };
    try {
      body = (await req.json()) as { prompt?: unknown };
    } catch {
      return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
    }
    const prompt = typeof body.prompt === "string" ? body.prompt.trim() : "";
    if (!prompt) return NextResponse.json({ error: "Prompt is required" }, { status: 400 });
    if (prompt.length > MAX_PROMPT) {
      return NextResponse.json({ error: "Prompt too long" }, { status: 413 });
    }

    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      return NextResponse.json({ error: "AI not configured (GEMINI_API_KEY missing)." }, { status: 503 });
    }
    if (!user.gymId || !isDbConfigured()) {
      return NextResponse.json({ error: "Gym data not available." }, { status: 503 });
    }

    const [reports, churn, retention, dues] = await Promise.all([
      getReports(user.gymId),
      listChurnRisk(user.gymId),
      getRetentionStats(user.gymId),
      listDues(user.gymId),
    ]);

    const pendingDues = dues
      .filter((d) => d.status !== "paid")
      .reduce((a, d) => a + Number(d.amount) - Number(d.paid), 0);

    const context = [
      `Collection today: ${formatINR(reports.collectionToday)}`,
      `Collection this month: ${formatINR(reports.collectionMonth)}`,
      `Expenses this month: ${formatINR(reports.expensesMonth)}`,
      `Profit this month: ${formatINR(reports.profitMonth)}`,
      `Active members: ${reports.activeMembers}`,
      `New joins this month: ${reports.newJoinsMonth}`,
      `Pending dues: ${formatINR(pendingDues)}`,
      `Lead conversion: ${reports.leadConversion}% (${reports.leadJoined}/${reports.leadTotal})`,
      `Retention rate: ${retention.retentionRate ?? "unknown"}%`,
      `Expiring in 30 days: ${retention.expiring30}`,
      `Avg visits per member (30d): ${retention.avgVisits30}`,
      `At-risk members: ${churn.length} (high risk: ${churn.filter((c) => c.risk >= 60).length})`,
      `Top risk reasons: ${churn.slice(0, 5).map((c) => `${c.name}: ${c.reasons.join(", ")}`).join(" | ") || "none"}`,
    ].join("\n");

    const system = `You are FREAK OS owner copilot for an Indian gym.
Use ONLY the provided gym data. If a number is missing, say so instead of guessing.
Answer in English, concise, with 2-4 concrete actions. Never invent member names or amounts.
Prioritise revenue, retention, and operational fixes.

LIVE GYM DATA:
${context}`;

    const doFetch = () =>
      fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
          process.env.GEMINI_MODEL?.trim() || "gemini-flash-latest"
        )}:generateContent`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: system }] },
            contents: [{ role: "user", parts: [{ text: prompt }] }],
            generationConfig: { temperature: 0.4, maxOutputTokens: 800 },
          }),
          signal: AbortSignal.timeout(TIMEOUT_MS),
        }
      );

    let res: Response;
    try {
      res = await doFetch();
      if (!res.ok && (res.status === 503 || res.status === 429)) {
        await res.text().catch(() => {});
        await new Promise((r) => setTimeout(r, 1500));
        res = await doFetch();
      }
    } catch {
      return NextResponse.json({ error: "AI took too long. Try again." }, { status: 504 });
    }

    if (!res.ok) {
      console.error("[ai/copilot] upstream", res.status, (await res.text()).slice(0, 200));
      return NextResponse.json({ error: "AI provider error." }, { status: 502 });
    }

    const data = (await res.json()) as { candidates?: { content?: { parts?: { text?: string }[] } }[] };
    const reply =
      data.candidates?.[0]?.content?.parts?.map((p) => p.text ?? "").join("").trim() ||
      "No answer generated yet.";
    return NextResponse.json({ reply, context });
  } catch (err) {
    console.error("[ai/copilot]", err);
    return NextResponse.json({ error: "Copilot failed." }, { status: 500 });
  }
}
