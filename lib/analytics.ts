type GtagFn = (...args: unknown[]) => void;

declare global {
  interface Window {
    gtag?: GtagFn;
  }
}

/**
 * Fire a GA4 event. Safe no-op when GA is not configured (no G- id).
 * Events from plan file 07 §12: click_whatsapp, click_call, submit_lead,
 * open_trial_modal, view_pricing.
 */
export function track(event: string, params?: Record<string, unknown>) {
  if (typeof window === "undefined" || typeof window.gtag !== "function") return;
  window.gtag("event", event, params ?? {});
}
