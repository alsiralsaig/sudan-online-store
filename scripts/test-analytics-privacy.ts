import assert from 'node:assert/strict';
import { isClientAnalyticsMode, sanitizeAnalyticsEvent } from '../src/lib/analyticsPrivacy';
for (const mode of ['merchant', 'pos', 'admin', 'super_admin', 'saas']) assert.equal(isClientAnalyticsMode(`?app=${mode}`, '', null), false);
assert.equal(isClientAnalyticsMode('?app=client', '', 'merchant'), true);
assert.equal(isClientAnalyticsMode('', '', 'merchant'), false);
assert.equal(isClientAnalyticsMode('', '', null), true);
assert.equal(sanitizeAnalyticsEvent({ event: '$pageview', properties: { distinct_id: 'random' } }), null);
const result = sanitizeAnalyticsEvent({ event: 'sanad_storefront_opened', properties: { token: 'phc_test_public', distinct_id: 'random', $current_url: 'https://example.com/?token=secret', $referrer: 'secret', phone: 'private', $session_id: 'private' } });
assert.deepEqual(Object.keys(result!.properties).sort(), ['token', '$geoip_disable', '$process_person_profile', 'app', 'distinct_id'].sort());
assert.equal(JSON.stringify(result).includes('secret'), false);
assert.equal(sanitizeAnalyticsEvent({ event: 'sanad_storefront_opened', properties: {} }), null);
console.log('PASS: mode aliases, saved mode, event allowlist, stripping URLs/referrers/phone/session, missing identifier');

assert.equal(result!.properties.token, 'phc_test_public');
assert.equal(sanitizeAnalyticsEvent({ event: 'sanad_storefront_opened', properties: { distinct_id: 'random' } }), null);

const contact = sanitizeAnalyticsEvent({ event: 'sanad_contact_clicked', properties: { token: 'public', distinct_id: 'random', contact_method: 'whatsapp', phone: 'private', $current_url: 'private' } });
assert.equal(contact!.properties.contact_method, 'whatsapp');
assert.equal(JSON.stringify(contact).includes('private'), false);
const product = sanitizeAnalyticsEvent({ event: 'sanad_product_viewed', properties: { token: 'public', distinct_id: 'random', product_id: 'product-1', name: 'private' } });
assert.equal(product!.properties.product_id, 'product-1');
assert.equal(JSON.stringify(product).includes('private'), false);
