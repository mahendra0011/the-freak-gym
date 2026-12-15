/**
 * A push endpoint is only ever a public HTTPS push-service URL. Private,
 * loopback and link-local targets would turn server sends into SSRF.
 * Pure helper (no db/imports) so it is unit-testable in plain node.
 */
export function isSafePushEndpoint(endpoint: string): boolean {
  try {
    const url = new URL(endpoint);
    if (url.protocol !== "https:") return false;
    const host = url.hostname.toLowerCase();
    if (!host || host === "localhost" || host.endsWith(".local")) return false;
    if (host === "::1" || host.startsWith("[")) return false;
    if (/^127\./.test(host) || /^10\./.test(host) || /^169\.254\./.test(host)) return false;
    if (/^192\.168\./.test(host)) return false;
    const m172 = host.match(/^172\.(\d+)\./);
    if (m172 && Number(m172[1]) >= 16 && Number(m172[1]) <= 31) return false;
    if (host === "0.0.0.0") return false;
    return true;
  } catch {
    return false;
  }
}
