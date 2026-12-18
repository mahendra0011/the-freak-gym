/**
 * Shared Gemini caller with model fallback chain.
 *
 * Live probe on the configured key (Dec 2026):
 * - gemini-3.5-flash-lite is the fastest reliable model (~2s, vision + JSON OK).
 * - gemini-flash-lite-latest and gemini-3.1-flash-lite also work.
 * - gemini-flash-latest / gemini-3.5-flash / gemini-3.6-flash / gemini-3.8-flash
 *   time out or return empty text under demand, and pro/4 models are quota-limited.
 * So we try the env-pinned model (GEMINI_MODEL), then 3.5-flash-lite, then the
 * other working flash-lite names.
 */

export function geminiModels(): string[] {
  const preferred = process.env.GEMINI_MODEL?.trim();
  const list = [
    preferred || undefined,
    "gemini-3.5-flash-lite",
    "gemini-flash-lite-latest",
    "gemini-3.1-flash-lite",
  ].filter((m): m is string => Boolean(m));
  return [...new Set(list)];
}

export async function fetchGemini(
  apiKey: string,
  body: unknown,
  timeoutMs = 25_000
): Promise<{ res: Response; model: string }> {
  // Cap per-attempt wait so the fallback chain stays responsive even when
  // one model hangs.
  timeoutMs = Math.min(timeoutMs, 25_000);
  const models = geminiModels();
  let lastRes: Response | null = null;
  let lastModel = models[0] ?? "gemini-3.5-flash-lite";

  let lastError: unknown = null;
  for (const model of models) {
    lastModel = model;
    let res: Response;
    try {
      res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
          body: JSON.stringify(body),
          signal: AbortSignal.timeout(timeoutMs),
        }
      );
    } catch (err) {
      // Network/timeout on this model - try the next one before giving up.
      lastError = err;
      continue;
    }
    if (res.ok) return { res, model };
    lastRes = res;
    // 404 = model gone/renamed, 503/429 = transient - try the next model.
    if (res.status === 404 || res.status === 503 || res.status === 429) {
      await res.text().catch(() => undefined);
      await new Promise((r) => setTimeout(r, 400));
      continue;
    }
    return { res, model };
  }
  if (!lastRes && lastError) throw lastError;
  return { res: lastRes as Response, model: lastModel };
}

/** Pull plain text out of a Gemini response, ignoring thought parts. */
export function geminiText(raw: unknown): string {
  const data = raw as { candidates?: { content?: { parts?: { text?: string; thought?: boolean }[] } }[] };
  return (
    data?.candidates?.[0]?.content?.parts
      ?.filter((p) => !p.thought)
      .map((p) => p.text ?? "")
      .join("")
      .trim() ?? ""
  );
}

/** Parse a JSON object from model text, tolerating ```json fences. */
export function parseGeminiJson<T>(text: string): T | null {
  const cleaned = text
    .replace(/^\s*```(?:json)?\s*/i, "")
    .replace(/\s*```\s*$/i, "")
    .trim();
  try {
    return JSON.parse(cleaned) as T;
  } catch {
    const start = cleaned.indexOf("{");
    const end = cleaned.lastIndexOf("}");
    if (start >= 0 && end > start) {
      try {
        return JSON.parse(cleaned.slice(start, end + 1)) as T;
      } catch {
        return null;
      }
    }
    return null;
  }
}
