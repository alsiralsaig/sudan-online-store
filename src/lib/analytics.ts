import { sanitizeAnalyticsEvent, STOREFRONT_EVENT } from './analyticsPrivacy';
import type { PostHog } from 'posthog-js';
const CONSENT_KEY = 'sanad_analytics_consent_v1';
let clientActive = false;
let sdk: PostHog | undefined;
let loading: Promise<void> | undefined;
let opened = false;
export function analyticsConsent(): string | null {
  try { return localStorage.getItem(CONSENT_KEY); } catch { return null; }
}
export function setAnalyticsConsent(accepted: boolean): void {
  try { localStorage.setItem(CONSENT_KEY, accepted ? 'accepted' : 'rejected'); } catch { return; }
  if (!accepted) {
    sdk?.opt_out_capturing();
    sdk?.reset();
    sdk?.persistence?.clear();
    sdk?.sessionPersistence?.clear();
    opened = false;
  } else { void initAnalytics(); }
}
export function setClientAnalyticsActive(active: boolean): void {
  clientActive = active;
  if (!active) opened = false;
  else void initAnalytics();
}
export function analyticsAllowed(): boolean {
  return clientActive && analyticsConsent() === 'accepted';
}
export async function initAnalytics(): Promise<void> {
  if (!analyticsAllowed() || !import.meta.env.PROD) return;
  if (loading) return loading;
  loading = (async () => {
    try {
      const key = import.meta.env.VITE_POSTHOG_KEY?.trim();
      const host = import.meta.env.VITE_POSTHOG_HOST?.trim() || 'https://us.i.posthog.com';
      if (!key || !['https://us.i.posthog.com', 'https://eu.i.posthog.com'].includes(host)) return;
      if (!sdk) {
        const { default: posthog } = await import('posthog-js');
        if (!analyticsAllowed()) return;
        sdk = posthog;
        sdk.init(key, {
          api_host: host, autocapture: false, capture_pageview: false, capture_pageleave: false,
          capture_performance: false, capture_exceptions: false, disable_session_recording: true,
          disable_surveys: true, disable_external_dependency_loading: true, advanced_disable_flags: true,
          person_profiles: 'never', persistence: 'localStorage',
          before_send: (event) => analyticsAllowed() ? sanitizeAnalyticsEvent(event) : null,
        });
      }
      if (!analyticsAllowed()) return;
      // Do not let opt_in_capturing send its automatic opt-in event.
      sdk.opt_in_capturing({ captureEventName: false });
      if (!opened) { opened = true; sdk.capture(STOREFRONT_EVENT); }
    } catch { /* Analytics is optional and must not interrupt the store. */ }
  })().finally(() => { loading = undefined; });
  return loading;
}
export function trackProductView(productId: string): void {
  if (analyticsAllowed()) sdk?.capture('sanad_product_viewed', { product_id: productId });
}
export function trackContact(method: 'phone' | 'whatsapp'): void {
  if (analyticsAllowed()) sdk?.capture('sanad_contact_clicked', { contact_method: method });
}
