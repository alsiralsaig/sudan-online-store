import assert from 'node:assert/strict';
const data = new Map<string, string>();
Object.defineProperty(globalThis, 'localStorage', { value: {
  getItem: (key: string) => data.get(key) ?? null,
  setItem: (key: string, value: string) => data.set(key, value),
} });
const { analyticsAllowed, analyticsConsent, setAnalyticsConsent, setClientAnalyticsActive, trackProductView, trackContact } = await import('../src/lib/analytics');
assert.equal(analyticsConsent(), null);
assert.equal(analyticsAllowed(), false);
setClientAnalyticsActive(true);
assert.equal(analyticsAllowed(), false);
setAnalyticsConsent(false);
assert.equal(analyticsConsent(), 'rejected');
assert.equal(analyticsAllowed(), false);
trackProductView('not-sent');
trackContact('phone');
setClientAnalyticsActive(false);
data.set('sanad_analytics_consent_v1', 'accepted');
assert.equal(analyticsAllowed(), false);
console.log('PASS: default deny, client without consent, rejection, merchant exclusion with saved acceptance');
