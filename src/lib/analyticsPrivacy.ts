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

/** Allow only this event and a fresh, in-memory SDK identifier. No URL or user properties. */
export function sanitizeAnalyticsEvent<T extends { event: string; properties: Record<string, any> }>(event: T): T | null {
  if (event.event !== STOREFRONT_EVENT) return null;
  const id = event.properties.distinct_id;
  const token = event.properties.token;
  if (typeof id !== 'string' || !id || typeof token !== 'string' || !token) return null;
  return { ...event, properties: { token, distinct_id: id, app: 'client', $process_person_profile: false, $geoip_disable: true, $ip: '0.0.0.0' } };
}
