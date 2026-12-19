import { isClientAnalyticsMode, sanitizeAnalyticsEvent, STOREFRONT_EVENT } from './analyticsPrivacy';

let started = false;
export async function initAnalytics(): Promise<void> {
  const key = import.meta.env.VITE_POSTHOG_KEY?.trim();
  if (started || !key || !import.meta.env.PROD) return;
  try {
    if (!isClientAnalyticsMode(window.location.search, window.location.hash, localStorage.getItem('sanad_app_mode'))) return;
    const host = import.meta.env.VITE_POSTHOG_HOST?.trim() || 'https://us.i.posthog.com';
    // A project key must only be sent to an explicitly supported PostHog ingestion host.
    if (!['https://us.i.posthog.com', 'https://eu.i.posthog.com'].includes(host)) return;
    started = true;
    const { default: posthog } = await import('posthog-js');
    posthog.init(key, {
      api_host: host,
      autocapture: false,
      capture_pageview: false,
      capture_pageleave: false,
      capture_performance: false,
      capture_exceptions: false,
      disable_session_recording: true,
      disable_surveys: true,
      disable_external_dependency_loading: true,
      advanced_disable_flags: true,
      person_profiles: 'never',
      persistence: 'memory',
      before_send: sanitizeAnalyticsEvent,
    });
    posthog.capture(STOREFRONT_EVENT);
  } catch {
    // Analytics must never prevent rendering or expose browser context in logs.
  }
}
