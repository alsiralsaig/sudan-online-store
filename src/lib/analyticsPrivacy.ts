export const STOREFRONT_EVENT = 'sanad_storefront_opened';

export function isClientAnalyticsMode(search: string, hash: string, saved: string | null): boolean {
  const params = new URLSearchParams(search);
  const app = params.get('app');
  if (params.get('share-target') === '1' || params.has('shared')) return true;
  if (app === 'super_admin' || app === 'saas') return false;
  if (app === 'client' || hash === '#client') return true;
  if (app === 'merchant' || app === 'pos' || app === 'admin') return false;
  return !saved || saved === 'client';
}

/** Explicit allowlist: never forward URLs, search parameters, referrers or user-entered data. */
export function sanitizeAnalyticsEvent<T extends { event: string; properties: Record<string, any> }>(event: T): T | null {
  if (![STOREFRONT_EVENT, 'sanad_product_viewed', 'sanad_contact_clicked'].includes(event.event)) return null;
  const { distinct_id, token } = event.properties;
  if (typeof distinct_id !== 'string' || !distinct_id || typeof token !== 'string' || !token) return null;
  const properties: Record<string, any> = { token, distinct_id, app: 'client', $process_person_profile: false };
  for (const key of ['$browser', '$browser_version', '$os', '$os_version', '$device_type']) {
    const value = event.properties[key];
    if (typeof value === 'string' || typeof value === 'number') properties[key] = value;
  }
  // IP-based enrichment provides approximate geography, not GPS.
  properties.$geoip_disable = false;
  if (event.event === 'sanad_product_viewed' && typeof event.properties.product_id === 'string') {
    properties.product_id = event.properties.product_id.slice(0, 128);
  }
  if (event.event === 'sanad_contact_clicked' && ['phone', 'whatsapp'].includes(event.properties.contact_method)) {
    properties.contact_method = event.properties.contact_method;
  }
  return { ...event, properties };
}
