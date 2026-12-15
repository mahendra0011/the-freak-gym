/**
 * Shared Gemini caller with model fallback chain.
 *
 * Google has been retiring model names (2.0/2.5-flash 404 for new keys) and
 * flash-latest returns transient 503s under demand, so a single hard-coded
 * model makes every AI feature flaky. We try, in order: the env-pinned
 * model (GEMINI_MODEL), gemini-flash-latest, then the current stable names
 * Google itself suggests in its 404 errors.
 */

export function geminiModels(): string[] {
  const preferred = process.env.GEMINI_MODEL?.trim();
  const list = [
    preferred || undefined,
    "gemini-flash-latest",
    "gemini-3.5-flash-lite",
    "gemini-3.8-flash",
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
  let lastModel = models[0] ?? "gemini-flash-latest";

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
      // Network/timeout on this model — try the next one before giving up.
      lastError = err;
      continue;
    }
    if (res.ok) return { res, model };
    lastRes = res;
    // 404 = model gone/renamed, 503/429 = transient — try the next model.
    if (res.status === 404 || res.status === 503 || res.status === 429) {
      await res.text().catch(() => undefined);
      await new Promise((r) => setTimeout(r, 800));
      continue;
    }
    return { res, model };
  }
  if (!lastRes && lastError) throw lastError;
  return { res: lastRes as Response, model: lastModel };
}
