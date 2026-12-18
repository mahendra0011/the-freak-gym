import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth/session";
import { isDbConfigured } from "@/lib/db/client";
import { getMemberIdByUserId } from "@/lib/os/members";
import { fetchGemini, geminiText, parseGeminiJson } from "@/lib/os/gemini";
import { uploadDataUrlIfConfigured } from "@/lib/os/cloudinary";
import { saveHealthReport, type HealthMarker } from "@/lib/os/wellness";

export const runtime = "nodejs";

const MAX_FILE_CHARS = 6_000_000;
const MAX_TEXT_CHARS = 12_000;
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

export const REPORT_DISCLAIMER =
  "This is a plain-language explanation for awareness only. It is not a diagnosis or medical advice. Always confirm results and any treatment with your doctor. A flagged value means your gym's dietitian or coach should review your plan.";

const SYSTEM_PROMPT = `You are a careful health-report explainer for a gym app. You receive a blood test / lab report (photo, PDF text or pasted text).
Tasks:
1. Extract the key markers (up to 25) with name, value, unit, lab reference range if shown, and status: "low" | "normal" | "high" | "unknown". Only use values visible in the report - never invent numbers.
2. For each marker, add a one-line plain-English "meaning" of what the marker is (no diagnosis).
3. Write a short, calm summary (3-5 sentences) of what is in range and what is out of range. Do NOT diagnose or prescribe medicines. Mention lifestyle/diet context (protein, iron, vitamin D, thyroid, sugar, cholesterol, liver/kidney) where clearly relevant.
4. Flag "flagged": true and give "flagReason" if any of these are out of range: HbA1c / fasting glucose / fasting blood sugar, LDL / total cholesterol / triglycerides, creatinine / eGFR, ALT / AST / SGPT / SGOT / bilirubin, TSH, hemoglobin / ferritin / vitamin D / vitamin B12, potassium / sodium, or any value the report marks as critical/abnormal. These need a dietitian or doctor to review the member's diet/training plan.
5. If the input is not a health report, return {"ok":false,"reason":"..."}.
6. Also add "dietNotes": up to 4 short practical dietitian-style notes tied to the flagged values (e.g. "Low vitamin D: ask your doctor about supplements and safe sun exposure."). Never suggest medicine doses.
Return ONLY strict JSON:
{"ok":true,"title":"Complete Blood Count","reportDate":"YYYY-MM-DD or null","markers":[{"name":"Hemoglobin","value":"11.2","unit":"g/dL","range":"13-17","status":"low","meaning":"Carries oxygen in your blood."}],"summary":"...","flagged":true,"flagReason":"Low hemoglobin needs a dietitian/doctor review","dietNotes":["..."]}`;

function clampStatus(v: unknown): HealthMarker["status"] {
  return v === "low" || v === "normal" || v === "high" ? v : "unknown";
}

function clampMarkers(raw: unknown): HealthMarker[] {
  const list = Array.isArray(raw) ? raw : [];
  return list
    .slice(0, 25)
    .map((r) => {
      const o = (r ?? {}) as Record<string, unknown>;
      const name = typeof o.name === "string" ? o.name.trim().slice(0, 80) : "";
      const value = o.value == null ? "" : String(o.value).trim().slice(0, 40);
      const unit = typeof o.unit === "string" ? o.unit.trim().slice(0, 24) : undefined;
      const range = typeof o.range === "string" ? o.range.trim().slice(0, 40) : undefined;
      const meaning = typeof o.meaning === "string" ? o.meaning.trim().slice(0, 200) : undefined;
      return { name, value, unit, range, status: clampStatus(o.status), meaning };
    })
    .filter((m) => m.name.length >= 2 && m.value.length > 0);
}

const FLAG_RE =
  /hba1c|glucose|sugar|ldl|cholesterol|triglycerid|creatinine|egfr|alt|ast|sgpt|sgot|bilirubin|tsh|hemoglobin|haemoglobin|ferritin|vitamin d|25.?oh|b12|potassium|sodium|platelet|wbc|rbc|urea|uric/i;

/** Deterministic fallback flag: never rely on the model alone for safety. */
function deriveFlag(markers: HealthMarker[], modelFlag: boolean): { flagged: boolean; reason: string } {
  const bad = markers.filter((m) => m.status === "high" || m.status === "low");
  const priority = bad.filter((m) => FLAG_RE.test(m.name));
  if (priority.length > 0) {
    const names = priority.slice(0, 3).map((m) => `${m.name} ${m.value}${m.unit ? ` ${m.unit}` : ""} (${m.status})`);
    return { flagged: true, reason: `Out-of-range value needs a dietitian/doctor review: ${names.join(", ")}` };
  }
  if (modelFlag && bad.length > 0) {
    const names = bad.slice(0, 3).map((m) => `${m.name} ${m.value} (${m.status})`);
    return { flagged: true, reason: `Out-of-range value needs a dietitian/doctor review: ${names.join(", ")}` };
  }
  return { flagged: false, reason: "" };
}

export async function POST(req: Request) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Please sign in" }, { status: 401 });
  if (!allowed(user.id)) return NextResponse.json({ error: "Too many reports. Wait a minute." }, { status: 429 });

  const declaredLen = Number(req.headers.get("content-length") ?? 0);
  if (declaredLen > MAX_FILE_CHARS + 400_000) {
    return NextResponse.json({ error: "File is too large (max ~4.5 MB)" }, { status: 413 });
  }

  let body: { image?: unknown; mimeType?: unknown; text?: unknown; title?: unknown; reportDate?: unknown; save?: unknown };
  try {
    body = (await req.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }

  const image = typeof body.image === "string" && /^data:(image\/(png|jpeg|webp)|application\/pdf);base64,/i.test(body.image) ? body.image : "";
  const text = typeof body.text === "string" ? body.text.trim().slice(0, MAX_TEXT_CHARS) : "";
  const titleInput = typeof body.title === "string" ? body.title.trim().slice(0, 100) : "";
  const reportDateInput =
    typeof body.reportDate === "string" && /^\d{4}-\d{2}-\d{2}$/.test(body.reportDate) ? body.reportDate : null;

  if (!image && text.length < 20) {
    return NextResponse.json({ error: "Upload a report photo/PDF or paste the report text" }, { status: 400 });
  }
  if (image.length > MAX_FILE_CHARS) {
    return NextResponse.json({ error: "File is too large (max ~4.5 MB)" }, { status: 413 });
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return NextResponse.json({ error: "AI is not configured. Add GEMINI_API_KEY." }, { status: 503 });

  const mimeType =
    image.startsWith("data:application/pdf") ? "application/pdf" : (image.slice(5, image.indexOf(";")) || "image/jpeg").toLowerCase();
  const parts: Record<string, unknown>[] = [{ text: SYSTEM_PROMPT }];
  if (image) parts.push({ inlineData: { mimeType, data: image.split(",").pop() ?? "" } });
  if (text) parts.push({ text: `Report text:\n${text}` });
  if (titleInput) parts.push({ text: `Member title hint: ${titleInput}` });

  let res: Response;
  let model = "gemini-3.5-flash-lite";
  try {
    const out = await fetchGemini(
      apiKey,
      {
        contents: [{ role: "user", parts }],
        generationConfig: { temperature: 0.1, maxOutputTokens: 1800, responseMimeType: "application/json" },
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
    console.error("[ai/health-report] upstream", res.status, (await res.text().catch(() => "")).slice(0, 200));
    return NextResponse.json({ error: "AI provider error. Please try again." }, { status: 502 });
  }

  // The model may spend tokens thinking; read text parts only.
  const raw = geminiText(await res.json().catch(() => null));
  const parsed = parseGeminiJson<{
    ok?: unknown;
    reason?: unknown;
    title?: unknown;
    reportDate?: unknown;
    markers?: unknown;
    summary?: unknown;
    flagged?: unknown;
    flagReason?: unknown;
    dietNotes?: unknown;
  }>(raw);

  if (!parsed) {
    return NextResponse.json({ error: "The report could not be read. Try a clearer photo or paste the text." }, { status: 422 });
  }
  if (parsed.ok === false) {
    const reason = typeof parsed.reason === "string" && parsed.reason.trim() ? parsed.reason.trim().slice(0, 160) : "";
    return NextResponse.json({ error: reason ? `Not a health report: ${reason}` : "This does not look like a lab report." }, { status: 422 });
  }

  const markers = clampMarkers(parsed.markers);
  if (markers.length === 0) {
    return NextResponse.json({ error: "No lab values were found in this file. Try a clearer photo or paste the text values." }, { status: 422 });
  }

  const modelFlag = parsed.flagged === true;
  const derived = deriveFlag(markers, modelFlag);
  const summary = typeof parsed.summary === "string" ? parsed.summary.trim().slice(0, 4000) : "";
  const dietNotes = Array.isArray(parsed.dietNotes)
    ? parsed.dietNotes.filter((x): x is string => typeof x === "string").slice(0, 4).map((x) => x.slice(0, 240))
    : [];
  const reportDate =
    reportDateInput ??
    (typeof parsed.reportDate === "string" && /^\d{4}-\d{2}-\d{2}$/.test(parsed.reportDate) ? parsed.reportDate : null);
  const title = titleInput || (typeof parsed.title === "string" && parsed.title.trim() ? parsed.title.trim().slice(0, 100) : "Blood report");

  const result = {
    title,
    reportDate,
    markers,
    summary,
    flagged: derived.flagged,
    flagReason: derived.flagged ? (typeof parsed.flagReason === "string" && parsed.flagReason.trim() ? parsed.flagReason.trim().slice(0, 400) : derived.reason) : null,
    dietNotes,
    disclaimer: REPORT_DISCLAIMER,
  };

  let saved: { id: string; flagged: boolean } | null = null;
  if (user.gymId && isDbConfigured()) {
    try {
      const memberId = await getMemberIdByUserId(user.gymId, user.id);
      if (memberId) {
        let fileUrl: string | null = null;
        if (image && body.save !== false) {
          fileUrl = await uploadDataUrlIfConfigured(image, "freak-gym/health-reports").catch(() => null);
        }
        const row = await saveHealthReport(user.gymId, memberId, {
          title,
          reportDate,
          fileUrl,
          markers,
          summary: summary ? `${summary}${dietNotes.length ? `\n\nDiet notes: ${dietNotes.join(" ")}` : ""}` : null,
          flagged: derived.flagged,
          flagReason: result.flagReason,
        });
        saved = { id: row.id, flagged: row.flagged };
      }
    } catch (err) {
      console.error("[ai/health-report] save failed", (err as Error)?.message);
    }
  }

  return NextResponse.json({ result, saved, model });
}
